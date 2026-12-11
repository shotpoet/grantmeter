package cli

import (
	"encoding/json"
	"io/fs"
	"log"
	"net"
	"net/http"
	"os"
	"path"
	"strings"
	"sync"
	"time"

	"github.com/shotpoet/grantmeter"
	"github.com/shotpoet/grantmeter/web"
)

// maxBodyBytes 是后台接口请求体的大小上限
const maxBodyBytes = 1 << 20

// adminServer 是后台管理的 HTTP 服务：登录、管理员资料、账户管理接口、全部账户余额接口与界面的静态文件
type adminServer struct {
	cache *statusCache
	// basePath 是后台所在的 URL 路径前缀，在根路径下为空
	basePath string
	limiter  *loginLimiter
	// static 是界面的构建产物，index 是写入了 base 地址的入口页
	static fs.FS
	index  []byte
}

// accountView 是后台看到的一个账户，不含 Admin Key
type accountView struct {
	ID             string `json:"id"`
	Name           string `json:"name"`
	OrganizationID string `json:"organization_id"`
	// KeyHint 是 Admin Key 的末 4 位
	KeyHint string `json:"key_hint"`
	// Calibrated 表示账户已有校准数据
	Calibrated bool `json:"calibrated"`
	*grantmeter.Status
	Error string `json:"error,omitempty"`
}

// newAdminServer 按环境变量 GRANTMETER_ADMIN_BASE 确定路径前缀，并准备界面的静态文件
func newAdminServer(cache *statusCache) *adminServer {
	basePath := strings.TrimRight(os.Getenv("GRANTMETER_ADMIN_BASE"), "/")
	if basePath != "" && !strings.HasPrefix(basePath, "/") {
		basePath = "/" + basePath
	}

	server := &adminServer{
		cache:    cache,
		basePath: basePath,
		limiter:  &loginLimiter{attempts: map[string]loginAttempt{}},
	}

	static, err := fs.Sub(web.Dist, "dist")
	if err != nil {
		return server
	}

	server.static = static

	// 入口页里的资源地址是相对的，按 base 地址解析
	var index []byte

	index, err = fs.ReadFile(static, "index.html")
	if err == nil {
		server.index = []byte(strings.Replace(
			string(index),
			`<base href="/"`,
			`<base href="`+basePath+`/"`,
			1,
		))
	}

	return server
}

// handler 返回后台的全部路由，有路径前缀时只响应前缀之下的请求
func (s *adminServer) handler() http.Handler {
	mux := http.NewServeMux()
	mux.HandleFunc("POST /api/login", s.handleLogin)
	mux.HandleFunc("POST /api/logout", s.handleLogout)
	mux.HandleFunc("GET /api/session", s.authenticated(s.handleSession))
	mux.HandleFunc("PUT /api/profile", s.authenticated(s.handleProfile))
	mux.HandleFunc("GET /api/accounts", s.authenticated(s.handleListAccounts))
	mux.HandleFunc("POST /api/accounts", s.authenticated(s.handleCreateAccount))
	mux.HandleFunc("PUT /api/accounts/{id}", s.authenticated(s.handleUpdateAccount))
	mux.HandleFunc("DELETE /api/accounts/{id}", s.authenticated(s.handleDeleteAccount))
	mux.HandleFunc("POST /api/accounts/{id}/sync", s.authenticated(s.handleSyncAccount))
	mux.HandleFunc("GET /api/api-key", s.authenticated(s.handleShowAPIKey))
	mux.HandleFunc("POST /api/api-key", s.authenticated(s.handleCreateAPIKey))
	mux.HandleFunc("DELETE /api/api-key", s.authenticated(s.handleDeleteAPIKey))
	mux.HandleFunc("GET /api/balances", s.handleBalances)
	mux.HandleFunc("/api/", func(writer http.ResponseWriter, _ *http.Request) {
		writeError(writer, http.StatusNotFound, "not found")
	})
	mux.HandleFunc("/", s.handleStatic)

	if s.basePath == "" {
		return mux
	}

	prefixed := http.StripPrefix(s.basePath, mux)

	return http.HandlerFunc(func(writer http.ResponseWriter, request *http.Request) {
		if request.URL.Path == s.basePath {
			writer.Header().Set("Location", s.basePath+"/")
			writer.WriteHeader(http.StatusMovedPermanently)

			return
		}

		prefixed.ServeHTTP(writer, request)
	})
}

