package grantmeter

import (
	"context"
	"encoding/json"
	"fmt"
	"io"
	"net/http"
	"net/url"
	"strings"
	"time"
)

// defaultBaseURL 是 OpenAI 接口的默认地址
const defaultBaseURL = "https://api.openai.com/v1"

// Client 用 Admin Key 调用 OpenAI 的组织管理接口
type Client struct {
	// BaseURL 为空时使用 https://api.openai.com/v1
	BaseURL string
	// HTTPClient 为空时使用 30 秒超时的客户端
	HTTPClient *http.Client
}

// Organization 是 Admin Key 所属的组织
type Organization struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	Description string `json:"description"`
}

// page 是列表接口的一页
type page[T any] struct {
	Data     []T    `json:"data"`
	HasMore  bool   `json:"has_more"`
	NextPage string `json:"next_page"`
}

// costBucket 是 Costs 接口里一个 UTC 自然日的花费，按计费项分组
type costBucket struct {
	StartTime int64 `json:"start_time"`
	Results   []struct {
		Amount struct {
			Value float64 `json:"value"`
		} `json:"amount"`
		Model string `json:"model"`
	} `json:"results"`
}

// usageBucket 是用量接口里一分钟的用量，按模型分组
type usageBucket struct {
	EndTime int64 `json:"end_time"`
	Results []struct {
		Model        string  `json:"model"`
		InputTokens  float64 `json:"input_tokens"`
		OutputTokens float64 `json:"output_tokens"`
	} `json:"results"`
}

// Organization 读取 Admin Key 所属的组织，可用来确认密钥有效
func (c *Client) Organization(ctx context.Context, adminKey string) (organization Organization, err error) {
	err = c.get(
		ctx,
		adminKey,
		"/organization",
		nil,
		&organization,
	)

	return
}

// get 请求一个接口，并把响应解码到 out
func (c *Client) get(
	ctx context.Context,
	adminKey string,
	path string,
	query url.Values,
	out any,
) (err error) {
	baseURL := c.BaseURL
	if baseURL == "" {
		baseURL = defaultBaseURL
	}

	address := strings.TrimRight(baseURL, "/") + path

	if len(query) > 0 {
		address += "?" + query.Encode()
	}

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

	request.Header.Set("Authorization", "Bearer "+adminKey)

	httpClient := c.HTTPClient
	if httpClient == nil {
		httpClient = &http.Client{Timeout: 30 * time.Second}
	}

	var response *http.Response

	response, err = httpClient.Do(request)
	if err != nil {
		return
	}

	defer func() {
		_ = response.Body.Close()
	}()

	var body []byte

	body, err = io.ReadAll(response.Body)
	if err != nil {
		return
	}

	// 失败时取 OpenAI 的错误说明，没有说明则取响应原文
	if response.StatusCode != http.StatusOK {
		var failure struct {
			Error struct {
				Message string `json:"message"`
			} `json:"error"`
		}

		_ = json.Unmarshal(body, &failure)

		message := failure.Error.Message
		if message == "" {
			message = strings.TrimSpace(string(body))
		}

		err = fmt.Errorf(
			"OpenAI %s returned %d: %s",
			path,
			response.StatusCode,
			message,
		)

		return
	}

	err = json.Unmarshal(body, out)

	return
}

// fetchPages 读取列表接口的全部分页
func fetchPages[T any](
	ctx context.Context,
	client *Client,
	adminKey string,
	path string,
	query url.Values,
) (items []T, err error) {
	for {
		var current page[T]

		err = client.get(
			ctx,
			adminKey,
			path,
			query,
			&current,
		)
		if err != nil {
			return
		}

		items = append(items, current.Data...)

		if !current.HasMore || current.NextPage == "" {
			return
		}

		query.Set("page", current.NextPage)
	}
}
