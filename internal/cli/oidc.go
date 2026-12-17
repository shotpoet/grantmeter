package cli

import (
	"context"
	"crypto"
	"crypto/rsa"
	"crypto/sha256"
	"encoding/base64"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"math/big"
	"net"
	"net/http"
	"net/url"
	"os"
	"slices"
	"strings"
	"sync"
	"time"
)

// oidcCallbackPath 是授权回调相对于后台路径前缀的地址
const oidcCallbackPath = "/api/oidc/callback"

// oidcScope 是登录时申请的范围
const oidcScope = "openid profile email"

// directoryVariable 是用户目录地址的环境变量
const directoryVariable = "GRANTMETER_OIDC_DIRECTORY"

// oidcMetadataLifetime 是发现文档与签名公钥的缓存时长
const oidcMetadataLifetime = time.Hour

// maxOIDCResponseBytes 是提供方响应体的大小上限
const maxOIDCResponseBytes = 4 << 20

// oidcIdentity 是管理员绑定的 OpenID Connect 身份，issuer 与 subject 合起来唯一
type oidcIdentity struct {
	Issuer  string `json:"issuer"`
	Subject string `json:"subject"`
}

// oidcProvider 是后台登录使用的 OpenID Connect 提供方
type oidcProvider struct {
	issuer       string
	clientID     string
	clientSecret string
	// name 是登录按钮的文字，为空时由界面给出缺省文字
	name string
	// redirectURL 是在提供方登记的回调地址
	redirectURL string
	// emergencyEmails 是仍可用密码登录的管理员
	emergencyEmails []string
	// directory 是用户目录的地址，没有配置时为空
	directory string
	client    *http.Client

	// directoryMutex 让用户目录的同步依次进行
	directoryMutex sync.Mutex

	mutex             sync.Mutex
	metadata          oidcMetadata
	metadataExpiresAt time.Time
}

// oidcMetadata 是发现文档里用到的字段与提供方的签名公钥
type oidcMetadata struct {
	Issuer                string   `json:"issuer"`
	AuthorizationEndpoint string   `json:"authorization_endpoint"`
	TokenEndpoint         string   `json:"token_endpoint"`
	UserinfoEndpoint      string   `json:"userinfo_endpoint"`
	KeysEndpoint          string   `json:"jwks_uri"`
	TokenAuthMethods      []string `json:"token_endpoint_auth_methods_supported"`
	keys                  []oidcKey
}

// oidcKey 是提供方的一个 RSA 签名公钥
type oidcKey struct {
	id     string
	public *rsa.PublicKey
}

// oidcAudience 是 ID Token 的 aud，可以是一个字符串或一组字符串
type oidcAudience []string

// oidcClaims 是 ID Token 与用户信息接口里用到的声明
type oidcClaims struct {
	Issuer          string       `json:"iss"`
	Subject         string       `json:"sub"`
	Audience        oidcAudience `json:"aud"`
	AuthorizedParty string       `json:"azp"`
	ExpiresAt       float64      `json:"exp"`
	Nonce           string       `json:"nonce"`
	Email           string       `json:"email"`
	// EmailVerified 在部分提供方是字符串
	EmailVerified any `json:"email_verified"`
}

// oidcTokens 是令牌端点的响应
type oidcTokens struct {
	AccessToken string `json:"access_token"`
	IDToken     string `json:"id_token"`
}

// newOIDCProvider 按环境变量配置 OpenID Connect 登录，没有设置 GRANTMETER_OIDC_CLIENT_ID 时返回 nil
func newOIDCProvider(basePath string) (provider *oidcProvider, err error) {
	clientID := os.Getenv("GRANTMETER_OIDC_CLIENT_ID")
	if clientID == "" {
		return
	}

	configured := &oidcProvider{
		issuer:       os.Getenv("GRANTMETER_OIDC_ISSUER"),
		clientID:     clientID,
		clientSecret: os.Getenv("GRANTMETER_OIDC_CLIENT_SECRET"),
		name:         strings.TrimSpace(os.Getenv("GRANTMETER_OIDC_NAME")),
		directory:    os.Getenv(directoryVariable),
		client:       &http.Client{Timeout: 10 * time.Second},
	}

	if configured.clientSecret == "" {
		err = errors.New("GRANTMETER_OIDC_CLIENT_SECRET is required when GRANTMETER_OIDC_CLIENT_ID is set")
		return
	}

	err = checkSecureURL(configured.issuer)
	if err != nil {
		err = fmt.Errorf("GRANTMETER_OIDC_ISSUER: %w", err)
		return
	}

	if configured.directory != "" {
		err = checkSecureURL(configured.directory)
		if err != nil {
			err = fmt.Errorf("%s: %w", directoryVariable, err)
			return
		}
	}

	// 后台的公开地址，路径须与后台的路径前缀一致
	adminURL := strings.TrimRight(os.Getenv("GRANTMETER_ADMIN_URL"), "/")

	var parsed *url.URL

	parsed, err = url.Parse(adminURL)
	if err != nil || (parsed.Scheme != "https" && parsed.Scheme != "http") || parsed.Host == "" || parsed.RawQuery != "" || parsed.Fragment != "" {
		err = errors.New("GRANTMETER_ADMIN_URL must be the public URL of the dashboard, such as https://example.com/grantmeter")
		return
	}

	if parsed.Path != basePath {
		err = fmt.Errorf("the path of GRANTMETER_ADMIN_URL must match GRANTMETER_ADMIN_BASE: %q and %q", parsed.Path, basePath)
		return
	}

	configured.redirectURL = adminURL + oidcCallbackPath

	for email := range strings.SplitSeq(os.Getenv("GRANTMETER_OIDC_EMERGENCY_ADMINS"), ",") {
		email = strings.TrimSpace(email)
		if email != "" {
			configured.emergencyEmails = append(configured.emergencyEmails, email)
		}
	}

	provider = configured

	return
}

