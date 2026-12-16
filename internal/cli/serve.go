package cli

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"log"
	"net"
	"net/http"
	"os"
	"sync"
	"time"

	"github.com/shotpoet/grantmeter"
)

// defaultListen 是余额接口的默认监听地址
const defaultListen = ":2920"

// defaultAdminListen 是后台管理的默认监听地址
const defaultAdminListen = ":2921"

// statusLifetime 是一个账户额度结果的缓存时长
const statusLifetime = time.Minute

// accountHeader 是按账户 ID 指明账户的请求头
const accountHeader = "Grantmeter-Account"

// organizationHeader 是按组织 ID 指明账户的请求头，与 OpenAI 接口选择组织的请求头同名
const organizationHeader = "OpenAI-Organization"

// creditSummary 与 OpenAI Credit grants 接口的响应同构
type creditSummary struct {
	Object         string          `json:"object"`
	TotalGranted   float64         `json:"total_granted"`
	TotalUsed      float64         `json:"total_used"`
	TotalAvailable float64         `json:"total_available"`
	Grants         creditGrantList `json:"grants"`
}

// creditGrantList 是 creditSummary 里的赠金列表
type creditGrantList struct {
	Object string            `json:"object"`
	Data   []creditGrantItem `json:"data"`
}

// creditGrantItem 是一个赠金周期，时间为带小数的 Unix 秒
type creditGrantItem struct {
	Object      string  `json:"object"`
	GrantAmount float64 `json:"grant_amount"`
	UsedAmount  float64 `json:"used_amount"`
	EffectiveAt float64 `json:"effective_at"`
	ExpiresAt   float64 `json:"expires_at"`
}

// cachedStatus 是缓存里一个账户的额度结果
type cachedStatus struct {
	status grantmeter.Status
	// modifiedAt 是计算时配置文件的修改时间，配置变化后缓存失效
	modifiedAt time.Time
	expiresAt  time.Time
}

// statusCache 缓存各账户的额度结果，余额接口与后台管理共用
type statusCache struct {
	mutex   sync.Mutex
	entries map[string]cachedStatus
}

// serve 启动余额接口与后台管理两个 HTTP 服务，ctx 结束或任一服务出错时全部停止
func serve(ctx context.Context) (err error) {
	var file *accountFile

	file, err = loadAccountFile()
	if err != nil {
		return
	}

	err = file.assignAccountIDs()
	if err != nil {
		return
	}

	cache := &statusCache{entries: map[string]cachedStatus{}}

	var admin *adminServer

	admin, err = newAdminServer(cache)
	if err != nil {
		return
	}

	apiMux := http.NewServeMux()
	apiMux.HandleFunc("GET /v1/dashboard/billing/credit_grants", cache.handleCreditGrants)
	apiMux.HandleFunc("GET /healthz", func(writer http.ResponseWriter, _ *http.Request) {
		_, _ = fmt.Fprintln(writer, "ok")
	})

	servers := []*http.Server{
		{Addr: listenAddress(), Handler: apiMux, ReadHeaderTimeout: 10 * time.Second},
		{Addr: adminListenAddress(), Handler: admin.handler(), ReadHeaderTimeout: 10 * time.Second},
	}

	log.Printf("grantmeter %s", Version)
	log.Printf("balance API on %s, admin dashboard on %s", servers[0].Addr, servers[1].Addr)

	failures := make(chan error, len(servers))

	for _, server := range servers {
		go func() {
			failures <- server.ListenAndServe()
		}()
	}

	select {
	case <-ctx.Done():
	case err = <-failures:
	}

	shutdownContext, cancel := context.WithTimeout(context.Background(), 10*time.Second)
	defer cancel()

	for _, server := range servers {
		_ = server.Shutdown(shutdownContext)
	}

	if errors.Is(err, http.ErrServerClosed) {
		err = nil
	}

	return
}

