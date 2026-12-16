package cli

import (
	"crypto/hmac"
	"crypto/pbkdf2"
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"errors"
	"fmt"
	"strconv"
	"strings"
	"sync"
	"time"
)

// passwordIterations 是 PBKDF2-SHA256 的迭代次数
const passwordIterations = 600000

// minPasswordLength 是管理员密码的最短长度
const minPasswordLength = 8

// sessionCookie 是后台登录凭证的 Cookie 名称
const sessionCookie = "grantmeter_session"

// sessionLifetime 是密码登录的有效期
const sessionLifetime = 7 * 24 * time.Hour

// oidcSessionLifetime 是经 OpenID Connect 登录的有效期
const oidcSessionLifetime = 12 * time.Hour

// unusablePasswordHash 是任何密码都不匹配的摘要，账户不能用密码登录时用它核对，响应时间与密码错误一致
const unusablePasswordHash = "pbkdf2-sha256$600000$AAAAAAAAAAAAAAAAAAAAAA$AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA"

// errNotSignedIn 表示请求没有带有效的登录凭证
var errNotSignedIn = errors.New("not signed in")

// signInMethod 是建立会话的登录方式
type signInMethod string

const (
	methodPassword signInMethod = "password"
	methodOIDC     signInMethod = "oidc"
)

// session 是一次登录：管理员、登录方式与到期时刻
type session struct {
	administrator administrator
	method        signInMethod
	expiresAt     time.Time
}

// maxLoginFailures 次连续失败后，同一来源在 loginBlockDuration 内不能再尝试登录
const (
	maxLoginFailures   = 5
	loginBlockDuration = 5 * time.Minute
)

// loginAttempt 记录一个来源的连续登录失败
type loginAttempt struct {
	failures     int
	blockedUntil time.Time
}

// loginLimiter 按来源地址限制登录尝试
type loginLimiter struct {
	mutex    sync.Mutex
	attempts map[string]loginAttempt
}

// hashPassword 生成 pbkdf2-sha256$迭代次数$盐$密钥 格式的密码摘要
func hashPassword(password string) (encoded string, err error) {
	if len(password) < minPasswordLength {
		err = fmt.Errorf("password must be at least %d characters", minPasswordLength)
		return
	}

	salt := make([]byte, 16)
	_, _ = rand.Read(salt)

	var key []byte

	key, err = pbkdf2.Key(
		sha256.New,
		password,
		salt,
		passwordIterations,
		sha256.Size,
	)
	if err != nil {
		return
	}

	encoded = fmt.Sprintf(
		"pbkdf2-sha256$%d$%s$%s",
		passwordIterations,
		base64.RawStdEncoding.EncodeToString(salt),
		base64.RawStdEncoding.EncodeToString(key),
	)

	return
}

// verifyPassword 核对密码与摘要
func verifyPassword(encoded string, password string) bool {
	parts := strings.Split(encoded, "$")
	if len(parts) != 4 || parts[0] != "pbkdf2-sha256" {
		return false
	}

	iterations, err := strconv.Atoi(parts[1])
	if err != nil {
		return false
	}

	var salt []byte

	salt, err = base64.RawStdEncoding.DecodeString(parts[2])
	if err != nil {
		return false
	}

	var expected []byte

	expected, err = base64.RawStdEncoding.DecodeString(parts[3])
	if err != nil {
		return false
	}

	var key []byte

	key, err = pbkdf2.Key(
		sha256.New,
		password,
		salt,
		iterations,
		len(expected),
	)
	if err != nil {
		return false
	}

	return subtle.ConstantTimeCompare(key, expected) == 1
}

// signSession 生成登录凭证：邮箱、过期时刻与签名，经 OpenID Connect 登录的另带登录方式。
// 签名密钥含密码摘要，改密码后原有凭证随之失效；经 OpenID Connect 登录的签名还含绑定的身份，解除绑定后失效
func signSession(secret string, current session) string {
	email := current.administrator.Email
	expiry := strconv.FormatInt(current.expiresAt.Unix(), 10)
	parts := []string{base64.RawURLEncoding.EncodeToString([]byte(email)), expiry}
	payload := []string{email, expiry}

	if identity := current.administrator.OIDC; current.method == methodOIDC && identity != nil {
		parts = append(parts, string(methodOIDC))
		payload = append(
			payload,
			string(methodOIDC),
			identity.Issuer,
			identity.Subject,
		)
	}

	mac := hmac.New(sha256.New, []byte(secret+"\x00"+current.administrator.PasswordHash))
	mac.Write([]byte(strings.Join(payload, "\n")))

	return strings.Join(append(parts, base64.RawURLEncoding.EncodeToString(mac.Sum(nil))), ".")
}

// verifySession 核对登录凭证并返回对应的会话
func (f *accountFile) verifySession(value string, now time.Time) (current session, err error) {
	parts := strings.Split(value, ".")
	method := methodPassword

	if len(parts) == 4 && parts[2] == string(methodOIDC) {
		method = methodOIDC
	} else if len(parts) != 3 {
		err = errNotSignedIn
		return
	}

	if f.SessionSecret == "" {
		err = errNotSignedIn
		return
	}

	var email []byte

	email, err = base64.RawURLEncoding.DecodeString(parts[0])
	if err != nil {
		err = errNotSignedIn
		return
	}

	var expiry int64

	expiry, err = strconv.ParseInt(parts[1], 10, 64)
	if err != nil || !now.Before(time.Unix(expiry, 0)) {
		err = errNotSignedIn
		return
	}

	found := f.findAdministrator(string(email))
	if found == nil {
		err = errNotSignedIn
		return
	}

	verified := session{administrator: *found, method: method, expiresAt: time.Unix(expiry, 0)}
	if subtle.ConstantTimeCompare([]byte(signSession(f.SessionSecret, verified)), []byte(value)) != 1 {
		err = errNotSignedIn
		return
	}

	current = verified

	return
}

// blocked 报告该来源当前是否被暂停登录
func (l *loginLimiter) blocked(source string, now time.Time) bool {
	l.mutex.Lock()
	defer l.mutex.Unlock()

	return now.Before(l.attempts[source].blockedUntil)
}

// fail 记一次登录失败，连续失败达到上限时暂停该来源
func (l *loginLimiter) fail(source string, now time.Time) {
	l.mutex.Lock()
	defer l.mutex.Unlock()

	attempt := l.attempts[source]
	attempt.failures++

	if attempt.failures >= maxLoginFailures {
		attempt = loginAttempt{blockedUntil: now.Add(loginBlockDuration)}
	}

	l.attempts[source] = attempt
}

// reset 在登录成功后清除该来源的失败记录
func (l *loginLimiter) reset(source string) {
	l.mutex.Lock()
	defer l.mutex.Unlock()

	delete(l.attempts, source)
}