// checkSecureURL 要求地址为 https，或本机的 http
func checkSecureURL(address string) (err error) {
	var parsed *url.URL

	parsed, err = url.Parse(address)
	if err != nil {
		return
	}

	host := parsed.Hostname()
	local := host == "localhost" || strings.HasSuffix(host, ".localhost") || net.ParseIP(host).IsLoopback()

	if host == "" || (parsed.Scheme != "https" && (parsed.Scheme != "http" || !local)) {
		err = fmt.Errorf("%q must be an https URL, or an http URL on this host", address)
	}

	return
}

// emergency 报告管理员是否仍可用密码登录：邮箱在应急名单中，或配置了应急名单与用户目录时是目录中的所有者。
// 没有设置过密码的管理员不可以
func (p *oidcProvider) emergency(current administrator) bool {
	if len(p.emergencyEmails) == 0 || current.PasswordHash == unusablePasswordHash {
		return false
	}

	if p.directory != "" && current.Owner {
		return true
	}

	return slices.ContainsFunc(p.emergencyEmails, func(allowed string) bool {
		return strings.EqualFold(allowed, current.Email)
	})
}

// authorizationURL 返回发起一次登录的授权页地址
func (p *oidcProvider) authorizationURL(ctx context.Context, flow oidcFlow) (address string, err error) {
	var metadata oidcMetadata

	metadata, err = p.loadMetadata(ctx, false)
	if err != nil {
		return
	}

	var parsed *url.URL

	parsed, err = url.Parse(metadata.AuthorizationEndpoint)
	if err != nil {
		return
	}

	challenge := sha256.Sum256([]byte(flow.verifier))

	query := parsed.Query()
	query.Set("response_type", "code")
	query.Set("client_id", p.clientID)
	query.Set("redirect_uri", p.redirectURL)
	query.Set("scope", oidcScope)
	query.Set("state", flow.state)
	query.Set("nonce", flow.nonce)
	query.Set("code_challenge", base64.RawURLEncoding.EncodeToString(challenge[:]))
	query.Set("code_challenge_method", "S256")

	parsed.RawQuery = query.Encode()
	address = parsed.String()

	return
}

// exchange 用授权码换取令牌，返回核对过的声明。ID Token 里没有邮箱时从用户信息接口读取
func (p *oidcProvider) exchange(ctx context.Context, code string, flow oidcFlow) (claims oidcClaims, err error) {
	var metadata oidcMetadata

	metadata, err = p.loadMetadata(ctx, false)
	if err != nil {
		return
	}

	form := url.Values{
		"grant_type":    {"authorization_code"},
		"code":          {code},
		"redirect_uri":  {p.redirectURL},
		"code_verifier": {flow.verifier},
	}

	// 提供方只支持在表单里传递客户端密钥时用表单，其余用 HTTP Basic
	secretInForm := slices.Contains(metadata.TokenAuthMethods, "client_secret_post") &&
		!slices.Contains(metadata.TokenAuthMethods, "client_secret_basic")

	if secretInForm {
		form.Set("client_id", p.clientID)
		form.Set("client_secret", p.clientSecret)
	}

	var request *http.Request

	request, err = http.NewRequestWithContext(
		ctx,
		http.MethodPost,
		metadata.TokenEndpoint,
		strings.NewReader(form.Encode()),
	)
	if err != nil {
		return
	}

	request.Header.Set("Content-Type", "application/x-www-form-urlencoded")

	if !secretInForm {
		request.SetBasicAuth(url.QueryEscape(p.clientID), url.QueryEscape(p.clientSecret))
	}

	var tokens oidcTokens

	err = fetchJSON(p.client, request, &tokens)
	if err != nil {
		return
	}

	claims, err = p.verifyIDToken(ctx, tokens.IDToken, flow.nonce)
	if err != nil || claims.Email != "" || metadata.UserinfoEndpoint == "" {
		return
	}

	var profile oidcClaims

	profile, err = p.userinfo(ctx, metadata.UserinfoEndpoint, tokens.AccessToken)
	if err != nil {
		return
	}

	if profile.Subject != claims.Subject {
		err = errors.New("the userinfo response belongs to another subject")
		return
	}

	claims.Email = profile.Email
	claims.EmailVerified = profile.EmailVerified

	return
}

