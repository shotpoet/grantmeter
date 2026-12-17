// Package cli 实现 grantmeter 的命令行：账户配置文件的读写、各子命令、终端输出与 HTTP 服务
package cli

import (
	"context"
	"crypto/rand"
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"os"
	"slices"
	"strings"
	"time"

	"github.com/shotpoet/grantmeter"
)

const usageText = `grantmeter tracks OpenAI subscription API credit grants: the grant cycle, the spend and the remaining credit.

Usage:
  grantmeter [status] [-json] [account...]   Show all accounts, or the named ones
  grantmeter add <account>                   Add or update an account; the Admin Key is read from stdin
  grantmeter sync <account>                  Calibrate grants; the Credit grants response JSON is read from stdin
  grantmeter rename <account> <new-name>     Rename an account
  grantmeter remove <account>                Remove an account
  grantmeter admin <email>                   Create a dashboard administrator or reset the password; prints the new password
  grantmeter serve                           Serve the balance API and the admin dashboard over HTTP
  grantmeter health                          Check the HTTP service on this host
  grantmeter version                         Print the version

Environment:
  GRANTMETER_CONFIG         Accounts file, default ~/.config/grantmeter/accounts.json
  GRANTMETER_LISTEN         Listen address of the balance API, default :2920
  GRANTMETER_ADMIN_LISTEN   Listen address of the admin dashboard, default :2921
  GRANTMETER_ADMIN_BASE     URL path the dashboard is served under, default /

Single sign-on with OpenID Connect, off without a client ID:
  GRANTMETER_OIDC_CLIENT_ID          Client ID
  GRANTMETER_OIDC_CLIENT_SECRET      Client secret
  GRANTMETER_OIDC_ISSUER             Issuer URL of the provider
  GRANTMETER_ADMIN_URL               Public URL of the dashboard; the redirect URL is this plus /api/oidc/callback
  GRANTMETER_OIDC_NAME               Label of the sign-in button, default Single sign-on
  GRANTMETER_OIDC_EMERGENCY_ADMINS   Emails that can still sign in with a password, separated by commas
  GRANTMETER_OIDC_DIRECTORY          URL of the provider's user directory; keeps administrator emails in sync

App switcher in the dashboard header, off without a script:
  GRANTMETER_SWITCHER_SCRIPT    URL of the script
  GRANTMETER_SWITCHER_ELEMENT   Custom element the script defines, default app-switcher`

// timeLayout 是终端输出的时间格式，按本机时区显示并带时区偏移
const timeLayout = "2006-01-02 15:04:05 -07:00"

// Version 是构建时写入的版本号
var Version = "dev"

var client = &grantmeter.Client{}

// report 是一个账户的额度，从未成功获取时只有账户信息与原因
type report struct {
	ID             string `json:"id"`
	Name           string `json:"name"`
	OrganizationID string `json:"organization_id"`
	balance
}

