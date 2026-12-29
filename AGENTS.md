# grantmeter

## English

- Run `make lint` for localization, disclosure and code checks.
- Keep project notes in `AGENTS.md`. Use placeholders in examples. Keep hostnames, private paths, addresses, account details and credentials out of the repository and CI logs. Use the `production` environment for deployment settings.
- Calibrate from the browser's `credit_grants` response. Query Costs in UTC days with `end_time` at the next midnight. Account for prorated grants in the first cycle.
- Keep the balance service internal. Pass the generated ID in `Grantmeter-Account`. The admin balances endpoint requires an Admin API Key.
- The dashboard looks the same as the ShotPoet admin console. Keep `web/src/palette.ts`, `web/src/theme.ts` and the files in `web/src/styles/` identical to the console, and put styles of this dashboard in `content.css`.
- Use `Shell` for the page frame, `PageHeader`, `Metric` and `OverviewPanel` for pages, `SettingsSection` for settings, and `DetailModal`, `FormDialog` or `modal.confirm` for dialogs. Take icons from `lucide-react`, using the console's icon for the same meaning, and text from `web/src/lib/locales.ts`.
- Keep single sign-on and the app switcher generic and off by default. They work with any OpenID Connect provider and any script, and name neither. Without `GRANTMETER_OIDC_CLIENT_ID` and `GRANTMETER_SWITCHER_SCRIPT`, sign-in and the dashboard stay as they are. Check OpenID Connect changes against a local provider, under `GRANTMETER_ADMIN_BASE`.
- `GRANTMETER_OIDC_DIRECTORY` syncs the administrators with the user directory of the provider and creates one for every account that can sign in. The owner is always the first administrator, and the `owner` mark in the accounts file decides emergency sign-in, so it works while the provider is down. Keep the response format described in `README.md` and `README.zh-CN.md` in step with `internal/cli/directory.go`.
- Write commits in English. Maintain English documentation by default and Simplified Chinese translations. For API, header, field, status code or account ID changes, update `docs/api.md` and `docs/api.zh-CN.md` in the same commit.

## 简体中文

- `make lint` 检查语言包、信息泄露与前后端代码。
- 项目记忆只写入 `AGENTS.md`。示例用占位符，仓库与 CI 日志中省略主机名、私有路径、地址、账户信息和凭据。部署配置放在 `production` 环境。
- 用浏览器会话的 `credit_grants` 响应校准。Costs 按 UTC 自然日查询，`end_time` 取次日零点。首期赠金按剩余账期折算。
- 余额服务仅供内网调用。自动生成的账户 ID 用 `Grantmeter-Account` 请求头传递。后台全部账户余额接口使用 Admin API Key。
- 后台界面与 ShotPoet 管理后台一致。`web/src/palette.ts`、`web/src/theme.ts` 与 `web/src/styles/` 中的文件和管理后台保持相同，本后台特有的样式写在 `content.css`。
- 页面框架用 `Shell`，页面用 `PageHeader`、`Metric` 与 `OverviewPanel`，设置用 `SettingsSection`，弹窗用 `DetailModal`、`FormDialog` 或 `modal.confirm`。图标用 `lucide-react`，含义相同时与管理后台用同一个图标，文字写在 `web/src/lib/locales.ts`。
- 单点登录与应用切换器保持通用且默认关闭，适用于任何 OpenID Connect 提供方与脚本，不写具体名称。没有设置 `GRANTMETER_OIDC_CLIENT_ID` 与 `GRANTMETER_SWITCHER_SCRIPT` 时登录与界面不变。改动 OpenID Connect 登录后用本机的提供方在 `GRANTMETER_ADMIN_BASE` 子路径下验证。
- `GRANTMETER_OIDC_DIRECTORY` 让管理员与提供方的用户目录保持同步，并为可以登录的账户新建管理员。所有者固定是第一个管理员，能否应急登录以配置文件中的 `owner` 标记为准，提供方不可用时同样有效。`README.md` 与 `README.zh-CN.md` 中的响应格式须与 `internal/cli/directory.go` 一致。
- 提交信息用英文。文档默认英文，同步维护简体中文译文。接口、请求头、字段、状态码或账户 ID 规则变化时，同一次提交更新 `docs/api.md` 与 `docs/api.zh-CN.md`。
