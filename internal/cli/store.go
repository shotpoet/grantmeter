package cli

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io/fs"
	"os"
	"path/filepath"
	"strings"
	"sync"
	"time"

	"github.com/shotpoet/grantmeter"
)

// accountIDPrefix 是账户 ID 的前缀，accountIDLength 是前缀之后随机部分的长度
const (
	accountIDPrefix = "gm_"
	accountIDLength = 20
)

// storeMutex 让服务进程内对配置文件的读改写依次进行
var storeMutex sync.Mutex

// administrator 是后台管理的一个管理员
type administrator struct {
	Email        string `json:"email"`
	PasswordHash string `json:"password_hash"`
}

// accountFile 是保存全部账户与后台管理员的配置文件
type accountFile struct {
	path string
	// modifiedAt 是读取时文件的修改时间，文件不存在时为零值
	modifiedAt time.Time
	Accounts   []grantmeter.Account `json:"accounts"`
	// Administrators 是可以登录后台的管理员
	Administrators []administrator `json:"administrators,omitempty"`
	// SessionSecret 是后台登录凭证的签名密钥
	SessionSecret string `json:"session_secret,omitempty"`
}

// loadAccountFile 读取配置文件，文件不存在时返回空配置。
// 路径取环境变量 GRANTMETER_CONFIG，未设置时为 ~/.config/grantmeter/accounts.json
func loadAccountFile() (file *accountFile, err error) {
	path := os.Getenv("GRANTMETER_CONFIG")
	if path == "" {
		var home string

		home, err = os.UserHomeDir()
		if err != nil {
			return
		}

		path = filepath.Join(home, ".config/grantmeter/accounts.json")
	}

	file = &accountFile{path: path}

	var info os.FileInfo

	info, err = os.Stat(path)
	if errors.Is(err, fs.ErrNotExist) {
		err = nil
		return
	}

	if err != nil {
		return
	}

	file.modifiedAt = info.ModTime()

	var content []byte

	content, err = os.ReadFile(path)
	if err != nil {
		return
	}

	err = json.Unmarshal(content, file)
	if err != nil {
		err = fmt.Errorf("accounts file %s is malformed: %w", path, err)
	}

	return
}

// save 写回配置文件。文件含 Admin Key，权限为仅当前用户可读写
func (f *accountFile) save() (err error) {
	var content []byte

	content, err = json.MarshalIndent(f, "", "  ")
	if err != nil {
		return
	}

	err = os.MkdirAll(filepath.Dir(f.path), 0o700)
	if err != nil {
		return
	}

	// 先写临时文件再改名，写入中断时原文件保持完整
	temporaryPath := f.path + ".tmp"

	err = os.WriteFile(temporaryPath, append(content, '\n'), 0o600)
	if err != nil {
		return
	}

	err = os.Rename(temporaryPath, f.path)

	return
}

// selectAccounts 返回指定 ID 或名称的账户，keys 为空时返回全部账户
func (f *accountFile) selectAccounts(keys []string) (accounts []grantmeter.Account, err error) {
	if len(keys) == 0 {
		accounts = f.Accounts
		return
	}

	for _, key := range keys {
		account := f.find(key)
		if account == nil {
			err = fmt.Errorf("no account %s", key)
			return
		}

		accounts = append(accounts, *account)
	}

	return
}

// findAdministrator 按邮箱查找管理员，不区分大小写，没有则返回 nil
func (f *accountFile) findAdministrator(email string) *administrator {
	for index := range f.Administrators {
		if strings.EqualFold(f.Administrators[index].Email, strings.TrimSpace(email)) {
			return &f.Administrators[index]
		}
	}

	return nil
}

