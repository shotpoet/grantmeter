package cli

import (
	"context"
	"crypto/rand"
	"encoding/base64"
	"errors"
	"fmt"
	"log"
	"net/http"
	"net/url"
	"path"
	"strings"
	"time"
)

// oidcFlowCookiePrefix 之后接 state，是一次登录的临时 Cookie 的名称，多个标签页同时登录时互不覆盖
const oidcFlowCookiePrefix = "grantmeter_oidc_"

// oidcFlowLifetime 是从发起登录到回调的时限
const oidcFlowLifetime = 10 * time.Minute

// 登录失败时带给登录页的原因代码，界面按代码显示文案
const (
	// signInDenied 表示在提供方取消或被拒绝
	signInDenied = "denied"
	// signInExpired 表示没有找到发起登录时的 Cookie
	signInExpired = "expired"
	// signInForbidden 表示没有对应的管理员
	signInForbidden = "forbidden"
	// signInUnavailable 表示无法读取提供方的发现文档
	signInUnavailable = "unavailable"
	// signInFailed 表示其他失败
	signInFailed = "failed"
)

// errNoAdministrator 表示 OpenID Connect 身份没有对应的管理员
var errNoAdministrator = errors.New("no administrator matches the identity")

// oidcFlow 是一次登录从发起到回调之间保存在浏览器里的数据
type oidcFlow struct {
	state    string
	nonce    string
	verifier string
	// target 是登录后回到的页面，相对于后台的路径前缀
	target string
}

// oidcView 是登录页看到的 OpenID Connect 配置，Name 是登录按钮的文字，为空时由界面给出缺省文字
type oidcView struct {
	Name string `json:"name"`
}

// handleOIDC 返回登录页需要的 OpenID Connect 配置，没有启用时 oidc 为 null
func (s *adminServer) handleOIDC(writer http.ResponseWriter, _ *http.Request) {
	var view *oidcView

	if s.oidc != nil {
		view = &oidcView{Name: s.oidc.name}
	}

	writeJSON(writer, http.StatusOK, map[string]any{"oidc": view})
}

// handleOIDCLogin 发起登录：把 state、nonce、PKCE 校验值与登录后回到的页面放进 Cookie，再跳转到授权页
func (s *adminServer) handleOIDCLogin(writer http.ResponseWriter, request *http.Request) {
	flow := oidcFlow{
		state:    rand.Text(),
		nonce:    rand.Text(),
		verifier: rand.Text() + rand.Text(),
		target:   localPage(request.URL.Query().Get("redirect")),
	}

	address, err := s.oidc.authorizationURL(request.Context(), flow)
	if err != nil {
		log.Printf("oidc: %v", err)
		s.redirectToSignIn(writer, signInUnavailable, flow.target)

		return
	}

	http.SetCookie(writer, &http.Cookie{
		Name: oidcFlowCookiePrefix + flow.state,
		Value: strings.Join([]string{
			flow.nonce,
			flow.verifier,
			base64.RawURLEncoding.EncodeToString([]byte(flow.target)),
		}, "."),
		Path:     s.basePath + oidcCallbackPath,
		MaxAge:   int(oidcFlowLifetime.Seconds()),
		HttpOnly: true,
		Secure:   overHTTPS(request),
		SameSite: http.SameSiteLaxMode,
	})
	redirect(writer, address)
}

// handleOIDCCallback 核对授权回调、换取令牌并匹配管理员，成功后下发登录凭证，失败时回到登录页
func (s *adminServer) handleOIDCCallback(writer http.ResponseWriter, request *http.Request) {
	query := request.URL.Query()

	flow, found := s.takeFlow(writer, request, query.Get("state"))
	if !found {
		log.Print("oidc: the callback does not match a sign-in started in this browser")
		s.redirectToSignIn(writer, signInExpired, "/")

		return
	}

	if issuer := query.Get("iss"); issuer != "" && issuer != s.oidc.issuer {
		log.Printf("oidc: the callback is from issuer %q, expected %q", issuer, s.oidc.issuer)
		s.redirectToSignIn(writer, signInFailed, flow.target)

		return
	}

	if code := query.Get("error"); code != "" {
		log.Printf("oidc: the provider returned error %q, description %q", code, query.Get("error_description"))

		reason := signInFailed

		if code == "access_denied" {
			reason = signInDenied
		}

		s.redirectToSignIn(writer, reason, flow.target)

		return
	}

	secret, current, err := s.oidcSession(request.Context(), query.Get("code"), flow)
	if err != nil {
		log.Printf("oidc: %v", err)

		reason := signInFailed

		if errors.Is(err, errNoAdministrator) {
			reason = signInForbidden
		}

		s.redirectToSignIn(writer, reason, flow.target)

		return
	}

	s.setSession(
		writer,
		request,
		secret,
		current,
	)
	redirect(writer, s.basePath+flow.target)
}

