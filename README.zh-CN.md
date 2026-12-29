# grantmeter

[English](README.md) | 简体中文

grantmeter 计算 ChatGPT Pro／Business 订阅附带的 OpenAI API 赠金额度：本期赠金的发放时间、下次发放时间、周期内的消耗与剩余金额。支持任意数量的 OpenAI 账户，提供命令行工具、[后台管理](#后台管理)与 OpenAI Credit grants 格式的 HTTP 余额接口，[NewAPI](https://github.com/QuantumNous/new-api) 能把它读作渠道余额。

```text
$ grantmeter
main
  ID          gm_abcdefghij234567klmn
  Org         org-AbCdEf0123456789abcdef
  Grant       $140.00
  Used        $36.4182
  Remaining   $103.5818
  Granted     2026-11-25 09:15:42 +00:00
  Next grant  2026-12-16 06:30:00 +00:00, $200.00, in 6d 4h
```

## 赠金规则

出自 OpenAI 的 [API credits 指南](https://developers.openai.com/api/docs/guides/chatgpt-api-credits)与[帮助中心说明](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions)：

- 权益激活一次，之后每次订阅续费时自动发放一笔赠金
- 首笔赠金按激活时账期的剩余时间折算，之后每笔为整额
- 赠金在订阅账期结束时过期，不结转；下一笔在同一时刻发放
- 赠金先于充值余额消耗，赠金与充值余额都用完时接口返回 `429`、错误码 `credit_balance_exhausted`
- 整额：Pro 为 $100、$200 或 $500，与套餐价格相同；Business 为每个 Standard 席位 $20、每个 Premium 席位 $100，工作区每月上限 $500

## 数据来源

| 信息 | 接口 | 凭证 |
| --- | --- | --- |
| 每笔赠金的发放时刻、过期时刻、金额 | `GET https://api.openai.com/v1/dashboard/billing/credit_grants` | 浏览器登录态，Admin Key 调用返回 403 |
| 周期内每个 UTC 自然日的花费 | `GET https://api.openai.com/v1/organization/costs` | Admin Key |
| 发放当天的分钟级用量 | `GET https://api.openai.com/v1/organization/usage/completions` | Admin Key |
| 密钥所属组织 | `GET https://api.openai.com/v1/organization` | Admin Key |

第一项在每次校准时由人工从浏览器复制一次，其余由 grantmeter 用 Admin Key 读取。OpenAI 的公开接口没有赠金或余额查询，接口清单见[官方 OpenAPI 规范](https://github.com/openai/openai-openapi)。

## 安装

使用 Go 1.27.5 或更高版本：

```bash
go install github.com/shotpoet/grantmeter/cmd/grantmeter@latest
```

这样安装的二进制包含命令行工具与余额接口，不含后台管理。在源码目录里执行 `make build` 会用 Node.js 与 pnpm 构建后台界面，产物 `bin/grantmeter` 包含全部功能。容器镜像 `ghcr.io/shotpoet/grantmeter` 同样包含全部功能，用法见 [HTTP 服务](#http-服务)。

## 每个账户需要的信息

每个 OpenAI 账户需要两项信息：Admin Key 与一次赠金校准数据。

### Admin Key

1. 用该账户登录 [platform.openai.com](https://platform.openai.com/)，在左上角切换到领取赠金的组织
2. 打开 <https://platform.openai.com/settings/organization/admin-keys>，创建一个 Admin Key
3. 复制密钥。密钥以 `sk-admin-` 开头，只在创建时显示一次

grantmeter 只调用上表中的三个读取接口。Admin Key 的说明见 [Admin APIs 指南](https://developers.openai.com/api/docs/guides/admin-apis)。

### 赠金校准数据

平台的 Credit grants 页面只显示日期，精确到秒的发放与过期时刻在页面请求的接口响应里：

1. 用该账户在浏览器登录 [platform.openai.com](https://platform.openai.com/)，切换到领取赠金的组织
2. 打开开发者工具的 Network 面板（macOS 为 `⌥⌘I`，Windows 为 `F12`），在筛选框输入 `credit_grants`
3. 打开 <https://platform.openai.com/settings/organization/billing/credit-grants>，页面已打开时刷新一次
4. 选中地址为 `https://api.openai.com/v1/dashboard/billing/credit_grants` 的请求，在 Response 里复制完整的 JSON
5. 把 JSON 交给 `grantmeter sync`

响应示例：

```json
{
  "object": "credit_summary",
  "total_granted": 140.0,
  "total_used": 36.4182,
  "total_available": 103.5818,
  "total_paid_available": 0.0,
  "grants": {
    "object": "list",
    "data": [
      {
        "object": "credit_summary",
        "id": "chatgpt_api_credits_promo_0123456789abcdef",
        "grant_amount": 140.0,
        "used_amount": 36.4182,
        "effective_at": 1795598142.51873,
        "expires_at": 1797402600.0,
        "is_scheduled": false,
        "is_held_for_prepaid_transition": false
      }
    ]
  }
}
```

grantmeter 读取 `grants.data` 里编号以 `chatgpt_api_credits_promo_` 开头的条目：

| 字段 | 含义 |
| --- | --- |
| `grant_amount` | 这笔赠金的金额，单位美元 |
| `used_amount` | 这笔赠金已用的金额 |
| `effective_at` | 发放时刻，Unix 秒，带小数 |
| `expires_at` | 过期时刻，Unix 秒，也是下一笔赠金的发放时刻 |
| `is_scheduled` | 为 `true` 时这笔赠金尚未生效 |

`effective_at` 与 `expires_at` 可用 `date -r 1797402600` 换算成本机时间。

以下情况之后重新校准一次：升级或降级套餐、增减 Business 席位、取消或重新激活权益。续费之后的周期由推算得出，重新校准即可换成接口给出的精确值。

## 使用

添加账户，名称任意。Admin Key 从标准输入读取，下例从剪贴板读取密钥：

```bash
pbpaste | grantmeter add main
```

`add` 会校验密钥、记下它所属的组织，并为账户生成 [ID](docs/api.zh-CN.md#账户-id)。命令里指定账户时用名称或 ID 均可。

校准赠金，Credit grants 接口的响应 JSON 从标准输入读取：

```bash
pbpaste | grantmeter sync main
```

`sync` 输出该账户的额度，并附 `Page used`，即响应里当前生效赠金的 `used_amount`，与 grantmeter 按 Costs 算出的 `Used` 对照。

查看全部账户或指定账户，`-json` 输出 JSON：

```bash
grantmeter
```

```bash
grantmeter -json main backup
```

更新密钥时对同一名称再次执行 `add`，校准数据保留。修改账户名称，其余数据不变：

```bash
grantmeter rename main primary
```

删除账户：

```bash
grantmeter remove primary
```

终端输出的时间按本机时区显示并带时区偏移，JSON 中的时间为 RFC 3339 格式的 UTC 时间。有账户查询失败时退出码为 1。

## HTTP 服务

`grantmeter serve` 每 60 秒查询全部账户的额度，保存到[额度数据库](#额度数据库)，并启动两个地址分开的服务：

| 服务 | 默认地址 | 环境变量 | 访问方式 |
| --- | --- | --- | --- |
| 余额接口 | `:2920` | `GRANTMETER_LISTEN` | 不需要登录，供内部网络里的 NewAPI 等服务调用 |
| 后台管理 | `:2921` | `GRANTMETER_ADMIN_LISTEN` | 需要登录，经反向代理对外提供 |

携带账户 ID 查询余额：

```bash
curl -H 'Grantmeter-Account: gm_abcdefghij234567klmn' http://127.0.0.1:2920/v1/dashboard/billing/credit_grants
```

账户 ID、全部接口、响应字段与错误见 [docs/api.zh-CN.md](docs/api.zh-CN.md)。余额接口不做鉴权，部署在内部网络，不对外发布端口。

用 Docker Compose 运行时使用 [deployments/compose.yaml](deployments/compose.yaml)：

```bash
mkdir -p data && sudo chown 65532:65532 data
```

```bash
docker compose up -d
```

```bash
pbpaste | docker compose exec -T grantmeter /grantmeter add main
```

```bash
pbpaste | docker compose exec -T grantmeter /grantmeter sync main
```

在 NewAPI 的渠道上显示这些余额的配置见 [docs/newapi.zh-CN.md](docs/newapi.zh-CN.md)。

## 后台管理

后台在浏览器里完成各命令的功能：列出全部账户及其余额，添加、编辑与删除账户，在添加账户时或之后从账户菜单里粘贴 Credit grants 的响应来校准，并给出每个账户在 NewAPI 里要填的值。界面有中文与英文、浅色与深色。Admin Key 不会离开服务器，后台只显示它的末四位。

创建管理员。命令输出生成的密码，对同一邮箱再次执行即重置密码：

```bash
docker compose exec grantmeter /grantmeter admin you@example.com
```

登录后在「设置」里修改邮箱与密码。

「设置」里还可以生成 Admin API Key，其他系统凭它调用[全部账户余额接口](docs/api.zh-CN.md#全部账户余额)。

把后台挂在现有站点的某个路径下时，把 `GRANTMETER_ADMIN_BASE` 设为该路径，并把这个路径反向代理到后台的监听地址。以 nginx 挂在 `/grantmeter` 为例：

```nginx
location /grantmeter/ {
    proxy_pass http://127.0.0.1:2921;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

密码以 PBKDF2-SHA256 摘要保存。密码登录的有效期为 7 天，修改密码后原有登录随即失效。同一来源连续登录失败 5 次后须等待 5 分钟。

后台界面是 `web/` 中的 React 应用，使用 [Ant Design](https://ant.design) 与 [HeroUI](https://heroui.com)，构建后嵌入二进制。

### 单点登录

管理员可以经任何用 RS256 签发 ID Token 的 OpenID Connect 提供方登录。在提供方登记一个使用授权码流程的机密客户端，回调地址为后台的地址加上 `/api/oidc/callback`：

```text
https://example.com/grantmeter/api/oidc/callback
```

然后为 `grantmeter serve` 设置以下环境变量：

| 环境变量 | 值 |
| --- | --- |
| `GRANTMETER_OIDC_CLIENT_ID` | 客户端 ID，没有设置时不启用单点登录 |
| `GRANTMETER_OIDC_CLIENT_SECRET` | 客户端密钥 |
| `GRANTMETER_OIDC_ISSUER` | 签发方地址，写法须与提供方的发现文档完全一致，例如 `https://id.example.com`。须为 `https`，或本机的 `http` |
| `GRANTMETER_ADMIN_URL` | 后台的公开地址，例如 `https://example.com/grantmeter`，路径须与 `GRANTMETER_ADMIN_BASE` 一致 |
| `GRANTMETER_OIDC_NAME` | 选填，登录按钮的文字，中文界面默认为「单点登录」，英文界面默认为 `Single sign-on` |
| `GRANTMETER_OIDC_EMERGENCY_ADMINS` | 选填，仍可用密码登录的应急管理员邮箱，用逗号分隔 |
| `GRANTMETER_OIDC_DIRECTORY` | 选填，提供方[用户目录](#用户目录)的地址，管理员的邮箱从中同步。须为 `https`，或本机的 `http` |

- 只有已有的管理员可以登录，用 `grantmeter admin` 创建，或从[用户目录](#用户目录)同步。首次登录时，提供方的 `email_verified` 为真且邮箱与管理员的相同（不区分大小写）即绑定该管理员。之后按绑定身份的签发方与 `sub` 登录，与提供方的邮箱无关
- 登录页自动跳转到提供方，退出登录后或登录失败时改为显示按钮
- 登录有效期 12 小时，到期后登录页再次跳转到提供方
- 密码登录只对应急管理员开放，地址为后台地址加上 `/sign-in?local=1`，其他管理员原有的密码登录随即失效
- 「设置」里不能修改邮箱，只有应急管理员可以修改密码

绑定的身份与管理员一起保存在[配置文件](#配置文件)里，修改后不用重启。删除 `oidc` 即解除绑定；提供方不返回 `email_verified` 时可以手动填写：

```json
{
  "administrators": [
    {
      "email": "you@example.com",
      "password_hash": "pbkdf2-sha256$...",
      "oidc": {
        "issuer": "https://id.example.com",
        "subject": "0123456789abcdef"
      }
    }
  ]
}
```

### 用户目录

提供方可以提供一个列出该客户端账户的接口。把 `GRANTMETER_OIDC_DIRECTORY` 设为它的地址后，管理员与提供方的账户保持一致，可以登录的账户都是管理员。任何提供方都可以实现这个接口。

grantmeter 用 HTTP Basic 认证发出 `GET` 请求。与令牌端点相同，用户名与密码为客户端 ID 与客户端密钥，先各自做 URL 编码。响应的状态码为 200，响应体为以下 JSON：

```json
{
  "users": [
    {
      "sub": "0123456789abcdef",
      "email": "you@example.com",
      "owner": true,
      "enabled": true
    }
  ]
}
```

| 字段 | 含义 |
| --- | --- |
| `sub` | 账户的 `sub`，与它的 ID Token 相同 |
| `email` | 账户当前的邮箱，提供方没有开放邮箱时省略。管理员按这个邮箱绑定，因此它须属于该账户 |
| `owner` | 提供方的所有者为 `true`，至多一个账户 |
| `enabled` | 账户可以登录时为 `true` |

其他字段忽略。`sub` 与邮箱须互不重复。请求不跟随重定向，响应体以 4 MiB 为上限。

- 服务启动时、每分钟以及每次单点登录时读取用户目录。无法读取时管理员保持原样，单点登录失败
- 已绑定账户的管理员，邮箱始终为该账户当前的邮箱。未绑定的管理员与邮箱相同的账户绑定。其余可以登录且有邮箱的账户新建管理员，不带密码。目录中没有的管理员保持原样
- 新邮箱已被未绑定的管理员使用时，已绑定的管理员保留原来的邮箱，并在日志中记录警告。已绑定管理员的过时邮箱被其他管理员使用时，改为 `<sub>@stale.invalid`，直到同步到他自己的邮箱
- 所有者固定是第一个管理员，在配置文件中以 `owner` 标记。没有对应的管理员时新建一个，不带密码。在文件中删除所有者或解除绑定后，下次同步时恢复
- 设置了 `GRANTMETER_OIDC_EMERGENCY_ADMINS` 时，无论邮箱是什么，所有者也是应急管理员，用 `grantmeter admin` 设置密码。其他应急管理员以该变量中的邮箱为准，他们的邮箱变化后须更新该变量
- `grantmeter admin` 只能用于已有的管理员与目录中可以登录的账户。执行该命令时的环境变量须与服务相同
- 邮箱变化后，该管理员原有的登录失效

### 应用切换器

其他站点的脚本可以在后台的页头加入应用切换器：

| 环境变量 | 值 |
| --- | --- |
| `GRANTMETER_SWITCHER_SCRIPT` | 脚本地址，例如 `https://id.example.com/switcher.js`。须为 `https`，或本机的 `http` |
| `GRANTMETER_SWITCHER_ELEMENT` | 脚本定义的自定义元素名，默认 `app-switcher` |

登录后后台加载一次该脚本，并把元素放在页头的主题菜单旁。根元素的 `color-scheme` 与 `lang` 随后台的主题与语言变化。脚本能访问后台的全部内容，只使用可信的脚本。

## JSON 字段

| 字段 | 含义 |
| --- | --- |
| `id` | 账户 ID |
| `name` | 账户名称 |
| `organization_id` | Admin Key 所属 OpenAI 组织的 ID |
| `grant_amount` | 本期赠金总额，单位美元，下同 |
| `granted_at` | 本期赠金的发放时刻 |
| `expires_at` | 本期赠金的过期时刻 |
| `next_grant_at` | 下一笔赠金的发放时刻 |
| `next_grant_amount` | 下一笔赠金的金额 |
| `used` | 本期发放以来的花费 |
| `remaining` | 本期赠金的剩余金额 |
| `overage` | 花费超出本期赠金的部分，由充值余额支付 |
| `estimated` | `true` 表示本期由校准数据按月推算得出 |
| `start_day_split` | `true` 表示发放当天的花费按用量比例计入本期 |
| `updated_at` | 查询到该额度的时刻，只在 HTTP 接口里返回 |
| `error` | 查询失败的原因。HTTP 接口同时返回上次保存的额度；没有额度的账户只有 `id`、`name`、`organization_id` 与 `error` |

## 计算口径

**周期**：校准数据里同一时刻过期的赠金合并为一个周期，金额相加，发放时刻取最早的一笔。当前时间在校准数据的范围内时直接使用该周期；超出时从最后一个校准周期的过期时刻起按月推算，每个周期从上一周期的过期时刻开始，到下个月同日同时（UTC）结束，当月没有这一天时取月末，金额取每月赠金整额。

**每月赠金整额**：从最后一个校准周期推算。首笔赠金按账期剩余时间折算，因此把该周期里的每笔赠金除以它占整月的比例，合计后取整到 10 美元。

**下次发放**：本期的过期时刻。校准数据里有尚未生效的下一笔赠金时取它的发放时刻与金额，否则金额取每月赠金整额。

**周期消耗**：Costs 接口按 UTC 自然日汇总花费。发放时刻之后的自然日整日计入；发放当天按计费项所属模型的分钟级 token 用量拆分，只计入发放时刻之后的占比，跨过发放时刻的那一分钟算作之后；没有分钟级用量的计费项整日计入。

**剩余额度**：本期赠金减周期消耗，最小为 0。周期消耗超出赠金的部分记为 `overage`。

## 配置文件

账户保存在 `~/.config/grantmeter/accounts.json`，可用环境变量 `GRANTMETER_CONFIG` 指定其他路径。文件含 Admin Key，权限为 `0600`，由 `add`、`sync`、`remove` 读写：

```json
{
  "accounts": [
    {
      "id": "gm_abcdefghij234567klmn",
      "name": "main",
      "admin_key": "sk-admin-...",
      "organization_id": "org-AbCdEf0123456789abcdef",
      "grants": [
        {
          "id": "chatgpt_api_credits_promo_0123456789abcdef",
          "amount": 140,
          "effective_at": "2026-11-25T09:15:42.51873Z",
          "expires_at": "2026-12-16T06:30:00Z"
        }
      ]
    }
  ]
}
```

## 额度数据库

`grantmeter serve` 把每个账户最近一次的额度保存在 `grantmeter.db`，这是配置文件所在目录里的 SQLite 数据库，该目录须可写。后台与 HTTP 接口从中读取额度。在后台点「刷新」、添加或编辑账户以及校准时，立即向 OpenAI 查询。

查询失败时保留上次的额度，并记下原因。额度对应计算它时的组织与校准数据，账户重新校准后重新查询。

`balances` 表每个账户一行：

| 列 | 含义 |
| --- | --- |
| `account_id` | 账户 ID |
| `revision` | 组织 ID 与校准数据的摘要 |
| `status` | JSON 格式的额度，首次查询成功之前为 `NULL` |
| `updated_at` | 查询到 `status` 的时刻，Unix 毫秒 |
| `error` | 最近一次查询失败的原因，成功时为空 |

数据库不含密钥。服务停止时删除它，下次启动会重新创建。

## 作为 Go 包使用

```go
client := &grantmeter.Client{}

status, err := client.Status(ctx, grantmeter.Account{
	AdminKey:      adminKey,
	Grants:   grants,
}, time.Now())
```

`grantmeter.ParseCreditGrants` 把 Credit grants 接口的响应解析为赠金列表。

## 参考

- [API credits 指南](https://developers.openai.com/api/docs/guides/chatgpt-api-credits)
- [帮助中心：API credits benefit for eligible ChatGPT subscriptions](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions)
- [Costs 接口](https://developers.openai.com/api/reference/resources/organization/subresources/audit_logs/methods/get_costs)
- [Admin APIs 指南](https://developers.openai.com/api/docs/guides/admin-apis)
- [错误码](https://developers.openai.com/api/docs/guides/error-codes)
- 平台页面：[Credit grants](https://platform.openai.com/settings/organization/billing/credit-grants)、[Billing overview](https://platform.openai.com/settings/organization/billing/overview)、[Admin keys](https://platform.openai.com/settings/organization/admin-keys)、[Usage](https://platform.openai.com/usage)

## 许可证

版权所有 © 2026 ShotPoet。Grantmeter 采用 [GNU Affero 通用公共许可证第 3 版](LICENSE)（仅限第 3 版，`AGPL-3.0-only`）。