// userinfo 用访问令牌读取用户信息
func (p *oidcProvider) userinfo(ctx context.Context, endpoint string, accessToken string) (claims oidcClaims, err error) {
	var request *http.Request

	request, err = http.NewRequestWithContext(
		ctx,
		http.MethodGet,
		endpoint,
		nil,
	)
	if err != nil {
		return
	}

	request.Header.Set("Authorization", "Bearer "+accessToken)

	err = fetchJSON(p.client, request, &claims)

	return
}

// verifyIDToken 核对 ID Token 的签名与 iss、aud、exp、nonce，并要求 sub 非空
func (p *oidcProvider) verifyIDToken(ctx context.Context, token string, nonce string) (claims oidcClaims, err error) {
	parts := strings.Split(token, ".")
	if len(parts) != 3 {
		err = errors.New("the ID token is malformed")
		return
	}

	err = p.verifySignature(ctx, parts)
	if err != nil {
		return
	}

	var payload oidcClaims

	err = decodeTokenPart(parts[1], &payload)
	if err != nil {
		return
	}

	switch {
	case payload.Issuer != p.issuer:
		err = errors.New("the ID token has another issuer")
	case !slices.Contains(payload.Audience, p.clientID):
		err = errors.New("the ID token is for another client")
	case (len(payload.Audience) > 1 || payload.AuthorizedParty != "") && payload.AuthorizedParty != p.clientID:
		err = errors.New("the ID token was issued to another client")
	case float64(time.Now().Unix()) >= payload.ExpiresAt:
		err = errors.New("the ID token has expired")
	case payload.Nonce != nonce:
		err = errors.New("the ID token has another nonce")
	case payload.Subject == "":
		err = errors.New("the ID token has no subject")
	default:
		claims = payload
	}

	return
}

// verifySignature 用提供方的公钥核对 RS256 签名。缓存的公钥都不匹配时重新读取一次，提供方可能已更换密钥
func (p *oidcProvider) verifySignature(ctx context.Context, parts []string) (err error) {
	var header struct {
		Algorithm string   `json:"alg"`
		KeyID     string   `json:"kid"`
		Critical  []string `json:"crit"`
	}

	err = decodeTokenPart(parts[0], &header)
	if err != nil {
		return
	}

	if header.Algorithm != "RS256" || len(header.Critical) > 0 {
		err = fmt.Errorf("the ID token must be signed with RS256, got %q", header.Algorithm)
		return
	}

	var signature []byte

	signature, err = base64.RawURLEncoding.DecodeString(parts[2])
	if err != nil {
		err = errors.New("the ID token is malformed")
		return
	}

	digest := sha256.Sum256([]byte(parts[0] + "." + parts[1]))

	for _, refresh := range []bool{false, true} {
		var metadata oidcMetadata

		metadata, err = p.loadMetadata(ctx, refresh)
		if err != nil {
			return
		}

		for _, key := range metadata.keys {
			if header.KeyID != "" && key.id != header.KeyID {
				continue
			}

			err = rsa.VerifyPKCS1v15(
				key.public,
				crypto.SHA256,
				digest[:],
				signature,
			)
			if err == nil {
				return
			}
		}
	}

	err = errors.New("the ID token signature does not match any key of the provider")

	return
}