// oidcSession 用授权码换取身份并匹配管理员，返回签名密钥与新的会话
func (s *adminServer) oidcSession(ctx context.Context, code string, flow oidcFlow) (secret string, current session, err error) {
	var claims oidcClaims

	claims, err = s.oidc.exchange(ctx, code, flow)
	if err != nil {
		return
	}

	storeMutex.Lock()
	defer storeMutex.Unlock()

	var file *accountFile

	file, err = loadAccountFile()
	if err != nil {
		return
	}

	if file.SessionSecret == "" {
		err = errors.New("the accounts file has no session secret, run grantmeter admin")
		return
	}

	var matched *administrator

	identity := oidcIdentity{Issuer: claims.Issuer, Subject: claims.Subject}
	email := claims.verifiedEmail()

	matched, err = file.matchIdentity(identity, email)
	if err != nil {
		err = fmt.Errorf(
			"subject %q, verified email %t: %w",
			claims.Subject,
			email != "",
			err,
		)

		return
	}

	secret = file.SessionSecret
	current = session{
		administrator: *matched,
		method:        methodOIDC,
		expiresAt:     time.Now().Add(oidcSessionLifetime),
	}

	return
}

// takeFlow 按 state 取出发起登录时的 Cookie 并删除它，没有对应的 Cookie 即 state 不符或已过期
func (s *adminServer) takeFlow(writer http.ResponseWriter, request *http.Request, state string) (flow oidcFlow, found bool) {
	if state == "" {
		return
	}

	cookie, err := request.Cookie(oidcFlowCookiePrefix + state)
	if err != nil {
		return
	}

	http.SetCookie(writer, &http.Cookie{
		Name:     cookie.Name,
		Path:     s.basePath + oidcCallbackPath,
		MaxAge:   -1,
		HttpOnly: true,
		Secure:   overHTTPS(request),
		SameSite: http.SameSiteLaxMode,
	})

	parts := strings.Split(cookie.Value, ".")
	if len(parts) != 3 {
		return
	}

	var target []byte

	target, err = base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		return
	}

	flow = oidcFlow{
		state:    state,
		nonce:    parts[0],
		verifier: parts[1],
		target:   localPage(string(target)),
	}
	found = true

	return
}

// redirectToSignIn 回到登录页，带上失败原因与登录后回到的页面
func (s *adminServer) redirectToSignIn(writer http.ResponseWriter, reason string, target string) {
	query := url.Values{"error": {reason}}

	if target != "/" {
		query.Set("redirect", target)
	}

	redirect(writer, s.basePath+"/sign-in?"+query.Encode())
}

// redirect 跳转到指定地址，响应不缓存
func redirect(writer http.ResponseWriter, address string) {
	writer.Header().Set("Cache-Control", "no-store")
	writer.Header().Set("Location", address)
	writer.WriteHeader(http.StatusFound)
}

// localPage 把地址规整为后台的站内页面，其他站点、接口与登录页一律换成首页
func localPage(address string) string {
	parsed, err := url.Parse(address)
	if err != nil || parsed.Scheme != "" || parsed.Host != "" || !strings.HasPrefix(parsed.Path, "/") {
		return "/"
	}

	cleaned := path.Clean(parsed.Path)
	if cleaned == "/api" || cleaned == "/sign-in" || strings.HasPrefix(cleaned, "/api/") {
		return "/"
	}

	return (&url.URL{Path: cleaned, RawQuery: parsed.RawQuery, Fragment: parsed.Fragment}).String()
}

// matchIdentity 返回 OpenID Connect 身份对应的管理员：先找已绑定该身份的，再找邮箱相同且未绑定的并绑定
func (f *accountFile) matchIdentity(identity oidcIdentity, email string) (matched *administrator, err error) {
	for index := range f.Administrators {
		bound := f.Administrators[index].OIDC
		if bound != nil && *bound == identity {
			matched = &f.Administrators[index]
			return
		}
	}

	candidate := f.findAdministrator(email)

	// 忽略大小写后相同而字节数不同的邮箱含形近的 Unicode 字符，不算同一个邮箱
	if email == "" || candidate == nil || candidate.OIDC != nil || len(candidate.Email) != len(email) {
		err = errNoAdministrator
		return
	}

	candidate.OIDC = &identity

	err = f.save()
	if err != nil {
		return
	}

	matched = candidate

	return
}
