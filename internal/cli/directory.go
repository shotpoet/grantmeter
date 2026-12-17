package cli

import (
	"context"
	"crypto/rand"
	"errors"
	"log"
	"net/http"
	"net/url"
	"slices"
	"strings"
	"time"
)

// directoryInterval 是同步用户目录的间隔
const directoryInterval = time.Minute

// staleEmailDomain 接在 subject 之后，是过时邮箱的占位值
const staleEmailDomain = "@stale.invalid"

// errNotInDirectory 表示邮箱不属于用户目录中可以登录的账户
var errNotInDirectory = errors.New("this email is not in the user directory of the sign-in provider, or the account cannot sign in")

// directoryUser 是提供方用户目录中的一个账户
type directoryUser struct {
	Subject string `json:"sub"`
	// Email 是账户当前的邮箱，提供方没有开放邮箱时为空
	Email string `json:"email"`
	// Owner 表示提供方的所有者，至多一个
	Owner bool `json:"owner"`
	// Enabled 表示账户可以登录
	Enabled bool `json:"enabled"`
}

// keepDirectorySynced 立即同步一次用户目录，此后按固定间隔同步，直到 ctx 结束
func (p *oidcProvider) keepDirectorySynced(ctx context.Context) {
	ticker := time.NewTicker(directoryInterval)
	defer ticker.Stop()

	for {
		err := p.syncDirectory(ctx)
		if err != nil && ctx.Err() == nil {
			log.Printf("oidc: sync the user directory: %v", err)
		}

		select {
		case <-ctx.Done():
			return
		case <-ticker.C:
		}
	}
}

// syncDirectory 读取用户目录并更新配置文件中的管理员，同一时刻只有一次在执行，没有变化时不写文件。
// 没有配置用户目录时不做任何事
func (p *oidcProvider) syncDirectory(ctx context.Context) (err error) {
	if p.directory == "" {
		return
	}

	p.directoryMutex.Lock()
	defer p.directoryMutex.Unlock()

	var users []directoryUser

	users, err = p.loadDirectory(ctx)
	if err != nil {
		return
	}

	storeMutex.Lock()
	defer storeMutex.Unlock()

	var file *accountFile

	file, err = loadAccountFile()
	if err != nil || !file.applyDirectory(p.issuer, users) {
		return
	}

	err = file.save()

	return
}

// admit 用最新的用户目录更新管理员，返回尚未保存的配置。该邮箱还没有管理员时新建并绑定，
// 邮箱须属于目录中可以登录的账户
func (p *oidcProvider) admit(ctx context.Context, email string) (file *accountFile, created bool, err error) {
	var users []directoryUser

	users, err = p.loadDirectory(ctx)
	if err != nil {
		return
	}

	file, err = loadAccountFile()
	if err != nil {
		return
	}

	file.applyDirectory(p.issuer, users)

	if file.findAdministrator(email) != nil {
		return
	}

	for _, user := range users {
		if user.Enabled && sameEmail(user.Email, email) {
			file.Administrators = append(file.Administrators, administrator{
				Email:        user.Email,
				PasswordHash: unusablePasswordHash,
				OIDC:         &oidcIdentity{Issuer: p.issuer, Subject: user.Subject},
			})
			created = true

			return
		}
	}

	err = errNotInDirectory

	return
}

// loadDirectory 读取提供方的用户目录。请求带有客户端密钥，不跟随重定向
func (p *oidcProvider) loadDirectory(ctx context.Context) (users []directoryUser, err error) {
	var request *http.Request

	request, err = http.NewRequestWithContext(
		ctx,
		http.MethodGet,
		p.directory,
		nil,
	)
	if err != nil {
		return
	}

	request.SetBasicAuth(url.QueryEscape(p.clientID), url.QueryEscape(p.clientSecret))

	direct := *p.client
	direct.CheckRedirect = func(*http.Request, []*http.Request) error {
		return http.ErrUseLastResponse
	}

	var document struct {
		Users []directoryUser `json:"users"`
	}

	err = fetchJSON(&direct, request, &document)
	if err != nil {
		return
	}

	err = checkDirectory(document.Users)
	if err != nil {
		return
	}

	users = document.Users

	return
}

