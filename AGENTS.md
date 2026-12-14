# grantmeter

## English

- Use the Go standard library only. Run `make lint` for dependency, localization, disclosure and code checks.
- Keep project notes in `AGENTS.md`. Use placeholders in examples. Keep hostnames, private paths, addresses, account details and credentials out of the repository and CI logs. Use the `production` environment for deployment settings.
- Calibrate from the browser's `credit_grants` response. Query Costs in UTC days with `end_time` at the next midnight. Account for prorated grants in the first cycle.
- Keep the balance service internal. Pass the generated ID in `Grantmeter-Account`. The admin balances endpoint requires an Admin API Key.
- Write commits in English. Maintain English documentation by default and Simplified Chinese translations. For API, header, field, status code or account ID changes, update `docs/api.md` and `docs/api.zh-CN.md` in the same commit.

## 简体中文

- Go 只用标准库。`make lint` 检查依赖、语言包、信息泄露与前后端代码。
- 项目记忆只写入 `AGENTS.md`。示例用占位符，仓库与 CI 日志中省略主机名、私有路径、地址、账户信息和凭据。部署配置放在 `production` 环境。
- 用浏览器会话的 `credit_grants` 响应校准。Costs 按 UTC 自然日查询，`end_time` 取次日零点。首期赠金按剩余账期折算。
- 余额服务仅供内网调用。自动生成的账户 ID 用 `Grantmeter-Account` 请求头传递。后台全部账户余额接口使用 Admin API Key。
- 提交信息用英文。文档默认英文，同步维护简体中文译文。接口、请求头、字段、状态码或账户 ID 规则变化时，同一次提交更新 `docs/api.md` 与 `docs/api.zh-CN.md`。
