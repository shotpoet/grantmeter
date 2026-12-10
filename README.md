# grantmeter

English | [简体中文](README.zh-CN.md)

grantmeter tracks the OpenAI API credits that come with a ChatGPT Pro or Business subscription: when the current grant was issued, when the next one arrives, how much has been spent in the cycle and how much is left. It handles any number of OpenAI accounts and comes as a command-line tool, an [admin dashboard](#admin-dashboard) and an HTTP balance API in the OpenAI credit grants format, which [NewAPI](https://github.com/QuantumNous/new-api) reads as a channel balance.

```text
$ grantmeter
main
  Org         org-AbCdEf0123456789abcdef
  Grant       $140.00
  Used        $36.4182
  Remaining   $103.5818
  Granted     2026-11-25 09:15:42 +00:00
  Next grant  2026-12-16 06:30:00 +00:00, $200.00, in 6d 4h
```

## Grant rules

From OpenAI's [API credits guide](https://developers.openai.com/api/docs/guides/chatgpt-api-credits) and [Help Center article](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions):

- The benefit is activated once. After that a grant is issued automatically each time the subscription renews.
- The first grant is prorated for the time left in the billing period at activation. Every later grant is the full amount.
- A grant expires when the subscription billing cycle ends and does not roll over. The next grant is issued at the same moment.
- Grants are spent before purchased credits. When both are used up, the API answers `429` with the error code `credit_balance_exhausted`.
- Full amount: $100, $200 or $500 for Pro, equal to the plan price. For Business, $20 per Standard seat and $100 per Premium seat, capped at $500 per workspace per month.

## Data sources

| Information | Endpoint | Credential |
| --- | --- | --- |
| Issue time, expiry time and amount of each grant | `GET https://api.openai.com/v1/dashboard/billing/credit_grants` | Browser session. An Admin Key gets 403 |
| Spend of each UTC day in the cycle | `GET https://api.openai.com/v1/organization/costs` | Admin Key |
| Per-minute usage on the day the grant was issued | `GET https://api.openai.com/v1/organization/usage/completions` | Admin Key |
| Organization the key belongs to | `GET https://api.openai.com/v1/organization` | Admin Key |

The first row is copied from the browser by hand, once per calibration. grantmeter reads the rest with the Admin Key. OpenAI's public API has no endpoint for grants or balance; see the [official OpenAPI specification](https://github.com/openai/openai-openapi).

## Install

With Go 1.27.5 or later:

```bash
go install github.com/shotpoet/grantmeter/cmd/grantmeter@latest
```

This binary has the command-line tool and the balance API, without the dashboard. From a checkout, `make build` builds the dashboard with Node.js and pnpm and writes `bin/grantmeter` with everything in it. The container image `ghcr.io/shotpoet/grantmeter` also has everything; see [HTTP service](#http-service).

## What each account needs

Three things per OpenAI account: an Admin Key, the full monthly grant amount, and one set of grant calibration data.

### Admin Key

1. Sign in to [platform.openai.com](https://platform.openai.com/) with the account and switch to the organization that receives the grants, in the top-left corner.
2. Open <https://platform.openai.com/settings/organization/admin-keys> and create an Admin Key.
3. Copy the key. It starts with `sk-admin-` and is shown only once.

grantmeter calls only the three read endpoints in the table above. Admin Keys are described in the [Admin APIs guide](https://developers.openai.com/api/docs/guides/admin-apis).

### Full monthly grant amount

This is the amount issued at each renewal, set by the plan as listed under [Grant rules](#grant-rules). Where to see it:

- Pro: the API credits benefit at <https://chatgpt.com/settings/billing>
- Business: the workspace billing settings, or <https://admin.openai.com/>

The first grant is prorated and smaller than the full amount. Give `add` the full amount; the actual amount of the first grant comes from the calibration data.

### Grant calibration data

The Credit grants page on the platform shows dates only. The issue and expiry times to the second are in the response of the request that page makes:

1. Sign in to [platform.openai.com](https://platform.openai.com/) in a browser with the account and switch to the organization that receives the grants.
2. Open the Network panel of the developer tools (`⌥⌘I` on macOS, `F12` on Windows) and type `credit_grants` in the filter box.
3. Open <https://platform.openai.com/settings/organization/billing/credit-grants>, or reload it if it is already open.
4. Select the request to `https://api.openai.com/v1/dashboard/billing/credit_grants` and copy the whole JSON from its Response tab.
5. Feed the JSON to `grantmeter sync`.

A response looks like this:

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

grantmeter reads the entries of `grants.data` whose id starts with `chatgpt_api_credits_promo_`:

| Field | Meaning |
| --- | --- |
| `grant_amount` | Amount of the grant in US dollars |
| `used_amount` | Amount of the grant already spent |
| `effective_at` | Issue time, Unix seconds with a fraction |
| `expires_at` | Expiry time, Unix seconds; also the issue time of the next grant |
| `is_scheduled` | `true` for a grant that is not in effect yet |

`date -r 1797402600` converts `effective_at` and `expires_at` to local time.

Calibrate again after any of these: a plan upgrade or downgrade, a change in Business seats, cancelling or reactivating the benefit. Cycles after a renewal are estimated; calibrating again replaces them with the exact values from the endpoint.

## Usage

Add an account under a name of your choice. The name may contain letters, digits, dots, underscores and hyphens. The Admin Key is read from stdin; this example takes it from the clipboard and sets a full monthly grant of $200:

```bash
pbpaste | grantmeter add main 200
```

`add` checks the key and records the ID of the organization it belongs to, shown as `Org` in the output.

Calibrate the grants. The Credit grants response JSON is read from stdin:

```bash
pbpaste | grantmeter sync main
```

`sync` prints the account's figures followed by `Page used`, the `used_amount` of the grants in effect in the response, to compare with `Used`, which grantmeter computes from Costs.

Show all accounts, or the named ones. `-json` prints JSON:

```bash
grantmeter
```

```bash
grantmeter -json main backup
```

To change the key or the monthly amount, run `add` again with the same name; the calibration data is kept. Rename an account, keeping everything else:

```bash
grantmeter rename main primary
```

Remove an account:

```bash
grantmeter remove primary
```

Terminal output shows times in the local time zone with the offset. JSON times are UTC in RFC 3339. The exit code is 1 when any account could not be queried.

## HTTP service

`grantmeter serve` starts two listeners with separate addresses:

| Listener | Default address | Variable | Access |
| --- | --- | --- | --- |
| Balance API | `:2920` | `GRANTMETER_LISTEN` | No sign-in. For NewAPI and other services on an internal network |
| Admin dashboard | `:2921` | `GRANTMETER_ADMIN_LISTEN` | Sign-in required. For people, through a reverse proxy |

The balance API answers with an account's balance in the shape of OpenAI's credit grants response. Every account is served at the same address; the `OpenAI-Organization` header, the one OpenAI's own API uses to select an organization, names the account by its organization ID:

```text
GET /v1/dashboard/billing/credit_grants
OpenAI-Organization: org-AbCdEf0123456789abcdef
```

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

- `total_granted` is the grant of the current cycle, `total_available` is what remains of it, and `total_used` is the cycle spend capped at the grant. `grants.data` holds the current cycle.
- Results are cached for one minute per account. The accounts file is read on every request, so `add` and `sync` take effect without a restart.
- A request without the header gets 400, and an organization with no account gets 404. A failed OpenAI request gets 502 with the reason in `error.message`.
- `GET /healthz` answers `ok`, and `grantmeter health` checks it from inside the container.
- The balance API has no authentication. Run it on an internal network and do not publish its port.

With Docker Compose, using [deployments/compose.yaml](deployments/compose.yaml):

```bash
mkdir -p data && sudo chown 65532:65532 data
```

```bash
docker compose up -d
```

```bash
pbpaste | docker compose exec -T grantmeter /grantmeter add main 200
```

```bash
pbpaste | docker compose exec -T grantmeter /grantmeter sync main
```

[docs/newapi.md](docs/newapi.md) explains how to show these balances on NewAPI channels.

## Admin dashboard

The dashboard does in a browser what the commands do: it lists every account with its balance, adds, edits and removes accounts, calibrates an account from a pasted Credit grants response, and shows the values to enter in NewAPI for each account. It is available in English and Chinese, with light and dark themes. Admin Keys never leave the server; the dashboard shows only their last four characters.

Create an administrator. The command prints a generated password, and running it again for the same email resets the password:

```bash
docker compose exec grantmeter /grantmeter admin you@example.com
```

Sign in, then change the email and the password under Settings.

To serve the dashboard under a path of an existing site, set `GRANTMETER_ADMIN_BASE` to that path and proxy the path to the admin listener. For `/grantmeter` with nginx:

```nginx
location /grantmeter/ {
    proxy_pass http://127.0.0.1:2921;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Passwords are stored as PBKDF2-SHA256 hashes. A session lasts seven days and ends when the password changes. After five failed sign-ins in a row, the source address has to wait five minutes.

The dashboard is built on [shadcn-admin](https://github.com/satnaing/shadcn-admin).

## JSON fields

| Field | Meaning |
| --- | --- |
| `name` | Account name |
| `organization_id` | ID of the OpenAI organization the Admin Key belongs to |
| `grant_amount` | Total grant of the current cycle, in US dollars like every amount below |
| `granted_at` | Issue time of the current grant |
| `expires_at` | Expiry time of the current grant |
| `next_grant_at` | Issue time of the next grant |
| `next_grant_amount` | Amount of the next grant |
| `used` | Spend since the current grant was issued |
| `remaining` | What is left of the current grant |
| `overage` | Spend beyond the current grant, paid from purchased credits |
| `estimated` | `true` when the current cycle is extrapolated from the calibration data |
| `start_day_split` | `true` when the spend of the issue day was split by usage |
| `error` | Why the query failed; a failed account has only `name`, `organization_id` and `error` |

## How the numbers are computed

**Cycle.** Grants in the calibration data that expire at the same moment form one cycle: amounts are added and the issue time is the earliest one. While the current time falls inside the calibration data, that cycle is used as is. Beyond it, cycles are extrapolated month by month from the expiry of the last calibrated cycle: each starts when the previous one expires and ends on the same day and time (UTC) of the next month, or on the last day of a month that lacks that day, with the full monthly grant as its amount.

**Next grant.** The expiry of the current cycle. If the calibration data holds a next grant that is not in effect yet, its issue time and amount are used; otherwise the amount is the full monthly grant.

**Spend.** The Costs endpoint reports spend per UTC day. Days after the issue time count in full. The issue day is split by the per-minute token usage of each line item's model, counting only the share after the issue time; the minute that spans the issue time counts as after. Line items with no per-minute usage count in full.

**Remaining.** The grant minus the spend, never below 0. Spend beyond the grant is reported as `overage`.

## Accounts file

Accounts are stored in `~/.config/grantmeter/accounts.json`; set `GRANTMETER_CONFIG` to use another path. The file holds Admin Keys, has mode `0600`, and is written by `add`, `sync` and `remove`:

```json
{
  "accounts": [
    {
      "name": "main",
      "admin_key": "sk-admin-...",
      "organization_id": "org-AbCdEf0123456789abcdef",
      "monthly_amount": 200,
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

## Use as a Go package

```go
client := &grantmeter.Client{}

status, err := client.Status(ctx, grantmeter.Account{
	AdminKey:      adminKey,
	MonthlyAmount: 200,
	Grants:        grants,
}, time.Now())
```

`grantmeter.ParseCreditGrants` turns a credit grants response into a list of grants.

## References

- [API credits guide](https://developers.openai.com/api/docs/guides/chatgpt-api-credits)
- [Help Center: API credits benefit for eligible ChatGPT subscriptions](https://help.openai.com/en/articles/20001626-api-credits-benefit-for-eligible-chatgpt-subscriptions)
- [Costs endpoint](https://developers.openai.com/api/reference/resources/organization/subresources/audit_logs/methods/get_costs)
- [Admin APIs guide](https://developers.openai.com/api/docs/guides/admin-apis)
- [Error codes](https://developers.openai.com/api/docs/guides/error-codes)
- Platform pages: [Credit grants](https://platform.openai.com/settings/organization/billing/credit-grants), [Billing overview](https://platform.openai.com/settings/organization/billing/overview), [Admin keys](https://platform.openai.com/settings/organization/admin-keys), [Usage](https://platform.openai.com/usage)

## License

[MIT](LICENSE)