// authenticated 核对登录凭证后才调用 next。写操作须带 X-Requested-With 请求头，其他站点的表单带不上它
func (s *adminServer) authenticated(next func(http.ResponseWriter, *http.Request, administrator)) http.HandlerFunc {
	return func(writer http.ResponseWriter, request *http.Request) {
		if request.Method != http.MethodGet && request.Header.Get("X-Requested-With") == "" {
			writeError(writer, http.StatusForbidden, "missing the X-Requested-With header")
			return
		}

		file, err := loadAccountFile()
		if err != nil {
			log.Printf("load accounts: %v", err)
			writeError(writer, http.StatusInternalServerError, "accounts file is unreadable")

			return
		}

		var cookie *http.Cookie

		cookie, err = request.Cookie(sessionCookie)
		if err != nil {
			writeError(writer, http.StatusUnauthorized, "not signed in")
			return
		}

		var current *administrator

		current, err = file.sessionAdministrator(cookie.Value, time.Now())
		if err != nil {
			writeError(writer, http.StatusUnauthorized, err.Error())
			return
		}

		next(writer, request, *current)
	}
}

// handleLogin 核对邮箱与密码并下发登录凭证，同一来源连续失败过多时暂停登录
func (s *adminServer) handleLogin(writer http.ResponseWriter, request *http.Request) {
	var body struct {
		Email    string `json:"email"`
		Password string `json:"password"`
	}

	if !decodeBody(writer, request, &body) {
		return
	}

	now := time.Now()
	source := clientAddress(request)

	if s.limiter.blocked(source, now) {
		writeError(writer, http.StatusTooManyRequests, "too many failed attempts, try again in a few minutes")
		return
	}

	file, err := loadAccountFile()
	if err != nil {
		log.Printf("load accounts: %v", err)
		writeError(writer, http.StatusInternalServerError, "accounts file is unreadable")

		return
	}

	current := file.findAdministrator(body.Email)
	if current == nil || file.SessionSecret == "" || !verifyPassword(current.PasswordHash, body.Password) {
		s.limiter.fail(source, now)
		writeError(writer, http.StatusUnauthorized, "wrong email or password")

		return
	}

	s.limiter.reset(source)
	s.setSession(writer, request, sessionValue{secret: file.SessionSecret, administrator: *current})
	writeJSON(writer, http.StatusOK, map[string]string{"email": current.Email, "version": Version})
}

// handleLogout 清除登录凭证
func (s *adminServer) handleLogout(writer http.ResponseWriter, _ *http.Request) {
	http.SetCookie(writer, &http.Cookie{
		Name:     sessionCookie,
		Path:     s.basePath + "/",
		MaxAge:   -1,
		HttpOnly: true,
	})
	writeJSON(writer, http.StatusOK, map[string]bool{"ok": true})
}

// handleSession 返回当前登录的管理员
func (s *adminServer) handleSession(writer http.ResponseWriter, _ *http.Request, current administrator) {
	writeJSON(writer, http.StatusOK, map[string]string{"email": current.Email, "version": Version})
}

// handleProfile 修改当前管理员的邮箱与密码，须先核对当前密码；新密码留空时只改邮箱
func (s *adminServer) handleProfile(writer http.ResponseWriter, request *http.Request, current administrator) {
	var body struct {
		Email           string `json:"email"`
		CurrentPassword string `json:"current_password"`
		NewPassword     string `json:"new_password"`
	}

	if !decodeBody(writer, request, &body) {
		return
	}

	email := strings.TrimSpace(body.Email)
	if !strings.Contains(email, "@") {
		writeError(writer, http.StatusBadRequest, "enter a valid email address")
		return
	}

	if !verifyPassword(current.PasswordHash, body.CurrentPassword) {
		writeError(writer, http.StatusForbidden, "current password is wrong")
		return
	}

	storeMutex.Lock()
	defer storeMutex.Unlock()

	file, err := loadAccountFile()
	if err != nil {
		writeError(writer, http.StatusInternalServerError, "accounts file is unreadable")
		return
	}

	stored := file.findAdministrator(current.Email)
	if stored == nil {
		writeError(writer, http.StatusUnauthorized, "not signed in")
		return
	}

	if other := file.findAdministrator(email); other != nil && other != stored {
		writeError(writer, http.StatusConflict, "another administrator already uses this email")
		return
	}

	if body.NewPassword != "" {
		stored.PasswordHash, err = hashPassword(body.NewPassword)
		if err != nil {
			writeError(writer, http.StatusBadRequest, err.Error())
			return
		}
	}

	stored.Email = email

	err = file.save()
	if err != nil {
		writeError(writer, http.StatusInternalServerError, "could not save the accounts file")
		return
	}

	// 签名含邮箱与密码摘要，资料变化后换发凭证
	s.setSession(writer, request, sessionValue{secret: file.SessionSecret, administrator: *stored})
	writeJSON(writer, http.StatusOK, map[string]string{"email": stored.Email, "version": Version})
}

