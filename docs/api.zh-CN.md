# HTTP 接口

[English](api.md) | 简体中文

`grantmeter serve` 启动两个服务：

| 服务 | 默认地址 | 环境变量 | 访问方式 |
| --- | --- | --- | --- |
| 余额接口 | `:2920` | `GRANTMETER_LISTEN` | 不需要登录，供内部网络里的服务调用 |
| 后台接口与界面 | `:2921` | `GRANTMETER_ADMIN_LISTEN` | 需要登录；[全部账户余额](#全部账户余额)用 Admin API Key |

## 账户 ID

添加账户时自动生成 ID，形如 `gm_abcdefghij234567klmn`：`gm_` 加 20 位小写字母与数字。ID 固定不变，改名后仍是原来的 ID；删除账户后重新添加会得到新的 ID。

账户名称可任意填写，不能为空，不能与其他账户重名。

查看 ID 的位置：

- 后台的账户卡片，带复制按钮
- `grantmeter add` 与 `grantmeter status` 的输出

## 余额接口

余额接口不做鉴权，部署在内部网络，不对外发布端口。

### 查询余额

```text
GET /v1/dashboard/billing/credit_grants
Grantmeter-Account: gm_abcdefghij234567klmn
```

```bash
curl -H 'Grantmeter-Account: gm_abcdefghij234567klmn' http://grantmeter:2920/v1/dashboard/billing/credit_grants
```

用下面任一请求头指明账户，两个都带时以 `Grantmeter-Account` 为准。

| 请求头 | 值 |
| --- | --- |
| `Grantmeter-Account` | 账户 ID |
| `OpenAI-Organization` | 账户所属 OpenAI 组织的 ID |

响应与 OpenAI Credit grants 接口的结构相同，金额单位为美元，时间为 Unix 秒：

```json
{
  "object": "credit_summary",
  "total_granted": 140,
  "total_used": 36.4182,
  "total_available": 103.5818,
  "grants": {
    "object": "list",
    "data": [
      {
        "object": "credit_summary",
        "grant_amount": 140,
        "used_amount": 36.4182,
        "effective_at": 1795598142.51873,
        "expires_at": 1797402600
      }
    ]
  }
}
```

| 字段 | 含义 |
| --- | --- |
| `total_granted` | 本期赠金 |
| `total_used` | 本期消耗，以本期赠金为上限 |
| `total_available` | 本期剩余 |
| `grants.data[0].effective_at` | 本期赠金的发放时刻 |
| `grants.data[0].expires_at` | 本期赠金的过期时刻，也是下一笔的发放时刻 |

余额取自每 60 秒更新一次的[额度数据库](../README.zh-CN.md#额度数据库)，更新失败时返回上次的余额。账户的改动不用重启服务即可生效。

错误响应的结构为 `{ "error": { "message": "..." } }`：

| 状态码 | 原因 |
| --- | --- |
| 400 | 两个请求头都没有带 |
| 404 | 请求头没有对应的账户 |
| 500 | 账户配置文件无法读取 |
| 502 | 账户没有已保存的余额：尚未成功请求过 OpenAI、账户没有校准，或额度数据库不可用 |

### 健康检查

`GET /healthz` 返回 `ok`，`grantmeter health` 在容器内调用它。

## 全部账户余额

后台端口上的接口，返回全部账户的余额与合计，用 Admin API Key 认证。Docker Compose 内部的服务直接访问 `grantmeter:2921`，外部经反向代理访问。

Admin API Key 在后台的「设置」里生成，以 `grantmeter-admin-` 开头，只在生成时显示一次，服务器只保存它的摘要。同一时间只有一个有效密钥，重新生成或吊销后原密钥立即失效。它只能调用本接口，与账户的 OpenAI Admin Key 无关。

```text
GET /api/balances
Authorization: Bearer grantmeter-admin-...
```

路径相对于 `GRANTMETER_ADMIN_BASE`，下例中它是 `/grantmeter`。

Docker Compose 内部：

```bash
curl -H 'Authorization: Bearer grantmeter-admin-...' http://grantmeter:2921/grantmeter/api/balances
```

经反向代理：

```bash
curl -H 'Authorization: Bearer grantmeter-admin-...' https://example.com/grantmeter/api/balances
```

```json
{
  "object": "balance_summary",
  "total_granted": 140,
  "total_used": 36.4182,
  "total_available": 103.5818,
  "accounts": [
    {
      "id": "gm_abcdefghij234567klmn",
      "name": "main",
      "organization_id": "org-AbCdEf0123456789abcdef",
      "grant_amount": 140,
      "granted_at": "2026-11-25T09:15:42.51873Z",
      "expires_at": "2026-12-16T06:30:00Z",
      "next_grant_at": "2026-12-16T06:30:00Z",
      "next_grant_amount": 200,
      "used": 36.4182,
      "remaining": 103.5818,
      "overage": 0,
      "estimated": false,
      "start_day_split": true,
      "updated_at": "2026-12-10T08:00:00Z"
    }
  ]
}
```

| 字段 | 含义 |
| --- | --- |
| `total_granted` | 各账户本期赠金之和，单位美元，下同 |
| `total_used` | 各账户本期消耗之和，每个账户以本期赠金为上限 |
| `total_available` | 各账户本期剩余之和 |
| `accounts` | 全部账户，字段见 [JSON 字段](../README.zh-CN.md#json-字段) |

余额取自[额度数据库](../README.zh-CN.md#额度数据库)。账户最近一次更新失败时，除上次的余额外还带有原因 `error`。没有已保存余额的账户只有 `id`、`name`、`organization_id` 与 `error`，不计入合计。

| 状态码 | 原因 |
| --- | --- |
| 401 | 没有带 Admin API Key，或密钥无效 |
| 500 | 账户配置文件无法读取 |

## 后台接口

后台界面使用以下接口。路径相对于 `GRANTMETER_ADMIN_BASE`，请求体与响应体均为 JSON，错误响应结构同上。

登录后下发会话 Cookie，除登录、退出、`/api/oidc` 下的接口与[全部账户余额](#全部账户余额)外的接口都需要它。带请求体的 `POST`、`PUT` 请求以及 `DELETE` 请求须带 `X-Requested-With` 请求头，值任意。

| 请求 | 请求体 | 结果 |
| --- | --- | --- |
| `POST /api/login` | `email`、`password` | 登录 |
| `POST /api/logout` | | 退出登录 |
| `GET /api/oidc` | | `oidc`：登录按钮的文字 `name`（为空时用默认文字），没有启用[单点登录](../README.zh-CN.md#单点登录)时为 `null` |
| `GET /api/oidc/login` | | 跳转到 OpenID Connect 提供方，`?redirect=/settings` 指定登录后回到的后台页面 |
| `GET /api/oidc/callback` | | 在提供方登记的回调地址，完成登录并跳转到后台 |
| `GET /api/session` | | 当前登录的管理员 |
| `PUT /api/profile` | `email`、`current_password`、`new_password`（留空则不改密码） | 修改管理员资料 |
| `GET /api/accounts` | | `accounts`：全部账户及其已保存的余额。带 `?refresh=1` 时先向 OpenAI 重新查询 |
| `POST /api/accounts` | `name`、`admin_key`、`response`（选填，同 `sync`） | 添加账户并返回它，含新生成的 `id`；带 `response` 时一并校准 |
| `PUT /api/accounts/{id}` | `name`、`admin_key`（留空则保留密钥） | 修改账户 |
| `DELETE /api/accounts/{id}` | | 删除账户 |
| `POST /api/accounts/{id}/sync` | `response`：Credit grants 响应 JSON 的字符串 | 校准账户，返回 `account`、`grants` 与 `page_used` |
| `GET /api/api-key` | | `api_key`：当前 Admin API Key 的 `hint`（末四位）与 `created_at`，没有时为 `null` |
| `POST /api/api-key` | | 生成新密钥，返回 `key`、`hint` 与 `created_at` |
| `DELETE /api/api-key` | | 吊销密钥 |

密码登录、`GET /api/session` 与 `PUT /api/profile` 返回管理员：

| 字段 | 含义 |
| --- | --- |
| `email` | 管理员的邮箱 |
| `version` | grantmeter 的版本 |
| `single_sign_on` | 启用单点登录时为 `true`，否则没有该字段 |
| `emergency` | 启用单点登录后该管理员仍可用密码登录时为 `true`，否则没有该字段 |
| `directory` | 邮箱由提供方的[用户目录](../README.zh-CN.md#用户目录)同步时为 `true`，否则没有该字段 |
| `switcher` | [应用切换器](../README.zh-CN.md#应用切换器)的 `script` 与 `element`，没有配置时没有该字段 |

启用单点登录时：

- `POST /api/login` 对应急管理员以外的请求返回 401，提示与密码错误相同
- `PUT /api/profile` 对应急管理员以外的请求返回 403，修改 `email` 时同样返回 403
- 登录失败时跳转到 `/sign-in?error=<代码>`，具体原因写入服务端日志

| 代码 | 原因 |
| --- | --- |
| `denied` | 在提供方取消登录或被拒绝 |
| `expired` | 回调与这个浏览器 10 分钟内发起的登录不对应 |
| `forbidden` | 没有与该身份对应的管理员 |
| `unavailable` | 无法读取提供方的发现文档或签名公钥 |
| `failed` | 其他失败，例如 ID Token 没有通过核对或无法读取用户目录 |

没有启用单点登录时，`/api/oidc/login` 与 `/api/oidc/callback` 返回 404。

账户包含 `id`、`name`、`organization_id`、`key_hint`（Admin Key 末四位）与 `calibrated`。已校准的账户另有 [JSON 字段](../README.zh-CN.md#json-字段) 里的额度字段，最近一次更新失败时带有 `error`。
