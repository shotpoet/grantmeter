# Channel balances in NewAPI

English | [简体中文](newapi.zh-CN.md)

[NewAPI](https://github.com/QuantumNous/new-api) can show what is left of a subscription grant as the balance of the channel that uses that OpenAI account. The channel has to be of the Advanced Custom type, whose Balance Query route may point at any address; grantmeter answers there in the format NewAPI reads.

NewAPI's behavior described here was checked against the `main` branch at commit `7572c759` (2026-12-09) and release `v1.0.0-rc.52`.

## How NewAPI queries a channel balance

The source is in [controller/channel-billing.go](https://github.com/QuantumNous/new-api/blob/main/controller/channel-billing.go) and [controller/channel_balance.go](https://github.com/QuantumNous/new-api/blob/main/controller/channel_balance.go).

| Channel type | Query | Works for an official OpenAI account |
| --- | --- | --- |
| OpenAI (1), Custom (8) | `/v1/dashboard/billing/subscription` and `/v1/dashboard/billing/usage` under the channel's base URL, with the channel key | No. OpenAI answers a key with 403, and the query address is the same as the relay address |
| Advanced Custom (58) | The route whose `incoming_path` is `/v1/dashboard/billing/credit_grants`, named Balance Query in the UI | Yes |
| Task plugin | The plugin's `buildBalanceRequest` and `parseBalance` hooks | Not applicable; task plugin channels only |

For the Balance Query route of an Advanced Custom channel ([relaykit/dto/channel_settings.go](https://github.com/QuantumNous/new-api/blob/main/relaykit/dto/channel_settings.go), [relay/channel/advancedcustom/adaptor.go](https://github.com/QuantumNous/new-api/blob/main/relay/channel/advancedcustom/adaptor.go)):

- `upstream_path` is either a path starting with `/`, appended to the channel's base URL, or a full `http` or `https` URL, so the balance query can go to a different host than the relay.
- The request is a `GET`. Without `auth` it carries `Authorization: Bearer <channel key>`. With `auth.type` set to `header` or `query` it carries `auth.name` and `auth.value`, where `{api_key}` in the value is replaced by the channel key. With `none` it carries no credential.
- The route must have no `models`, the converter `none` and pass-through off. A channel can have one such route.
- The response must be 200 and at most 256 KB. When it is a JSON object whose `object` is `credit_summary` and whose `total_available` is a number of 0 or more, `total_available` becomes the channel balance in US dollars. Any other JSON is shown as is and the balance is not updated.
- A query times out after 30 seconds. On failure the old balance stays and the error is recorded.

## Setup

1. Run `grantmeter serve` on a network NewAPI can reach, for example as a service next to NewAPI in the same Docker Compose project, where NewAPI reaches it at `http://grantmeter:2920`. See [HTTP service](../README.md#http-service).
2. Add and calibrate one grantmeter account for each OpenAI account, as described in the [README](../README.md#what-each-account-needs).
3. In NewAPI, give each OpenAI account a channel of the Advanced Custom type: base URL `https://api.openai.com`, the OpenAI API key as the key, one route for each endpoint to relay, and a Balance Query route that points at grantmeter and sends the account's organization ID in the `OpenAI-Organization` header. `grantmeter add` and `grantmeter status` print the ID as `Org`.

Channel settings for the account whose organization is `org-AbCdEf0123456789abcdef`:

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

List the relay routes the channel actually serves. Every channel uses the same `upstream_path` and its own organization ID. In the route editor this is the Balance Query tab with authentication set to Request header. With this `auth`, NewAPI sends that header alone and not the OpenAI key.

Query the balance of the channel in NewAPI's channel list to check the setup.

## Automatic disabling

- Querying one channel in the admin UI only updates its balance.
- Updating all balances, started by an administrator or every `CHANNEL_UPDATE_FREQUENCY` minutes when that variable is set, queries the enabled channels, four at a time.
- During an update of all balances, a channel whose query succeeds with a balance of 0 or less is disabled with the reason "Insufficient balance", if automatic disabling is on for that channel.
- A channel disabled this way comes back through a successful channel test when automatic enabling is on. A balance that rises again does not re-enable it.
- Multi-key channels have no balance query.

## What the balance covers

- The balance is what remains of the subscription grant. Purchased credits appear only as `total_paid_available` in the browser session endpoint, which an Admin Key cannot read. For an account that also has purchased credits, the balance reaches 0 when the grant is used up while the API still works.
- Cycles after a renewal are estimated with the full monthly grant. After a cancellation, a downgrade or a seat change, the balance is off until the account is calibrated again.
- OpenAI does not state how far Costs data lags behind usage, so the balance can trail actual spend.