// handleListAccounts 返回全部账户及其额度，各账户的额度同时计算；带 refresh 参数时不用缓存
func (s *adminServer) handleListAccounts(writer http.ResponseWriter, request *http.Request, _ administrator) {
	file, err := loadAccountFile()
	if err != nil {
		writeError(writer, http.StatusInternalServerError, "accounts file is unreadable")
		return
	}

	refresh := request.URL.Query().Get("refresh") != ""
	views := make([]accountView, len(file.Accounts))

	var group sync.WaitGroup

	for index, account := range file.Accounts {
		group.Go(func() {
			views[index] = s.view(request, account, lookup{modifiedAt: file.modifiedAt, refresh: refresh})
		})
	}

	group.Wait()
	writeJSON(writer, http.StatusOK, map[string]any{"accounts": views})
}

// handleCreateAccount 添加账户，Admin Key 经 OpenAI 校验后保存。带 Credit grants 响应时一并校准，响应无法解析时不添加账户
func (s *adminServer) handleCreateAccount(writer http.ResponseWriter, request *http.Request, _ administrator) {
	var body struct {
		Name     string `json:"name"`
		AdminKey string `json:"admin_key"`
		Response string `json:"response"`
	}

	if !decodeBody(writer, request, &body) {
		return
	}

	response := []byte(strings.TrimSpace(body.Response))
	if len(response) > 0 {
		_, err := grantmeter.ParseCreditGrants(response)
		if err != nil {
			writeError(writer, http.StatusBadRequest, err.Error())
			return
		}
	}

	storeMutex.Lock()
	defer storeMutex.Unlock()

	file, err := loadAccountFile()
	if err != nil {
		writeError(writer, http.StatusInternalServerError, "accounts file is unreadable")
		return
	}

	name := strings.TrimSpace(body.Name)
	if file.find(name) != nil {
		writeError(writer, http.StatusConflict, "an account with this name already exists")
		return
	}

	_, _, err = file.upsertAccount(request.Context(), name, strings.TrimSpace(body.AdminKey))
	if err != nil {
		writeError(writer, http.StatusBadRequest, err.Error())
		return
	}

	account := file.find(name)

	if len(response) > 0 {
		_, _, err = file.calibrate(account, response, time.Now())
		if err != nil {
			writeError(writer, http.StatusInternalServerError, "could not save the accounts file")
			return
		}
	}

	writeJSON(writer, http.StatusOK, s.view(request, *account, lookup{refresh: true}))
}

