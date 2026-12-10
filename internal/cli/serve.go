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

// defaultListen 是 HTTP 服务的默认监听地址
const defaultListen = ":2920"

// summaryLifetime 是一个账户额度结果的缓存时长
const summaryLifetime = time.Minute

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

// cachedSummary 是缓存里一个账户的额度结果
type cachedSummary struct {
	summary creditSummary
	// modifiedAt 是计算时配置文件的修改时间，配置变化后缓存失效
	modifiedAt time.Time
	expiresAt  time.Time
}

// organizationHeader 是指明账户的请求头，与 OpenAI 接口选择组织的请求头同名
const organizationHeader = "OpenAI-Organization"

// summaryServer 按请求头里的 OpenAI 组织 ID 提供额度查询，并缓存各账户的结果
type summaryServer struct {
	mutex   sync.Mutex
	entries map[string]cachedSummary
}

// serve 启动 HTTP 服务，ctx 结束时停止
func serve(ctx context.Context) (err error) {
	server := &summaryServer{entries: map[string]cachedSummary{}}

	mux := http.NewServeMux()
	mux.HandleFunc("GET /v1/dashboard/billing/credit_grants", server.handleCreditGrants)
	mux.HandleFunc("GET /healthz", func(writer http.ResponseWriter, _ *http.Request) {
		_, _ = fmt.Fprintln(writer, "ok")
	})

	httpServer := &http.Server{
		Addr:              listenAddress(),
		Handler:           mux,
		ReadHeaderTimeout: 10 * time.Second,
	}

	go func() {
		<-ctx.Done()

		shutdownContext, cancel := context.WithTimeout(context.Background(), 10*time.Second)
		defer cancel()

		_ = httpServer.Shutdown(shutdownContext)
	}()

	log.Printf("grantmeter %s listening on %s", Version, httpServer.Addr)

	err = httpServer.ListenAndServe()
	if errors.Is(err, http.ErrServerClosed) {
		err = nil
	}

	return
}

// handleCreditGrants 返回请求头 OpenAI-Organization 指明的账户的额度。配置文件每次请求重新读取，add 与 sync 的改动不用重启服务
func (s *summaryServer) handleCreditGrants(writer http.ResponseWriter, request *http.Request) {
	organizationID := request.Header.Get(organizationHeader)
	if organizationID == "" {
		writeError(writer, http.StatusBadRequest, "the "+organizationHeader+" header is required")
		return
	}

	file, err := loadAccountFile()
	if err != nil {
		log.Printf("load accounts: %v", err)
		writeError(writer, http.StatusInternalServerError, "accounts file is unreadable")

		return
	}

	account := file.findByOrganization(organizationID)
	if account == nil {
		writeError(writer, http.StatusNotFound, "no account for this organization")
		return
	}

	var summary creditSummary

	summary, err = s.summary(request.Context(), *account, file.modifiedAt)
	if err != nil {
		log.Printf("account %s: %v", account.Name, err)
		writeError(writer, http.StatusBadGateway, err.Error())

		return
	}

	writeJSON(writer, http.StatusOK, summary)
}

// summary 返回账户的额度，缓存有效时不请求 OpenAI
func (s *summaryServer) summary(ctx context.Context, account grantmeter.Account, modifiedAt time.Time) (summary creditSummary, err error) {
	now := time.Now()

	s.mutex.Lock()
	cached, found := s.entries[account.Name]
	s.mutex.Unlock()

	if found && cached.modifiedAt.Equal(modifiedAt) && now.Before(cached.expiresAt) {
		summary = cached.summary
		return
	}

	var status grantmeter.Status

	status, err = client.Status(ctx, account, now)
	if err != nil {
		return
	}

	// 已用金额以本期赠金为上限，超出的部分不由赠金支付
	used := min(status.Used, status.GrantAmount)

	summary = creditSummary{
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
	}

	s.mutex.Lock()
	s.entries[account.Name] = cachedSummary{
		summary:    summary,
		modifiedAt: modifiedAt,
		expiresAt:  now.Add(summaryLifetime),
	}
	s.mutex.Unlock()

	return
}

// checkHealth 请求本机 HTTP 服务的健康接口，供容器健康检查使用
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