// handleCreditGrants 返回请求头指明的账户的额度，同时带两个请求头时以账户 ID 为准。
// 配置文件每次请求重新读取，账户的改动不用重启服务
func (c *statusCache) handleCreditGrants(writer http.ResponseWriter, request *http.Request) {
	accountID := request.Header.Get(accountHeader)
	organizationID := request.Header.Get(organizationHeader)

	if accountID == "" && organizationID == "" {
		writeError(writer, http.StatusBadRequest, "the "+accountHeader+" header is required")
		return
	}

	file, err := loadAccountFile()
	if err != nil {
		log.Printf("load accounts: %v", err)
		writeError(writer, http.StatusInternalServerError, "accounts file is unreadable")

		return
	}

	var account *grantmeter.Account

	if accountID != "" {
		account = file.findByID(accountID)
	} else {
		account = file.findByOrganization(organizationID)
	}

	if account == nil {
		writeError(writer, http.StatusNotFound, "no such account")
		return
	}

	var status grantmeter.Status

	status, err = c.status(
		request.Context(),
		*account,
		file.modifiedAt,
		false,
	)
	if err != nil {
		log.Printf("account %s: %v", account.Name, err)
		writeError(writer, http.StatusBadGateway, err.Error())

		return
	}

	// 已用金额以本期赠金为上限，超出的部分不由赠金支付
	used := min(status.Used, status.GrantAmount)

	writeJSON(writer, http.StatusOK, creditSummary{
		Object:         "credit_summary",
		TotalGranted:   status.GrantAmount,
		TotalUsed:      used,
		TotalAvailable: status.Remaining,
		Grants: creditGrantList{
			Object: "list",
			Data: []creditGrantItem{{
				Object:      "credit_summary",
				GrantAmount: status.GrantAmount,
				UsedAmount:  used,
				EffectiveAt: unixSeconds(status.GrantedAt),
				ExpiresAt:   unixSeconds(status.ExpiresAt),
			}},
		},
	})
}

// status 返回账户的额度。缓存有效且不要求刷新时不请求 OpenAI
func (c *statusCache) status(
	ctx context.Context,
	account grantmeter.Account,
	modifiedAt time.Time,
	refresh bool,
) (status grantmeter.Status, err error) {
	now := time.Now()

	c.mutex.Lock()
	cached, found := c.entries[account.ID]
	c.mutex.Unlock()

	if !refresh && found && cached.modifiedAt.Equal(modifiedAt) && now.Before(cached.expiresAt) {
		status = cached.status
		return
	}

	status, err = client.Status(ctx, account, now)
	if err != nil {
		return
	}

	c.mutex.Lock()
	c.entries[account.ID] = cachedStatus{
		status:     status,
		modifiedAt: modifiedAt,
		expiresAt:  now.Add(statusLifetime),
	}
	c.mutex.Unlock()

	return
}

// checkHealth 请求本机余额接口的健康检查，供容器健康检查使用
func checkHealth(ctx context.Context) (err error) {
	var port string

	_, port, err = net.SplitHostPort(listenAddress())
	if err != nil {
		return
	}

	var request *http.Request

	request, err = http.NewRequestWithContext(
		ctx,
		http.MethodGet,
		"http://"+net.JoinHostPort("127.0.0.1", port)+"/healthz",
		nil,
	)
	if err != nil {
		return
	}

	var response *http.Response

	response, err = (&http.Client{Timeout: 5 * time.Second}).Do(request)
	if err != nil {
		return
	}

	_ = response.Body.Close()

	if response.StatusCode != http.StatusOK {
		err = fmt.Errorf("health check returned %d", response.StatusCode)
	}

	return
}

// listenAddress 取环境变量 GRANTMETER_LISTEN，未设置时为默认地址
func listenAddress() string {
	address := os.Getenv("GRANTMETER_LISTEN")
	if address == "" {
		address = defaultListen
	}

	return address
}

// adminListenAddress 取环境变量 GRANTMETER_ADMIN_LISTEN，未设置时为默认地址
func adminListenAddress() string {
	address := os.Getenv("GRANTMETER_ADMIN_LISTEN")
	if address == "" {
		address = defaultAdminListen
	}

	return address
}

// unixSeconds 把时间转换为带小数的 Unix 秒
func unixSeconds(moment time.Time) float64 {
	return float64(moment.UnixMicro()) / 1e6
}

// writeError 按 OpenAI 的错误结构输出失败原因
func writeError(writer http.ResponseWriter, status int, message string) {
	writeJSON(writer, status, map[string]any{
		"error": map[string]string{"message": message},
	})
}

// writeJSON 输出 JSON 响应
func writeJSON(writer http.ResponseWriter, status int, value any) {
	writer.Header().Set("Content-Type", "application/json")
	writer.WriteHeader(status)

	_ = json.NewEncoder(writer).Encode(value)
}
