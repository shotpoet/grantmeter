// Package grantmeter 计算 OpenAI 订阅赠金的周期、消耗与剩余额度
package grantmeter

import (
	"encoding/json"
	"errors"
	"fmt"
	"math"
	"slices"
	"strings"
	"time"
)

// subscriptionGrantPrefix 是订阅赠金在 Credit grants 接口里的编号前缀
const subscriptionGrantPrefix = "chatgpt_api_credits_promo_"

// Grant 是一笔订阅赠金，金额单位为美元
type Grant struct {
	ID          string    `json:"id"`
	Amount      float64   `json:"amount"`
	EffectiveAt time.Time `json:"effective_at"`
	ExpiresAt   time.Time `json:"expires_at"`
}

// CreditGrant 是 Credit grants 接口返回的一笔订阅赠金
type CreditGrant struct {
	Grant
	// UsedAmount 是接口返回时这笔赠金已用的金额
	UsedAmount float64
}

// Account 是一个 OpenAI 组织及其订阅赠金的校准数据
type Account struct {
	// ID 在添加账户时生成且不再变化，HTTP 服务按它区分账户
	ID       string `json:"id"`
	Name     string `json:"name"`
	AdminKey string `json:"admin_key"`
	// OrganizationID 是 Admin Key 所属的 OpenAI 组织
	OrganizationID string `json:"organization_id"`
	// Grants 是校准时从 Credit grants 接口读到的订阅赠金
	Grants []Grant `json:"grants"`
}

// Cycle 是一个赠金周期，同一时刻过期的多笔赠金合并为一个周期
type Cycle struct {
	Amount      float64
	EffectiveAt time.Time
	ExpiresAt   time.Time
	// Estimated 为 true 时该周期由最后一个校准周期按月推算得出
	Estimated bool
}

// ParseCreditGrants 解析 Credit grants 接口的响应，只保留订阅赠金
func ParseCreditGrants(body []byte) (creditGrants []CreditGrant, err error) {
	var summary struct {
		Grants struct {
			Data []struct {
				ID          string  `json:"id"`
				GrantAmount float64 `json:"grant_amount"`
				UsedAmount  float64 `json:"used_amount"`
				EffectiveAt float64 `json:"effective_at"`
				ExpiresAt   float64 `json:"expires_at"`
			} `json:"data"`
		} `json:"grants"`
	}

	err = json.Unmarshal(body, &summary)
	if err != nil {
		err = fmt.Errorf("parse the credit grants response: %w", err)
		return
	}

	for _, item := range summary.Grants.Data {
		if !strings.HasPrefix(item.ID, subscriptionGrantPrefix) {
			continue
		}

		creditGrants = append(creditGrants, CreditGrant{
			Grant: Grant{
				ID:          item.ID,
				Amount:      item.GrantAmount,
				EffectiveAt: unixTime(item.EffectiveAt),
				ExpiresAt:   unixTime(item.ExpiresAt),
			},
			UsedAmount: item.UsedAmount,
		})
	}

	if len(creditGrants) == 0 {
		err = fmt.Errorf("the response has no subscription grant whose id starts with %s", subscriptionGrantPrefix)
	}

	return
}

// CycleAt 返回 moment 所在的赠金周期。moment 超出校准数据时，
// 从最后一个校准周期的过期时刻起按月推算，金额取 MonthlyAmount 的结果
func (a Account) CycleAt(moment time.Time) (cycle Cycle, err error) {
	knownCycles := a.knownCycles()
	if len(knownCycles) == 0 {
		err = errors.New("no calibrated grants, run grantmeter sync first")
		return
	}

	for _, known := range knownCycles {
		if moment.Before(known.ExpiresAt) {
			cycle = known
			return
		}
	}

	// 订阅按月续费，每次续费与最后一个校准周期的过期时刻同日同时
	anchor := knownCycles[len(knownCycles)-1].ExpiresAt
	months := 0

	for !moment.Before(addMonths(anchor, months+1)) {
		months++
	}

	cycle = Cycle{
		Amount:      a.MonthlyAmount(),
		EffectiveAt: addMonths(anchor, months),
		ExpiresAt:   addMonths(anchor, months+1),
		Estimated:   true,
	}

	return
}

// MonthlyAmount 返回订阅每次续费发放的赠金整额，没有校准数据时为 0。
// 首笔赠金按账期剩余时间折算，因此把最后一个校准周期里的每笔赠金按它占整月的比例还原，合计后取整到 10 美元
func (a Account) MonthlyAmount() float64 {
	cycles := a.knownCycles()
	if len(cycles) == 0 {
		return 0
	}

	last := cycles[len(cycles)-1]
	month := last.ExpiresAt.Sub(addMonths(last.ExpiresAt, -1))
	total := 0.0

	for _, grant := range a.Grants {
		if !grant.ExpiresAt.Equal(last.ExpiresAt) {
			continue
		}

		share := min(float64(grant.ExpiresAt.Sub(grant.EffectiveAt))/float64(month), 1)
		if share > 0 {
			total += grant.Amount / share
		}
	}

	rounded := math.Round(total/10) * 10
	if rounded <= 0 {
		return last.Amount
	}

	return rounded
}

// knownCycles 把校准数据里的赠金按过期时刻合并成周期，并按时间先后排列
func (a Account) knownCycles() (cycles []Cycle) {
	grants := slices.Clone(a.Grants)

	slices.SortFunc(grants, func(left, right Grant) int {
		if order := left.ExpiresAt.Compare(right.ExpiresAt); order != 0 {
			return order
		}

		return left.EffectiveAt.Compare(right.EffectiveAt)
	})

	for _, grant := range grants {
		last := len(cycles) - 1
		if last >= 0 && cycles[last].ExpiresAt.Equal(grant.ExpiresAt) {
			cycles[last].Amount += grant.Amount
			continue
		}

		cycles = append(cycles, Cycle{
			Amount:      grant.Amount,
			EffectiveAt: grant.EffectiveAt,
			ExpiresAt:   grant.ExpiresAt,
		})
	}

	return
}

// addMonths 返回 anchor 之后第 months 个月的同日同时（UTC），目标月份没有这一天时取当月最后一天
func addMonths(anchor time.Time, months int) time.Time {
	anchor = anchor.UTC()
	year, month, day := anchor.Date()

	monthStart := time.Date(
		year,
		month+time.Month(months),
		1,
		anchor.Hour(),
		anchor.Minute(),
		anchor.Second(),
		anchor.Nanosecond(),
		time.UTC,
	)
	monthDays := monthStart.AddDate(0, 1, -1).Day()

	return monthStart.AddDate(0, 0, min(day, monthDays)-1)
}

// unixTime 把带小数的 Unix 秒转换为 UTC 时间，精确到微秒
func unixTime(seconds float64) time.Time {
	whole, fraction := math.Modf(seconds)

	return time.Unix(int64(whole), int64(fraction*1e9)).Round(time.Microsecond).UTC()
}