// loadMetadata 返回提供方的发现文档与签名公钥，refresh 为真时不用缓存
func (p *oidcProvider) loadMetadata(ctx context.Context, refresh bool) (metadata oidcMetadata, err error) {
	now := time.Now()

	p.mutex.Lock()
	cached, expiresAt := p.metadata, p.metadataExpiresAt
	p.mutex.Unlock()

	if !refresh && now.Before(expiresAt) {
		metadata = cached
		return
	}

	var document oidcMetadata

	err = p.get(ctx, strings.TrimRight(p.issuer, "/")+"/.well-known/openid-configuration", &document)
	if err != nil {
		return
	}

	if document.Issuer != p.issuer {
		err = fmt.Errorf("the discovery document is for issuer %q, expected %q", document.Issuer, p.issuer)
		return
	}

	endpoints := []string{document.AuthorizationEndpoint, document.TokenEndpoint, document.KeysEndpoint}

	if document.UserinfoEndpoint != "" {
		endpoints = append(endpoints, document.UserinfoEndpoint)
	}

	for _, endpoint := range endpoints {
		err = checkSecureURL(endpoint)
		if err != nil {
			err = fmt.Errorf("discovery document: %w", err)
			return
		}
	}

	document.keys, err = p.loadKeys(ctx, document.KeysEndpoint)
	if err != nil {
		return
	}

	p.mutex.Lock()
	p.metadata = document
	p.metadataExpiresAt = now.Add(oidcMetadataLifetime)
	p.mutex.Unlock()

	metadata = document

	return
}

// loadKeys 读取提供方的 RSA 签名公钥，忽略其他类型与用途的密钥
func (p *oidcProvider) loadKeys(ctx context.Context, endpoint string) (keys []oidcKey, err error) {
	var document struct {
		Keys []struct {
			ID       string `json:"kid"`
			Type     string `json:"kty"`
			Use      string `json:"use"`
			Modulus  string `json:"n"`
			Exponent string `json:"e"`
		} `json:"keys"`
	}

	err = p.get(ctx, endpoint, &document)
	if err != nil {
		return
	}

	for _, key := range document.Keys {
		if key.Type != "RSA" || (key.Use != "" && key.Use != "sig") {
			continue
		}

		var modulus, exponent []byte

		modulus, err = base64.RawURLEncoding.DecodeString(key.Modulus)
		if err != nil {
			err = fmt.Errorf("signing key %q is malformed", key.ID)
			return
		}

		exponent, err = base64.RawURLEncoding.DecodeString(key.Exponent)
		if err != nil || len(exponent) > 4 {
			err = fmt.Errorf("signing key %q is malformed", key.ID)
			return
		}

		keys = append(keys, oidcKey{
			id: key.ID,
			public: &rsa.PublicKey{
				N: new(big.Int).SetBytes(modulus),
				E: int(new(big.Int).SetBytes(exponent).Int64()),
			},
		})
	}

	return
}

// get 读取提供方的一个 JSON 文档
func (p *oidcProvider) get(ctx context.Context, address string, out any) (err error) {
	var request *http.Request

	request, err = http.NewRequestWithContext(
		ctx,
		http.MethodGet,
		address,
		nil,
	)
	if err != nil {
		return
	}

	err = fetchJSON(p.client, request, out)

	return
}

// fetchJSON 发出请求并把响应解码到 out。失败原因只含状态码与 OAuth 错误字段，不含令牌与密钥
func fetchJSON(client *http.Client, request *http.Request, out any) (err error) {
	request.Header.Set("Accept", "application/json")

	var response *http.Response

	response, err = client.Do(request)
	if err != nil {
		return
	}

	defer func() {
		_ = response.Body.Close()
	}()

	var body []byte

	body, err = io.ReadAll(io.LimitReader(response.Body, maxOIDCResponseBytes))
	if err != nil {
		return
	}

	if response.StatusCode != http.StatusOK {
		var failure struct {
			Code        string `json:"error"`
			Description string `json:"error_description"`
		}

		_ = json.Unmarshal(body, &failure)

		err = fmt.Errorf(
			"%s returned %d, error %q, description %q",
			request.URL.Path,
			response.StatusCode,
			failure.Code,
			failure.Description,
		)

		return
	}

	err = json.Unmarshal(body, out)
	if err != nil {
		err = fmt.Errorf("%s did not return the expected JSON", request.URL.Path)
	}

	return
}

// verifiedEmail 返回提供方已验证的邮箱，没有邮箱或未验证时为空
func (c oidcClaims) verifiedEmail() string {
	if c.EmailVerified != true && c.EmailVerified != "true" {
		return ""
	}

	return c.Email
}

// UnmarshalJSON 把单个字符串与字符串数组都读成数组
func (a *oidcAudience) UnmarshalJSON(content []byte) (err error) {
	var single string

	err = json.Unmarshal(content, &single)
	if err == nil {
		*a = oidcAudience{single}
		return
	}

	var several []string

	err = json.Unmarshal(content, &several)
	if err == nil {
		*a = several
	}

	return
}

// decodeTokenPart 解码 JWT 的头部或声明部分
func decodeTokenPart(part string, out any) (err error) {
	var content []byte

	content, err = base64.RawURLEncoding.DecodeString(part)
	if err == nil {
		err = json.Unmarshal(content, out)
	}

	if err != nil {
		err = errors.New("the ID token is malformed")
	}

	return
}