// Run 按第一个参数分发子命令，不是子命令时按 status 处理
func Run(ctx context.Context, args []string) (err error) {
	command := "status"

	if len(args) > 0 {
		switch args[0] {
		case "status", "add", "sync", "rename", "remove", "admin":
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

	err = file.assignAccountIDs()
	if err != nil {
		return
	}

	switch command {
	case "add":
		err = addAccount(ctx, file, args)
	case "sync":
		err = syncAccount(ctx, file, args)
	case "rename":
		err = renameAccount(file, args)
	case "remove":
		err = removeAccount(file, args)
	case "admin":
		err = resetAdministrator(ctx, file, args)
	default:
		err = showStatus(ctx, file, args)
	}

	return
}

// addAccount 添加账户，账户已存在时更新它的 Admin Key
func addAccount(ctx context.Context, file *accountFile, args []string) (err error) {
	if len(args) != 1 {
		err = errors.New("usage: grantmeter add <account>")
		return
	}

	var adminKey string

	adminKey, err = readInput("Paste the Admin Key, press Enter, then Ctrl-D")
	if err != nil {
		return
	}

	var (
		organization grantmeter.Organization
		created      bool
	)

	// 参数是已有账户的 ID 时更新该账户
	name := strings.TrimSpace(args[0])
	if existing := file.find(name); existing != nil {
		name = existing.Name
	}

	organization, created, err = file.upsertAccount(ctx, name, adminKey)
	if err != nil {
		return
	}

	action := "Updated"

	if created {
		action = "Added"
	}

	fmt.Printf(
		"%s %s: ID %s, organization %s (%s)\n",
		action,
		name,
		file.find(name).ID,
		organization.Title,
		organization.ID,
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
		err = fmt.Errorf("no account %s, run grantmeter add first", args[0])
		return
	}

	var body string

	body, err = readInput("Paste the Credit grants response JSON, press Enter, then Ctrl-D")
	if err != nil {
		return
	}

	var (
		count    int
		pageUsed float64
	)

	now := time.Now()

	count, pageUsed, err = file.calibrate(account, []byte(body), now)
	if err != nil {
		return
	}

	fmt.Printf("Calibrated %s with %d subscription grant(s)\n", account.Name, count)

	current := newReport(ctx, *account, now)
	printReport(current, now)
	fmt.Printf("  Page used   %s\n", formatAmount(pageUsed))

	if current.Status == nil {
		err = errors.New(current.Error)
	}

	return
}

// renameAccount 修改账户名称
func renameAccount(file *accountFile, args []string) (err error) {
	if len(args) != 2 {
		err = errors.New("usage: grantmeter rename <account> <new-name>")
		return
	}

	account := file.find(args[0])
	if account == nil {
		err = fmt.Errorf("no account %s", args[0])
		return
	}

	previous := account.Name

	err = file.renameAccount(account, strings.TrimSpace(args[1]))
	if err != nil {
		return
	}

	fmt.Printf("Renamed %s to %s\n", previous, account.Name)

	return
}

// removeAccount 删除账户
func removeAccount(file *accountFile, args []string) (err error) {
	if len(args) != 1 {
		err = errors.New("usage: grantmeter remove <account>")
		return
	}

	target := file.find(args[0])
	if target == nil {
		err = fmt.Errorf("no account %s", args[0])
		return
	}

	id, name := target.ID, target.Name

	file.Accounts = slices.DeleteFunc(file.Accounts, func(account grantmeter.Account) bool {
		return account.ID == id
	})

	err = file.save()
	if err != nil {
		return
	}

	fmt.Printf("Removed %s\n", name)

	return
}

// resetAdministrator 新建后台管理员，或重置已有管理员的密码，并输出新生成的密码。
// 配置了用户目录时，新管理员须是目录中可以登录的账户，并直接绑定
func resetAdministrator(ctx context.Context, file *accountFile, args []string) (err error) {
	if len(args) != 1 || !strings.Contains(args[0], "@") {
		err = errors.New("usage: grantmeter admin <email>")
		return
	}

	password := rand.Text()

	var passwordHash string

	passwordHash, err = hashPassword(password)
	if err != nil {
		return
	}

	action := "Reset the password of"
	current := file.findAdministrator(args[0])

	if current == nil && os.Getenv("GRANTMETER_OIDC_CLIENT_ID") != "" && os.Getenv(directoryVariable) != "" {
		var provider *oidcProvider

		provider, err = newOIDCProvider(adminBasePath())
		if err != nil {
			return
		}

		var created bool

		file, created, err = provider.admit(ctx, args[0])
		if err != nil {
			return
		}

		if created {
			action = "Created"
		}

		current = file.findAdministrator(args[0])
	}

	if current == nil {
		action = "Created"

		file.Administrators = append(file.Administrators, administrator{Email: args[0]})
		current = &file.Administrators[len(file.Administrators)-1]
	}

	current.PasswordHash = passwordHash

	if file.SessionSecret == "" {
		file.SessionSecret = rand.Text()
	}

	err = file.save()
	if err != nil {
		return
	}

	fmt.Printf("%s administrator %s\n", action, current.Email)
	fmt.Printf("Password: %s\n", password)

	return
}

// showStatus 输出全部或指定账户的额度，带 -json 时输出 JSON
func showStatus(ctx context.Context, file *accountFile, args []string) (err error) {
	// 参数里除 -json 外都是账户 ID 或名称
	jsonOutput := false

	var keys []string

	for _, arg := range args {
		if arg == "-json" || arg == "--json" {
			jsonOutput = true
			continue
		}

		keys = append(keys, arg)
	}

	var accounts []grantmeter.Account

	accounts, err = file.selectAccounts(keys)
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
	current.ID = account.ID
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
	fmt.Printf("  ID          %s\n", current.ID)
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
