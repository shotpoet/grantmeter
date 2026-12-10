// Package cli 实现 grantmeter 的命令行：账户配置文件的读写、各子命令、终端输出与 HTTP 服务
package cli

import (
	"context"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"regexp"
	"slices"
	"strconv"
	"strings"
	"time"

	"github.com/shotpoet/grantmeter"
)

const usageText = `grantmeter tracks OpenAI subscription API credit grants: the grant cycle, the spend and the remaining credit.

Usage:
  grantmeter [status] [-json] [account...]   Show all accounts, or the named ones
  grantmeter add <account> <monthly-grant>   Add or update an account; the Admin Key is read from stdin
  grantmeter sync <account>                  Calibrate grants; the Credit grants response JSON is read from stdin
  grantmeter remove <account>                Remove an account
  grantmeter serve                           Serve balances over HTTP in the OpenAI credit grants format
  grantmeter health                          Check the HTTP service on this host
  grantmeter version                         Print the version

Environment:
  GRANTMETER_CONFIG   Accounts file, default ~/.config/grantmeter/accounts.json
  GRANTMETER_LISTEN   Listen address of serve, default :2920`

// timeLayout 是终端输出的时间格式，按本机时区显示并带时区偏移
const timeLayout = "2006-01-02 15:04:05 -07:00"

// Version 是构建时写入的版本号
var Version = "dev"

// accountNamePattern 限定账户名称的字符，名称会出现在 HTTP 服务的路径里
var accountNamePattern = regexp.MustCompile(`^[A-Za-z0-9._-]+$`)

var client = &grantmeter.Client{}

// report 是一个账户的查询结果，失败时只有名称与原因
type report struct {
	Name           string `json:"name"`
	OrganizationID string `json:"organization_id"`
	*grantmeter.Status
	Error string `json:"error,omitempty"`
}

// Run 按第一个参数分发子命令，不是子命令时按 status 处理
func Run(ctx context.Context, args []string) (err error) {
	command := "status"

	if len(args) > 0 {
		switch args[0] {
		case "status", "add", "sync", "remove":
			command = args[0]
			args = args[1:]
		case "serve":
			err = serve(ctx)
			return
		case "health":
			err = checkHealth(ctx)
			return
		case "version":
			fmt.Println(Version)
			return
		case "help", "-h", "--help":
			fmt.Println(usageText)
			return
		}
	}

	var file *accountFile

	file, err = loadAccountFile()
	if err != nil {
		return
	}

	switch command {
	case "add":
		err = addAccount(ctx, file, args)
	case "sync":
		err = syncAccount(ctx, file, args)
	case "remove":
		err = removeAccount(file, args)
	default:
		err = showStatus(ctx, file, args)
	}

	return
}

// addAccount 添加账户，账户已存在时更新它的 Admin Key 与每月赠金
func addAccount(ctx context.Context, file *accountFile, args []string) (err error) {
	if len(args) != 2 {
		err = errors.New("usage: grantmeter add <account> <monthly-grant>")
		return
	}

	if !accountNamePattern.MatchString(args[0]) {
		err = fmt.Errorf("account name may only contain letters, digits, dots, underscores and hyphens: %s", args[0])
		return
	}

	var monthlyAmount float64

	monthlyAmount, err = strconv.ParseFloat(args[1], 64)
	if err != nil || monthlyAmount <= 0 {
		err = fmt.Errorf("monthly grant must be a US dollar amount greater than 0: %s", args[1])
		return
	}

	var adminKey string

	adminKey, err = readInput("Paste the Admin Key, press Enter, then Ctrl-D")
	if err != nil {
		return
	}

	// 读取所属组织，确认密钥有效
	var organization grantmeter.Organization

	organization, err = client.Organization(ctx, adminKey)
	if err != nil {
		return
	}

	action := "Updated"
	account := file.find(args[0])

	if account == nil {
		action = "Added"

		file.Accounts = append(file.Accounts, grantmeter.Account{Name: args[0]})
		account = &file.Accounts[len(file.Accounts)-1]
	}

	account.AdminKey = adminKey
	account.OrganizationID = organization.ID
	account.MonthlyAmount = monthlyAmount

	err = file.save()
	if err != nil {
		return
	}

	fmt.Printf(
		"%s %s: organization %s (%s), monthly grant %s\n",
		action,
		account.Name,
		organization.Title,
		organization.ID,
		formatAmount(monthlyAmount),
	)

	return
}

// syncAccount 用 Credit grants 接口的响应替换账户的校准数据，并输出校准后的额度
func syncAccount(ctx context.Context, file *accountFile, args []string) (err error) {
	if len(args) != 1 {
		err = errors.New("usage: grantmeter sync <account>")
		return
	}

	account := file.find(args[0])
	if account == nil {
		err = fmt.Errorf("no account named %s, run grantmeter add first", args[0])
		return
	}

	var body string

	body, err = readInput("Paste the Credit grants response JSON, press Enter, then Ctrl-D")
	if err != nil {
		return
	}

	var creditGrants []grantmeter.CreditGrant

	creditGrants, err = grantmeter.ParseCreditGrants([]byte(body))
	if err != nil {
		return
	}

	// 页面上的已用金额只累计当前生效的赠金，用来对照按 Costs 算出的周期消耗
	now := time.Now()
	pageUsed := 0.0
	account.Grants = nil

	for _, creditGrant := range creditGrants {
		account.Grants = append(account.Grants, creditGrant.Grant)

		if !now.Before(creditGrant.EffectiveAt) && now.Before(creditGrant.ExpiresAt) {
			pageUsed += creditGrant.UsedAmount
		}
	}

	err = file.save()
	if err != nil {
		return
	}

	fmt.Printf("Calibrated %s with %d subscription grant(s)\n", account.Name, len(creditGrants))

	current := newReport(ctx, *account, now)
	printReport(current, now)
	fmt.Printf("  Page used   %s\n", formatAmount(pageUsed))

	if current.Status == nil {
		err = errors.New(current.Error)
	}

	return
}