// handleUpdateAccount 修改账户的名称，带新的 Admin Key 时一并更换密钥
func (s *adminServer) handleUpdateAccount(writer http.ResponseWriter, request *http.Request, _ administrator) {
	var body struct {
		Name     string `json:"name"`
		AdminKey string `json:"admin_key"`
	}

	if !decodeBody(writer, request, &body) {
		return
	}

	storeMutex.Lock()
	defer storeMutex.Unlock()

	file, err := loadAccountFile()
	if err != nil {
		writeError(writer, http.StatusInternalServerError, "accounts file is unreadable")
		return
	}

	account := file.findByID(request.PathValue("id"))
	if account == nil {
		writeError(writer, http.StatusNotFound, "no such account")
		return
	}

	if name := strings.TrimSpace(body.Name); name != "" {
		err = file.renameAccount(account, name)
		if err != nil {
			writeError(writer, http.StatusBadRequest, err.Error())
			return
		}
	}

	adminKey := strings.TrimSpace(body.AdminKey)
	if adminKey == "" {
		adminKey = account.AdminKey
	}

	_, _, err = file.upsertAccount(request.Context(), account.Name, adminKey)
	if err != nil {
		writeError(writer, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(writer, http.StatusOK, s.view(request, *account, lookup{refresh: true}))
}

// handleDeleteAccount 删除账户
func (s *adminServer) handleDeleteAccount(writer http.ResponseWriter, request *http.Request, _ administrator) {
	storeMutex.Lock()
	defer storeMutex.Unlock()

	file, err := loadAccountFile()
	if err != nil {
		writeError(writer, http.StatusInternalServerError, "accounts file is unreadable")
		return
	}

	id := request.PathValue("id")
	if file.findByID(id) == nil {
		writeError(writer, http.StatusNotFound, "no such account")
		return
	}

	kept := file.Accounts[:0]

	for _, account := range file.Accounts {
		if account.ID != id {
			kept = append(kept, account)
		}
	}

	file.Accounts = kept

	err = file.save()
	if err != nil {
		writeError(writer, http.StatusInternalServerError, "could not save the accounts file")
		return
	}

	writeJSON(writer, http.StatusOK, map[string]bool{"ok": true})
}

// handleSyncAccount 用粘贴的 Credit grants 响应校准账户，返回校准后的额度与响应里的已用金额
func (s *adminServer) handleSyncAccount(writer http.ResponseWriter, request *http.Request, _ administrator) {
	var body struct {
		Response string `json:"response"`
	}

	if !decodeBody(writer, request, &body) {
		return
	}

	storeMutex.Lock()
	defer storeMutex.Unlock()

	file, err := loadAccountFile()
	if err != nil {
		writeError(writer, http.StatusInternalServerError, "accounts file is unreadable")
		return
	}

	account := file.findByID(request.PathValue("id"))
	if account == nil {
		writeError(writer, http.StatusNotFound, "no such account")
		return
	}

	var (
		count    int
		pageUsed float64
	)

	count, pageUsed, err = file.calibrate(account, []byte(body.Response), time.Now())
	if err != nil {
		writeError(writer, http.StatusBadRequest, err.Error())
		return
	}

	writeJSON(writer, http.StatusOK, map[string]any{
		"account":   s.view(request, *account, lookup{refresh: true}),
		"grants":    count,
		"page_used": pageUsed,
	})
}

// handleStatic 返回界面的静态文件，其余路径都返回入口页，由前端路由处理
func (s *adminServer) handleStatic(writer http.ResponseWriter, request *http.Request) {
	if request.Method != http.MethodGet && request.Method != http.MethodHead {
		writer.WriteHeader(http.StatusMethodNotAllowed)
		return
	}

	if s.index == nil {
		http.Error(writer, "The admin dashboard is not built into this binary. Use the container image, or build from source with make build.", http.StatusNotFound)
		return
	}

	name := strings.TrimPrefix(path.Clean(request.URL.Path), "/")
	if name != "" && name != "index.html" {
		info, err := fs.Stat(s.static, name)
		if err == nil && !info.IsDir() {
			// 构建产物的文件名带内容哈希，可以长期缓存
			if strings.HasPrefix(name, "assets/") {
				writer.Header().Set("Cache-Control", "public, max-age=31536000, immutable")
			}

			http.ServeFileFS(
				writer,
				request,
				s.static,
				name,
			)

			return
		}
	}

	writer.Header().Set("Content-Type", "text/html; charset=utf-8")
	writer.Header().Set("Cache-Control", "no-cache")
	_, _ = writer.Write(s.index)
}

// lookup 是读取账户额度时的缓存条件：配置文件的修改时间，以及是否跳过缓存
type lookup struct {
	modifiedAt time.Time
	refresh    bool
}

// view 组装后台看到的账户信息。已校准的账户附带额度，计算失败时附带原因
func (s *adminServer) view(request *http.Request, account grantmeter.Account, options lookup) (current accountView) {
	current = accountView{
		ID:             account.ID,
		Name:           account.Name,
		OrganizationID: account.OrganizationID,
		Calibrated:     len(account.Grants) > 0,
	}

	if len(account.AdminKey) > 4 {
		current.KeyHint = account.AdminKey[len(account.AdminKey)-4:]
	}

	if !current.Calibrated {
		return
	}

	status, err := s.cache.status(
		request.Context(),
		account,
		options.modifiedAt,
		options.refresh,
	)
	if err != nil {
		current.Error = err.Error()
		return
	}

	current.Status = &status

	return
}

// sessionValue 是签发登录凭证所需的签名密钥与管理员
type sessionValue struct {
	secret        string
	administrator administrator
}

// setSession 下发登录凭证。经 HTTPS 访问时 Cookie 只在 HTTPS 下发送
func (s *adminServer) setSession(writer http.ResponseWriter, request *http.Request, value sessionValue) {
	expiresAt := time.Now().Add(sessionLifetime)

	http.SetCookie(writer, &http.Cookie{
		Name:     sessionCookie,
		Value:    signSession(value.secret, value.administrator, expiresAt),
		Path:     s.basePath + "/",
		Expires:  expiresAt,
		HttpOnly: true,
		Secure:   request.TLS != nil || request.Header.Get("X-Forwarded-Proto") == "https",
		SameSite: http.SameSiteStrictMode,
	})
}

// decodeBody 解析 JSON 请求体，失败时已写出响应并返回 false
func decodeBody(writer http.ResponseWriter, request *http.Request, out any) bool {
	if request.Header.Get("X-Requested-With") == "" {
		writeError(writer, http.StatusForbidden, "missing the X-Requested-With header")
		return false
	}

	err := json.NewDecoder(http.MaxBytesReader(writer, request.Body, maxBodyBytes)).Decode(out)
	if err != nil {
		writeError(writer, http.StatusBadRequest, "request body is not valid JSON")
		return false
	}

	return true
}

// clientAddress 取请求的来源地址，经反向代理时取代理转发的地址
func clientAddress(request *http.Request) string {
	if forwarded := request.Header.Get("X-Real-IP"); forwarded != "" {
		return forwarded
	}

	host, _, err := net.SplitHostPort(request.RemoteAddr)
	if err != nil {
		return request.RemoteAddr
	}

	return host
}