// upsertAccount 校验 Admin Key 并添加账户，账户已存在时更新它的密钥、所属组织与每月赠金
func (f *accountFile) upsertAccount(
	ctx context.Context,
	name string,
	monthlyAmount float64,
	adminKey string,
) (organization grantmeter.Organization, created bool, err error) {
	if name == "" {
		err = errors.New("account name is required")
		return
	}

	if monthlyAmount <= 0 {
		err = errors.New("monthly grant must be a US dollar amount greater than 0")
		return
	}

	// 读取所属组织，确认密钥有效
	organization, err = client.Organization(ctx, adminKey)
	if err != nil {
		return
	}

	account := f.find(name)

	if other := f.findByOrganization(organization.ID); other != nil && other != account {
		err = fmt.Errorf("organization %s already belongs to account %s", organization.ID, other.Name)
		return
	}

	if account == nil {
		created = true

		f.Accounts = append(f.Accounts, grantmeter.Account{ID: newAccountID(), Name: name})
		account = &f.Accounts[len(f.Accounts)-1]
	}

	account.AdminKey = adminKey
	account.OrganizationID = organization.ID
	account.MonthlyAmount = monthlyAmount

	err = f.save()

	return
}

// renameAccount 修改账户名称，新名称不能为空，也不能是其他账户的名称或 ID
func (f *accountFile) renameAccount(account *grantmeter.Account, name string) (err error) {
	if name == account.Name {
		return
	}

	if name == "" {
		err = errors.New("account name is required")
		return
	}

	if other := f.find(name); other != nil && other != account {
		err = fmt.Errorf("an account named %s already exists", name)
		return
	}

	account.Name = name
	err = f.save()

	return
}

// calibrate 用 Credit grants 接口的响应替换账户的校准数据，
// 返回赠金笔数与响应里当前生效赠金的已用金额，后者用来对照按 Costs 算出的周期消耗
func (f *accountFile) calibrate(account *grantmeter.Account, body []byte, now time.Time) (count int, pageUsed float64, err error) {
	var creditGrants []grantmeter.CreditGrant

	creditGrants, err = grantmeter.ParseCreditGrants(body)
	if err != nil {
		return
	}

	account.Grants = nil

	for _, creditGrant := range creditGrants {
		account.Grants = append(account.Grants, creditGrant.Grant)

		if !now.Before(creditGrant.EffectiveAt) && now.Before(creditGrant.ExpiresAt) {
			pageUsed += creditGrant.UsedAmount
		}
	}

	count = len(creditGrants)
	err = f.save()

	return
}

// findByOrganization 按 OpenAI 组织 ID 查找账户，没有则返回 nil
func (f *accountFile) findByOrganization(organizationID string) *grantmeter.Account {
	for index := range f.Accounts {
		if organizationID != "" && f.Accounts[index].OrganizationID == organizationID {
			return &f.Accounts[index]
		}
	}

	return nil
}

// find 按 ID 或名称查找账户，ID 优先，没有则返回 nil
func (f *accountFile) find(key string) *grantmeter.Account {
	if account := f.findByID(key); account != nil {
		return account
	}

	for index := range f.Accounts {
		if f.Accounts[index].Name == key {
			return &f.Accounts[index]
		}
	}

	return nil
}

// findByID 按账户 ID 查找账户，没有则返回 nil
func (f *accountFile) findByID(id string) *grantmeter.Account {
	for index := range f.Accounts {
		if id != "" && f.Accounts[index].ID == id {
			return &f.Accounts[index]
		}
	}

	return nil
}

// assignAccountIDs 为配置文件里没有 ID 的账户生成 ID 并保存
func (f *accountFile) assignAccountIDs() (err error) {
	assigned := false

	for index := range f.Accounts {
		if f.Accounts[index].ID == "" {
			f.Accounts[index].ID = newAccountID()
			assigned = true
		}
	}

	if assigned {
		err = f.save()
	}

	return
}

// newAccountID 生成随机的账户 ID
func newAccountID() string {
	return accountIDPrefix + strings.ToLower(rand.Text()[:accountIDLength])
}
