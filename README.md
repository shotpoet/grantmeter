# grantmeter

English | [简体中文](README.zh-CN.md)

grantmeter tracks the OpenAI API credits that come with a ChatGPT Pro or Business subscription: when the current grant was issued, when the next one arrives, how much has been spent in the cycle and how much is left. It handles any number of OpenAI accounts and comes as a command-line tool, an [admin dashboard](#admin-dashboard) and an HTTP balance API in the OpenAI credit grants format, which [NewAPI](https://github.com/QuantumNous/new-api) reads as a channel balance.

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

Two things per OpenAI account: an Admin Key and one set of grant calibration data.

### Admin Key

1. Sign in to [platform.openai.com](https://platform.openai.com/) with the account and switch to the organization that receives the grants, in the top-left corner.
2. Open <https://platform.openai.com/settings/organization/admin-keys> and create an Admin Key.
3. Copy the key. It starts with `sk-admin-` and is shown only once.

grantmeter calls only the three read endpoints in the table above. Admin Keys are described in the [Admin APIs guide](https://developers.openai.com/api/docs/guides/admin-apis).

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

Add an account under any name. The Admin Key is read from stdin; this example takes it from the clipboard:

```bash
pbpaste | grantmeter add main
```

`add` checks the key, records the organization it belongs to and gives the account an [ID](docs/api.md#account-id). Commands that take an account accept its name or its ID.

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

To change the key, run `add` again with the same name; the calibration data is kept. Rename an account, keeping everything else:

```bash
grantmeter rename main primary
```

Remove an account:

```bash
grantmeter remove primary
```

Terminal output shows times in the local time zone with the offset. JSON times are UTC in RFC 3339. The exit code is 1 when any account could not be queried.

## HTTP service

`grantmeter serve` queries the balance of every account every 60 seconds, stores it in the [balance database](#balance-database) and starts two listeners with separate addresses:

| Listener | Default address | Variable | Access |
| --- | --- | --- | --- |
| Balance API | `:2920` | `GRANTMETER_LISTEN` | No sign-in. For NewAPI and other services on an internal network |
| Admin dashboard | `:2921` | `GRANTMETER_ADMIN_LISTEN` | Sign-in required. Exposed through a reverse proxy |

Query an account's balance with its ID:

```bash
curl -H 'Grantmeter-Account: gm_abcdefghij234567klmn' http://127.0.0.1:2920/v1/dashboard/billing/credit_grants
```

[docs/api.md](docs/api.md) describes the account ID, every endpoint, the response fields and the errors. The balance API has no authentication. Run it on an internal network and do not publish its port.

With Docker Compose, using [deployments/compose.yaml](deployments/compose.yaml):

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

[docs/newapi.md](docs/newapi.md) explains how to show these balances on NewAPI channels.

## Admin dashboard

The dashboard does in a browser what the commands do: it lists every account with its balance, adds, edits and removes accounts, calibrates an account from a pasted Credit grants response, either while adding it or later from its menu, and shows the values to enter in NewAPI for each account. It is available in English and Chinese, with light and dark themes. Admin Keys never leave the server; the dashboard shows only their last four characters.

Create an administrator. The command prints a generated password, and running it again for the same email resets the password:

```bash
docker compose exec grantmeter /grantmeter admin you@example.com
```

Sign in, then change the email and the password under Settings.

Settings also generates the Admin API Key, with which other systems call the [all balances endpoint](docs/api.md#all-balances).

To serve the dashboard under a path of an existing site, set `GRANTMETER_ADMIN_BASE` to that path and proxy the path to the admin listener. For `/grantmeter` with nginx:

```nginx
location /grantmeter/ {
    proxy_pass http://127.0.0.1:2921;
    proxy_set_header Host $host;
    proxy_set_header X-Real-IP $remote_addr;
    proxy_set_header X-Forwarded-Proto $scheme;
}
```

Passwords are stored as PBKDF2-SHA256 hashes. A password session lasts seven days and ends when the password changes. After five failed sign-ins in a row, the source address has to wait five minutes.

The dashboard is a React application in `web/`, built with [Ant Design](https://ant.design) and [HeroUI](https://heroui.com), and embedded in the binary.

### Single sign-on

Administrators can sign in through any OpenID Connect provider that signs ID tokens with RS256. At the provider, register a confidential client that uses the authorization code flow, with the address of the dashboard followed by `/api/oidc/callback` as its redirect URL:

```text
https://example.com/grantmeter/api/oidc/callback
```

Then set these variables for `grantmeter serve`:

| Variable | Value |
| --- | --- |
| `GRANTMETER_OIDC_CLIENT_ID` | Client ID. Single sign-on is off without it |
| `GRANTMETER_OIDC_CLIENT_SECRET` | Client secret |
| `GRANTMETER_OIDC_ISSUER` | Issuer URL, spelled exactly as in the provider's discovery document, such as `https://id.example.com`. It must be `https`, or `http` on this host |
| `GRANTMETER_ADMIN_URL` | Public URL of the dashboard, such as `https://example.com/grantmeter`. Its path must match `GRANTMETER_ADMIN_BASE` |
| `GRANTMETER_OIDC_NAME` | Optional. Label of the sign-in button, default `Single sign-on` |
| `GRANTMETER_OIDC_EMERGENCY_ADMINS` | Optional. Emails of the administrators who can still sign in with a password, separated by commas |
| `GRANTMETER_OIDC_DIRECTORY` | Optional. URL of the provider's [user directory](#user-directory), from which the emails of the administrators are synced. It must be `https`, or `http` on this host |

- Only existing administrators can sign in; create them with `grantmeter admin` or sync them from the [user directory](#user-directory). The first sign-in links the administrator whose email equals the provider's email, ignoring case, provided that the provider sends `email_verified` as true. Later sign-ins go by the issuer and subject of the linked identity, whatever the email at the provider.
- The sign-in page redirects to the provider automatically. After a sign-out or a failed sign-in it shows a button instead.
- A session lasts 12 hours, after which the sign-in page redirects to the provider again.
- Password sign-in is open only to the emergency administrators, at `/sign-in?local=1` under the dashboard address. The password sessions of other administrators end.
- Emails cannot be changed in Settings, and passwords only by the emergency administrators.

The linked identity is stored with the administrator in the [accounts file](#accounts-file) and takes effect without a restart. Delete `oidc` to unlink an administrator, or write it by hand when the provider does not send `email_verified`:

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

### User directory

A provider can offer an endpoint that lists the accounts of the client. With `GRANTMETER_OIDC_DIRECTORY` set to its URL, the administrators follow the accounts at the provider, and every account that can sign in becomes an administrator. Any provider can implement it.

Grantmeter sends a `GET` request with HTTP Basic authentication. As at the token endpoint, the user name and the password are the client ID and the client secret, each URL-encoded first. The response has status 200 and this JSON body:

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

| Field | Meaning |
| --- | --- |
| `sub` | Subject of the account, the same as in its ID tokens |
| `email` | Current email of the account. Left out when the provider does not share it. Grantmeter links administrators by this email, so it must belong to the account |
| `owner` | `true` for the owner of the provider, at most one account |
| `enabled` | `true` when the account can sign in |

Other fields are ignored. Subjects and emails must be unique. Redirects are not followed, and the response is limited to 4 MiB.

- The directory is read when the service starts, every minute and at every single sign-on. When it cannot be read, the administrators stay as they are, and a sign-in fails.
- An administrator linked to an account always has its current email. An administrator who is not linked yet is linked to the account with the same email. For any other account that can sign in and has an email, an administrator is created without a password. Administrators who are not in the directory stay as they are.
- When an administrator who is not linked already uses the new email, the linked administrator keeps the previous one, and the log has a warning. A linked administrator whose outdated email is taken over has `<sub>@stale.invalid` until their own email can be synced.
- The owner is always the first administrator, marked with `owner` in the accounts file. Without a matching administrator, one is created without a password. If the owner is deleted or unlinked in the file, the next sync restores it.
- With `GRANTMETER_OIDC_EMERGENCY_ADMINS` set, the owner is an emergency administrator too, whatever their email. Set the password with `grantmeter admin`. The other emergency administrators go by the emails in the variable, so update it when their emails change.
- `grantmeter admin` works only for an administrator who exists or an account in the directory that can sign in. Run the command with the same environment variables as the service.
- A changed email ends the sessions of the administrator.

### App switcher

A script from another site can add an app switcher to the dashboard header:

| Variable | Value |
| --- | --- |
| `GRANTMETER_SWITCHER_SCRIPT` | URL of the script, such as `https://id.example.com/switcher.js`. It must be `https`, or `http` on this host |
| `GRANTMETER_SWITCHER_ELEMENT` | Name of the custom element that the script defines, default `app-switcher` |

After sign-in the dashboard loads the script once and places the element in the header, next to the theme menu. The `color-scheme` and `lang` of the root element follow the theme and the language of the dashboard. The script has full access to the dashboard, so use only one you trust.

## JSON fields

| Field | Meaning |
| --- | --- |
| `id` | Account ID |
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
| `updated_at` | When the balance was queried. Only in the HTTP APIs |
| `error` | Why the query failed. The HTTP APIs return it next to the last stored balance; without a balance, an account has only `id`, `name`, `organization_id` and `error` |

## How the numbers are computed

**Cycle.** Grants in the calibration data that expire at the same moment form one cycle: amounts are added and the issue time is the earliest one. While the current time falls inside the calibration data, that cycle is used as is. Beyond it, cycles are extrapolated month by month from the expiry of the last calibrated cycle: each starts when the previous one expires and ends on the same day and time (UTC) of the next month, or on the last day of a month that lacks that day, with the full monthly grant as its amount.

**Full monthly grant.** Derived from the last calibrated cycle. The first grant is prorated, so each grant of that cycle is divided by the share of the month it covers; the sum is rounded to the nearest $10.

**Next grant.** The expiry of the current cycle. If the calibration data holds a next grant that is not in effect yet, its issue time and amount are used; otherwise the amount is the full monthly grant.

**Spend.** The Costs endpoint reports spend per UTC day. Days after the issue time count in full. The issue day is split by the per-minute token usage of each line item's model, counting only the share after the issue time; the minute that spans the issue time counts as after. Line items with no per-minute usage count in full.

**Remaining.** The grant minus the spend, never below 0. Spend beyond the grant is reported as `overage`.

## Accounts file

Accounts are stored in `~/.config/grantmeter/accounts.json`; set `GRANTMETER_CONFIG` to use another path. The file holds Admin Keys, has mode `0600`, and is written by `add`, `sync` and `remove`:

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

## Balance database

`grantmeter serve` stores the latest balance of every account in `grantmeter.db`, a SQLite database in the directory of the accounts file. The directory must be writable. The dashboard and the HTTP APIs read balances from it. Refresh in the dashboard, adding or editing an account and calibrating it query OpenAI right away.

When a query fails, the last balance stays, together with the reason. A balance belongs to the organization and the calibration data it was computed from, so a recalibrated account is queried again.

The `balances` table has one row per account:

| Column | Meaning |
| --- | --- |
| `account_id` | Account ID |
| `revision` | Hash of the organization ID and the calibration data |
| `status` | Balance as JSON, or `NULL` before the first successful query |
| `updated_at` | When `status` was queried, in Unix milliseconds |
| `error` | Why the latest query failed, empty when it succeeded |

The database holds no keys. If it is deleted while the service is stopped, it is created again at the next start.

## Use as a Go package

```go
client := &grantmeter.Client{}

status, err := client.Status(ctx, grantmeter.Account{
	AdminKey:      adminKey,
	Grants:   grants,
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

Copyright (c) 2026 ShotPoet. Grantmeter is licensed under the [GNU Affero General Public License, version 3 only](LICENSE) (`AGPL-3.0-only`).
