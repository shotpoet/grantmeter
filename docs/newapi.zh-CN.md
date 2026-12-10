# 在 NewAPI 中显示渠道余额

[English](newapi.md) | 简体中文

[NewAPI](https://github.com/QuantumNous/new-api) 可以把订阅赠金的剩余额度显示为使用该 OpenAI 账户的渠道的余额。渠道须为「高级自定义」类型，它的「余额查询」路由可以指向任意地址，grantmeter 在那里按 NewAPI 能读取的格式应答。

这里描述的 NewAPI 行为核对自 `main` 分支的提交 `7572c759`（2026-12-09）与发行版 `v1.0.0-rc.52`。

## NewAPI 怎样查询渠道余额

源码在 [controller/channel-billing.go](https://github.com/QuantumNous/new-api/blob/main/controller/channel-billing.go) 与 [controller/channel_balance.go](https://github.com/QuantumNous/new-api/blob/main/controller/channel_balance.go)。

| 渠道类型 | 查询方式 | 能否用于官方 OpenAI 账户 |
| --- | --- | --- |
| OpenAI（1）、自定义（8） | 用渠道密钥请求渠道地址下的 `/v1/dashboard/billing/subscription` 与 `/v1/dashboard/billing/usage` | 不能。OpenAI 对密钥返回 403，查询地址与转发地址是同一个 |
| 高级自定义（58） | 请求 `incoming_path` 为 `/v1/dashboard/billing/credit_grants` 的路由，界面名「余额查询」 | 能 |
| 任务插件 | 插件的 `buildBalanceRequest` 与 `parseBalance` 钩子 | 不适用，只用于任务插件渠道 |

高级自定义渠道的余额查询路由（[relaykit/dto/channel_settings.go](https://github.com/QuantumNous/new-api/blob/main/relaykit/dto/channel_settings.go)、[relay/channel/advancedcustom/adaptor.go](https://github.com/QuantumNous/new-api/blob/main/relay/channel/advancedcustom/adaptor.go)）：

- `upstream_path` 可以是以 `/` 开头的路径（拼在渠道地址后），也可以是完整的 `http` 或 `https` 地址，因此余额查询可以指向与转发不同的主机
- 请求方法为 `GET`。没有配置 `auth` 时发送 `Authorization: Bearer <渠道密钥>`；`auth.type` 为 `header` 或 `query` 时按 `auth.name` 与 `auth.value` 发送，`auth.value` 里的 `{api_key}` 替换为渠道密钥；为 `none` 时不带凭证
- 该路由的 `models` 须为空、转换器须为 `none`、不能开启透传，一个渠道只能有一条
- 响应须为 200 且不超过 256 KB。响应是 JSON 对象、`object` 为 `credit_summary`、`total_available` 为大于等于 0 的数时，`total_available` 记为渠道余额（美元）；其他 JSON 原样显示，不更新余额
- 单次查询超时 30 秒，失败时保留原余额并记录错误

## 配置步骤

1. 在 NewAPI 能访问的网络里运行 `grantmeter serve`，例如作为同一个 Docker Compose 项目里与 NewAPI 并列的服务，NewAPI 按 `http://grantmeter:2920` 访问。见 [HTTP 服务](../README.zh-CN.md#http-服务)
2. 按 [README](../README.zh-CN.md#每个账户需要的信息) 为每个 OpenAI 账户添加并校准一个 grantmeter 账户
3. 在 NewAPI 里为每个 OpenAI 账户建一个「高级自定义」类型的渠道：渠道地址填 `https://api.openai.com`，密钥填 OpenAI 的 API Key，为每个要转发的接口加一条路由，再加一条指向 grantmeter 的「余额查询」路由，用请求头 `OpenAI-Organization` 发送该账户的组织 ID。组织 ID 即 `grantmeter add` 与 `grantmeter status` 输出里的 `Org`

组织为 `org-AbCdEf0123456789abcdef` 的账户对应的渠道设置：

```json
{
  "advanced_custom": {
    "advanced_routes": [
      { "incoming_path": "/v1/chat/completions", "upstream_path": "/v1/chat/completions" },
      { "incoming_path": "/v1/responses", "upstream_path": "/v1/responses" },
      { "incoming_path": "/v1/images/generations", "upstream_path": "/v1/images/generations" },
      {
        "incoming_path": "/v1/dashboard/billing/credit_grants",
        "upstream_path": "http://grantmeter:2920/v1/dashboard/billing/credit_grants",
        "auth": { "type": "header", "name": "OpenAI-Organization", "value": "org-AbCdEf0123456789abcdef" }
      }
    ]
  }
}
```

转发路由按渠道实际提供的接口列出。各渠道的 `upstream_path` 相同，组织 ID 各填各的。在路由编辑器里对应「余额查询」页签，认证选「请求头」。这样配置时 NewAPI 只发送这个请求头，不会把 OpenAI 密钥发给 grantmeter。

配置后在 NewAPI 的渠道列表里查询该渠道的余额即可核对。

## 自动禁用

- 在管理端查询单个渠道只更新余额
- 「更新全部余额」由管理员触发，设置环境变量 `CHANNEL_UPDATE_FREQUENCY`（分钟）后也会定时执行，只查询已启用的渠道，同时查询 4 个
- 在「更新全部余额」中，查询成功且余额小于等于 0 的渠道，如果开启了自动禁用，会被禁用，原因记为「余额不足」
- 这样被禁用的渠道在开启「自动启用」后由渠道测试成功来恢复，余额回升本身不会恢复渠道
- 多密钥渠道不支持余额查询

## 余额的范围

- 余额是订阅赠金的剩余额度。充值余额只出现在浏览器会话接口的 `total_paid_available` 里，Admin Key 读不到。账户另有充值余额时，赠金用完后余额为 0，而接口仍可调用
- 续费之后的周期按每月赠金整额推算。订阅取消、降级或席位变化后，余额在重新校准之前与实际不符
- OpenAI 没有说明 Costs 数据相对用量的延迟，余额可能滞后于实际消耗
