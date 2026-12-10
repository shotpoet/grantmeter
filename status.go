package grantmeter

import (
	"context"
	"math"
	"net/url"
	"strconv"
	"time"
)

// day 是 Costs 接口的汇总粒度，一个 UTC 自然日
const day = 24 * time.Hour

// Status 是一个账户当前赠金周期的额度情况，金额单位为美元
type Status struct {
	// GrantAmount 是本期赠金总额
	GrantAmount float64 `json:"grant_amount"`
	// GrantedAt 是本期赠金的发放时刻
	GrantedAt time.Time `json:"granted_at"`
	// ExpiresAt 是本期赠金的过期时刻
	ExpiresAt time.Time `json:"expires_at"`
	// NextGrantAt 与 NextGrantAmount 是下一笔赠金的发放时刻与金额
	NextGrantAt     time.Time `json:"next_grant_at"`
	NextGrantAmount float64   `json:"next_grant_amount"`
	// Used 是本期发放以来的花费
	Used float64 `json:"used"`
	// Remaining 是本期赠金的剩余金额
	Remaining float64 `json:"remaining"`
	// Overage 是花费超出本期赠金的部分
	Overage float64 `json:"overage"`
	// Estimated 为 true 时本期由校准数据按月推算得出
	Estimated bool `json:"estimated"`
	// StartDaySplit 为 true 时发放当天的花费按分钟级用量比例计入本期
	StartDaySplit bool `json:"start_day_split"`
}

// Status 计算 account 在 now 所在赠金周期的消耗与剩余
func (c *Client) Status(ctx context.Context, account Account, now time.Time) (status Status, err error) {
	var cycle Cycle

	cycle, err = account.CycleAt(now)
	if err != nil {
		return
	}

	var next Cycle

	next, err = account.CycleAt(cycle.ExpiresAt)
	if err != nil {
		return
	}

	var (
		used  float64
		split bool
	)

	used, split, err = c.cycleSpend(
		ctx,
		account.AdminKey,
		cycle.EffectiveAt,
		now,
	)
	if err != nil {
		return
	}

	status = Status{
		GrantAmount:     cycle.Amount,
		GrantedAt:       cycle.EffectiveAt,
		ExpiresAt:       cycle.ExpiresAt,
		NextGrantAt:     next.EffectiveAt,
		NextGrantAmount: next.Amount,
		Used:            roundAmount(used),
		Remaining:       roundAmount(max(cycle.Amount-used, 0)),
		Overage:         roundAmount(max(used-cycle.Amount, 0)),
		Estimated:       cycle.Estimated,
		StartDaySplit:   split,
	}

	return
}

// cycleSpend 统计 start 到 now 的花费。Costs 接口按 UTC 自然日汇总，
// start 当天的花费按各模型分钟级用量的比例只计入 start 之后的部分
func (c *Client) cycleSpend(
	ctx context.Context,
	adminKey string,
	start time.Time,
	now time.Time,
) (spend float64, split bool, err error) {
	if !start.Before(now) {
		return
	}

	startDay := start.UTC().Truncate(day)

	query := url.Values{}
	query.Set("start_time", strconv.FormatInt(startDay.Unix(), 10))
	query.Set("end_time", strconv.FormatInt(now.UTC().Truncate(day).Add(day).Unix(), 10))
	query.Set("bucket_width", "1d")
	query.Set("group_by", "line_item")
	query.Set("limit", "180")

	var buckets []costBucket

	buckets, err = fetchPages[costBucket](
		ctx,
		c,
		adminKey,
		"/organization/costs",
		query,
	)
	if err != nil {
		return
	}

	// start 当天的花费先按模型汇总，其余自然日整日计入
	startDayCosts := map[string]float64{}
	startDayTotal := 0.0

	for _, bucket := range buckets {
		for _, result := range bucket.Results {
			if bucket.StartTime == startDay.Unix() && start.After(startDay) {
				startDayCosts[result.Model] += result.Amount.Value
				startDayTotal += result.Amount.Value

				continue
			}

			spend += result.Amount.Value
		}
	}

	if startDayTotal == 0 {
		return
	}

	var shares map[string]float64

	shares, err = c.usageSharesAfter(ctx, adminKey, start)
	if err != nil {
		return
	}

	// 没有分钟级用量的计费项整日计入，剩余额度不会因此高估
	for model, cost := range startDayCosts {
		share, found := shares[model]
		if !found {
			share = 1
		}

		spend += cost * share
	}

	split = true

	return
}

// usageSharesAfter 返回 moment 所在 UTC 自然日里，各模型在 moment 之后的用量占全天的比例，
// 用量按输入与输出 token 之和计，跨过 moment 的那一分钟算作之后
func (c *Client) usageSharesAfter(ctx context.Context, adminKey string, moment time.Time) (shares map[string]float64, err error) {
	startDay := moment.UTC().Truncate(day)

	query := url.Values{}
	query.Set("start_time", strconv.FormatInt(startDay.Unix(), 10))
	query.Set("end_time", strconv.FormatInt(startDay.Add(day).Unix(), 10))
	query.Set("bucket_width", "1m")
	query.Set("group_by", "model")
	query.Set("limit", "1440")

	var buckets []usageBucket

	buckets, err = fetchPages[usageBucket](
		ctx,
		c,
		adminKey,
		"/organization/usage/completions",
		query,
	)
	if err != nil {
		return
	}

	totals := map[string]float64{}
	afters := map[string]float64{}

	for _, bucket := range buckets {
		for _, result := range bucket.Results {
			tokens := result.InputTokens + result.OutputTokens
			totals[result.Model] += tokens

			if time.Unix(bucket.EndTime, 0).After(moment) {
				afters[result.Model] += tokens
			}
		}
	}

	shares = map[string]float64{}

	for model, total := range totals {
		if total > 0 {
			shares[model] = afters[model] / total
		}
	}

	return
}

// roundAmount 把金额保留到 8 位小数，去掉浮点累加的尾差
func roundAmount(amount float64) float64 {
	return math.Round(amount*1e8) / 1e8
}