// checkDirectory 规整邮箱并核对用户目录：须有 users，sub 非空，sub 与邮箱互不重复，至多一个所有者
func checkDirectory(users []directoryUser) (err error) {
	if users == nil {
		err = errors.New("the user directory has no users field")
		return
	}

	subjects := map[string]bool{}
	emails := map[string]bool{}
	owned := false

	for index := range users {
		user := &users[index]
		user.Email = strings.TrimSpace(user.Email)
		email := strings.ToLower(user.Email)

		switch {
		case user.Subject == "":
			err = errors.New("the user directory has an account without a subject")
		case subjects[user.Subject] || (email != "" && emails[email]):
			err = errors.New("the user directory lists a subject or an email twice")
		case user.Owner && owned:
			err = errors.New("the user directory has more than one owner")
		}

		if err != nil {
			return
		}

		subjects[user.Subject] = true
		emails[email] = true
		owned = owned || user.Owner
	}

	return
}

// applyDirectory 按用户目录更新管理员，报告配置是否有变化。目录里没有的管理员保持原样
func (f *accountFile) applyDirectory(issuer string, users []directoryUser) (changed bool) {
	previous := slices.Clone(f.Administrators)

	for _, user := range users {
		f.applyDirectoryUser(oidcIdentity{Issuer: issuer, Subject: user.Subject}, user)
	}

	changed = !slices.Equal(previous, f.Administrators)

	if f.SessionSecret == "" && len(f.Administrators) > 0 {
		f.SessionSecret = rand.Text()
		changed = true
	}

	return
}

// applyDirectoryUser 更新目录中一个账户对应的管理员：绑定邮箱相同且未绑定的管理员，并写入当前的邮箱。
// 所有者没有对应的管理员时新建，并固定排在第一个；其他账户没有对应的管理员时忽略
func (f *accountFile) applyDirectoryUser(identity oidcIdentity, user directoryUser) {
	current := f.findIdentity(identity)
	if current == nil {
		current = f.findUnlinked(user.Email)
	}

	if current == nil && !user.Owner {
		return
	}

	if !f.releaseEmail(user.Email, current, identity) {
		log.Printf("oidc: the email of subject %q belongs to an administrator linked to no account or to another issuer", identity.Subject)

		user.Email = ""
	}

	if current == nil {
		if user.Email == "" {
			log.Printf("oidc: no administrator was created for the owner, subject %q", identity.Subject)
			return
		}

		f.Administrators = append(f.Administrators, administrator{PasswordHash: unusablePasswordHash})
		current = &f.Administrators[len(f.Administrators)-1]
	}

	if current.OIDC == nil {
		current.OIDC = &identity
	}

	if user.Email != "" {
		current.Email = user.Email
	}

	current.Owner = user.Owner

	if user.Owner {
		f.placeOwner(current)
	}
}

// releaseEmail 让 current 可以使用该邮箱，报告是否可用。占用者绑定了同一提供方的其他账户时，
// 它的邮箱已过时，换成占位值；占用者未绑定或绑定了其他提供方时不可用
func (f *accountFile) releaseEmail(email string, current *administrator, identity oidcIdentity) bool {
	holder := f.findAdministrator(email)
	if email == "" || holder == nil || holder == current {
		return true
	}

	if holder.OIDC == nil || holder.OIDC.Issuer != identity.Issuer {
		return false
	}

	holder.Email = holder.OIDC.Subject + staleEmailDomain

	return true
}

// placeOwner 把所有者排在第一个，其余管理员的先后顺序不变，并取消他们的所有者标记
func (f *accountFile) placeOwner(owner *administrator) {
	arranged := []administrator{*owner}

	for index := range f.Administrators {
		if &f.Administrators[index] != owner {
			other := f.Administrators[index]
			other.Owner = false
			arranged = append(arranged, other)
		}
	}

	f.Administrators = arranged
}

// findIdentity 查找绑定了该身份的管理员，没有则返回 nil
func (f *accountFile) findIdentity(identity oidcIdentity) *administrator {
	for index := range f.Administrators {
		bound := f.Administrators[index].OIDC
		if bound != nil && *bound == identity {
			return &f.Administrators[index]
		}
	}

	return nil
}

// findUnlinked 按邮箱查找未绑定身份的管理员，没有则返回 nil
func (f *accountFile) findUnlinked(email string) *administrator {
	found := f.findAdministrator(email)
	if email == "" || found == nil || found.OIDC != nil || !sameEmail(found.Email, email) {
		return nil
	}

	return found
}

// sameEmail 报告两个邮箱是否相同，不区分大小写。
// 忽略大小写后相同而字节数不同的邮箱含形近的 Unicode 字符，不算同一个邮箱
func sameEmail(first string, second string) bool {
	return strings.EqualFold(first, second) && len(first) == len(second)
}
