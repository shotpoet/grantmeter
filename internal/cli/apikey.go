package cli

import (
	"crypto/rand"
	"crypto/sha256"
	"crypto/subtle"
	"encoding/base64"
	"encoding/hex"
	"log"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/shotpoet/grantmeter"
)

// apiKeyPrefix 是 Admin API Key 的前缀，apiKeyBytes 是前缀之后随机部分的字节数
const (
	apiKeyPrefix = "grantmeter-admin-"
	apiKeyBytes  = 32
)

// apiKey 是配置文件里保存的 Admin API Key，只存摘要
type apiKey struct {
	Hash string `json:"hash"`
	// Hint 是密钥的末 4 位
	Hint      string    `json:"hint"`
	CreatedAt time.Time `json:"created_at"`
}

// apiKeyView 是后台看到的 Admin API Key，Key 只在生成时返回
type apiKeyView struct {
	Key       string    `json:"key,omitempty"`
	Hint      string    `json:"hint"`
	CreatedAt time.Time `json:"created_at"`
}

// balanceSummary 是全部账户的余额，合计只包含算出额度的账户
type balanceSummary struct {
	Object         string   `json:"object"`
	TotalGranted   float64  `json:"total_granted"`
	TotalUsed      float64  `json:"total_used"`
	TotalAvailable float64  `json:"total_available"`
	Accounts       []report `json:"accounts"`
}

// newAPIKey 生成随机的 Admin API Key
func newAPIKey(now time.Time) (key string, record *apiKey) {
	random := make([]byte, apiKeyBytes)
	_, _ = rand.Read(random)

	key = apiKeyPrefix + base64.RawURLEncoding.EncodeToString(random)
	record = &apiKey{
		Hash:      hashAPIKey(key),
		Hint:      key[len(key)-4:],
		CreatedAt: now.UTC().Truncate(time.Second),
	}

	return
}

// hashAPIKey 返回密钥的 SHA-256 摘要。密钥是高熵随机串，不需要加盐与多轮迭代
func hashAPIKey(key string) string {
	sum := sha256.Sum256([]byte(key))

	return hex.EncodeToString(sum[:])
}

// matches 核对请求带来的密钥，没有生成过密钥时一律不通过
func (k *apiKey) matches(key string) bool {
	return k != nil && subtle.ConstantTimeCompare([]byte(hashAPIKey(key)), []byte(k.Hash)) == 1
}

// handleBalances 返回全部账户的余额，用 Authorization 请求头里的 Admin API Key 认证
func (s *adminServer) handleBalances(writer http.ResponseWriter, request *http.Request) {
	file, err := loadAccountFile()
	if err != nil {
		log.Printf("load accounts: %v", err)
		writeError(writer, http.StatusInternalServerError, "accounts file is unreadable")

		return
	}

	scheme, key, _ := strings.Cut(request.Header.Get("Authorization"), " ")
	if !strings.EqualFold(scheme, "Bearer") || !file.APIKey.matches(strings.TrimSpace(key)) {
		writer.Header().Set("WWW-Authenticate", "Bearer")
		writeError(writer, http.StatusUnauthorized, "invalid Admin API Key")

		return
	}

	reports := make([]report, len(file.Accounts))

	var group sync.WaitGroup

	for index, account := range file.Accounts {
		group.Go(func() {
			reports[index] = s.report(request, account, file.modifiedAt)
		})
	}

	group.Wait()

	summary := balanceSummary{Object: "balance_summary", Accounts: reports}

	for _, current := range reports {
		if current.Status == nil {
			continue
		}

		summary.TotalGranted += current.GrantAmount
		// 已用金额以本期赠金为上限，与单账户的余额接口一致
		summary.TotalUsed += min(current.Used, current.GrantAmount)
		summary.TotalAvailable += current.Remaining
	}

	writer.Header().Set("Cache-Control", "no-store")
	writeJSON(writer, http.StatusOK, summary)
}

// report 读取一个账户的额度，失败原因记入 Error
func (s *adminServer) report(request *http.Request, account grantmeter.Account, modifiedAt time.Time) (current report) {
	current.ID = account.ID
	current.Name = account.Name
	current.OrganizationID = account.OrganizationID

	status, err := s.cache.status(
		request.Context(),
		account,
		modifiedAt,
		false,
	)
	if err != nil {
		current.Error = err.Error()
		return
	}

	current.Status = &status

	return
}

// handleShowAPIKey 返回当前 Admin API Key 的信息，没有生成过时 api_key 为 null
func (s *adminServer) handleShowAPIKey(writer http.ResponseWriter, _ *http.Request, _ administrator) {
	file, err := loadAccountFile()
	if err != nil {
		writeError(writer, http.StatusInternalServerError, "accounts file is unreadable")
		return
	}

	var view *apiKeyView

	if file.APIKey != nil {
		view = &apiKeyView{Hint: file.APIKey.Hint, CreatedAt: file.APIKey.CreatedAt}
	}

	writeJSON(writer, http.StatusOK, map[string]any{"api_key": view})
}

// handleCreateAPIKey 生成新的 Admin API Key，原有密钥随即失效。完整密钥只在这次响应里返回
func (s *adminServer) handleCreateAPIKey(writer http.ResponseWriter, _ *http.Request, _ administrator) {
	key, record := newAPIKey(time.Now())

	if !saveAPIKey(writer, record) {
		return
	}

	writer.Header().Set("Cache-Control", "no-store")
	writeJSON(writer, http.StatusOK, apiKeyView{
		Key:       key,
		Hint:      record.Hint,
		CreatedAt: record.CreatedAt,
	})
}

// handleDeleteAPIKey 吊销 Admin API Key
func (s *adminServer) handleDeleteAPIKey(writer http.ResponseWriter, _ *http.Request, _ administrator) {
	if !saveAPIKey(writer, nil) {
		return
	}

	writeJSON(writer, http.StatusOK, map[string]bool{"ok": true})
}

// saveAPIKey 写入或清除 Admin API Key，失败时已写出响应并返回 false
func saveAPIKey(writer http.ResponseWriter, record *apiKey) bool {
	storeMutex.Lock()
	defer storeMutex.Unlock()

	file, err := loadAccountFile()
	if err != nil {
		writeError(writer, http.StatusInternalServerError, "accounts file is unreadable")
		return false
	}

	file.APIKey = record

	err = file.save()
	if err != nil {
		writeError(writer, http.StatusInternalServerError, "could not save the accounts file")
		return false
	}

	return true
}