// removeAccount 删除账户
func removeAccount(file *accountFile, args []string) (err error) {
	if len(args) != 1 {
		err = errors.New("usage: grantmeter remove <account>")
		return
	}

	if file.find(args[0]) == nil {
		err = fmt.Errorf("no account named %s", args[0])
		return
	}

	file.Accounts = slices.DeleteFunc(file.Accounts, func(account grantmeter.Account) bool {
		return account.Name == args[0]
	})

	err = file.save()
	if err != nil {
		return
	}

	fmt.Printf("Removed %s\n", args[0])

	return
}

// showStatus 输出全部或指定账户的额度，带 -json 时输出 JSON
func showStatus(ctx context.Context, file *accountFile, args []string) (err error) {
	// 参数里除 -json 外都是账户名称
	jsonOutput := false

	var names []string

	for _, arg := range args {
		if arg == "-json" || arg == "--json" {
			jsonOutput = true
			continue
		}

		names = append(names, arg)
	}

	var accounts []grantmeter.Account

	accounts, err = file.selectAccounts(names)
	if err != nil {
		return
	}

	if len(accounts) == 0 {
		err = errors.New("no accounts yet, run grantmeter add first")
		return
	}

	now := time.Now()
	failed := false
	reports := make([]report, 0, len(accounts))

	for _, account := range accounts {
		current := newReport(ctx, account, now)
		failed = failed || current.Status == nil
		reports = append(reports, current)
	}

	if jsonOutput {
		encoder := json.NewEncoder(os.Stdout)
		encoder.SetIndent("", "  ")

		err = encoder.Encode(reports)
		if err != nil {
			return
		}
	} else {
		for _, current := range reports {
			printReport(current, now)
		}
	}

	if failed {
		err = errors.New("some accounts could not be queried")
	}

	return
}

// newReport 查询一个账户的额度，失败原因记入 Error
func newReport(ctx context.Context, account grantmeter.Account, now time.Time) (current report) {
	current.Name = account.Name
	current.OrganizationID = account.OrganizationID

	status, err := client.Status(ctx, account, now)
	if err != nil {
		current.Error = err.Error()
		return
	}

	current.Status = &status

	return
}

// printReport 按固定宽度的标签逐行输出一个账户的额度
func printReport(current report, now time.Time) {
	fmt.Println(current.Name)
	fmt.Printf("  Org         %s\n", current.OrganizationID)

	if current.Status == nil {
		fmt.Printf("  Error       %s\n", current.Error)
		return
	}

	grantNote := ""
	usedNote := ""

	if current.Estimated {
		grantNote = " (estimated)"
	}

	if current.StartDaySplit {
		usedNote = " (grant day split by usage)"
	}

	fmt.Printf("  Grant       %s%s\n", formatAmount(current.GrantAmount), grantNote)
	fmt.Printf("  Used        %s%s\n", formatAmount(current.Used), usedNote)
	fmt.Printf("  Remaining   %s\n", formatAmount(current.Remaining))

	if current.Overage > 0 {
		fmt.Printf("  Overage     %s\n", formatAmount(current.Overage))
	}

	fmt.Printf("  Granted     %s\n", current.GrantedAt.Local().Format(timeLayout))
	fmt.Printf(
		"  Next grant  %s, %s, in %s\n",
		current.NextGrantAt.Local().Format(timeLayout),
		formatAmount(current.NextGrantAmount),
		formatDuration(current.NextGrantAt.Sub(now)),
	)
}

// readInput 读取标准输入并去掉首尾空白。标准输入是终端时先在标准错误输出提示
func readInput(prompt string) (input string, err error) {
	var info os.FileInfo

	info, err = os.Stdin.Stat()
	if err != nil {
		return
	}

	if info.Mode()&os.ModeCharDevice != 0 {
		_, _ = fmt.Fprintln(os.Stderr, prompt)
	}

	var content []byte

	content, err = io.ReadAll(os.Stdin)
	if err != nil {
		return
	}

	input = strings.TrimSpace(string(content))
	if input == "" {
		err = errors.New("stdin is empty")
	}

	return
}

// formatAmount 把美元金额格式化为 2 至 8 位小数，去掉多余的尾零
func formatAmount(amount float64) string {
	text := strings.TrimRight(fmt.Sprintf("%.8f", amount), "0")

	for decimals := len(text) - strings.IndexByte(text, '.') - 1; decimals < 2; decimals++ {
		text += "0"
	}

	return "$" + text
}

// formatDuration 把时长格式化为 4d 2h 这样的两级单位
func formatDuration(duration time.Duration) string {
	days := int(duration / (24 * time.Hour))
	hours := int(duration % (24 * time.Hour) / time.Hour)
	minutes := int(duration % time.Hour / time.Minute)

	switch {
	case days > 0:
		return fmt.Sprintf("%dd %dh", days, hours)
	case hours > 0:
		return fmt.Sprintf("%dh %dm", hours, minutes)
	default:
		return fmt.Sprintf("%dm", minutes)
	}
}
