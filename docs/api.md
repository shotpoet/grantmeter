# HTTP API

English | [简体中文](api.zh-CN.md)

`grantmeter serve` starts two listeners:

| Listener | Default address | Variable | Access |
| --- | --- | --- | --- |
| Balance API | `:2920` | `GRANTMETER_LISTEN` | No sign-in. For services on an internal network |
| Admin API and dashboard | `:2921` | `GRANTMETER_ADMIN_LISTEN` | Sign-in required; [all balances](#all-balances) takes the Admin API Key |

## Account ID

Every account gets an ID when it is added, such as `gm_abcdefghij234567klmn`: `gm_` followed by 20 lowercase letters and digits. The ID never changes, including when the account is renamed. Removing an account and adding it again gives it a new ID.

The name of an account is any non-empty text that no other account uses.

Where to find the ID:

- The account card in the dashboard, with a copy button
- The output of `grantmeter add` and of `grantmeter status`

## Balance API

The balance API has no authentication. Run it on an internal network and do not publish its port.

### Query a balance

```text
GET /v1/dashboard/billing/credit_grants
Grantmeter-Account: gm_abcdefghij234567klmn
```

```bash
curl -H 'Grantmeter-Account: gm_abcdefghij234567klmn' http://grantmeter:2920/v1/dashboard/billing/credit_grants
```

The account is named by one of these request headers. When both are sent, `Grantmeter-Account` is used.

| Header | Value |
| --- | --- |
| `Grantmeter-Account` | Account ID |
| `OpenAI-Organization` | ID of the OpenAI organization of the account |

The response has the shape of OpenAI's credit grants response. Amounts are in US dollars and times are Unix seconds:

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

| Field | Meaning |
| --- | --- |
| `total_granted` | Grant of the current cycle |
| `total_used` | Spend of the current cycle, capped at the grant |
| `total_available` | What remains of the grant |
| `grants.data[0].effective_at` | Issue time of the current grant |
| `grants.data[0].expires_at` | Expiry time of the current grant, also the issue time of the next one |

Balances come from the [balance database](../README.md#balance-database), which is updated every 60 seconds. When an update fails, the last balance is returned. Changes to accounts take effect without a restart.

Errors have the shape `{ "error": { "message": "..." } }`:

| Status | Cause |
| --- | --- |
| 400 | Neither header was sent |
| 404 | No account matches the header |
| 500 | The accounts file is unreadable |
| 502 | No balance is stored for the account: no request to OpenAI has succeeded yet, the account is not calibrated or the balance database is unavailable |

### Health check

`GET /healthz` answers `ok`. `grantmeter health` calls it from inside the container.

## All balances

An endpoint of the admin listener that returns the balance of every account with totals. It is authenticated with the Admin API Key. Services in the same Docker Compose project reach it at `grantmeter:2921`; outside callers go through the reverse proxy.

Generate the Admin API Key under Settings in the dashboard. It starts with `grantmeter-admin-`, is shown only once, and only its hash is stored. There is one valid key at a time: regenerating or revoking it disables the old one immediately. It grants access to this endpoint only, and is unrelated to the OpenAI Admin Keys of the accounts.

```text
GET /api/balances
Authorization: Bearer grantmeter-admin-...
```

The path is relative to `GRANTMETER_ADMIN_BASE`, which is `/grantmeter` in these examples.

Inside Docker Compose:

```bash
curl -H 'Authorization: Bearer grantmeter-admin-...' http://grantmeter:2921/grantmeter/api/balances
```

Through the reverse proxy:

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

| Field | Meaning |
| --- | --- |
| `total_granted` | Sum of the current grants, in US dollars like all amounts |
| `total_used` | Sum of the current spend, each account capped at its grant |
| `total_available` | Sum of what remains |
| `accounts` | Every account, with the fields listed under [JSON fields](../README.md#json-fields) |

Balances come from the [balance database](../README.md#balance-database). When the latest update of an account failed, `error` has the reason next to the last balance. An account without a stored balance has only `id`, `name`, `organization_id` and `error`, and is left out of the totals.

| Status | Cause |
| --- | --- |
| 401 | The Admin API Key is missing or invalid |
| 500 | The accounts file is unreadable |

## Admin API

The dashboard uses these endpoints. Paths are relative to `GRANTMETER_ADMIN_BASE`. Request and response bodies are JSON, and errors have the same shape as above.

Signing in sets a session cookie, which every endpoint except sign-in, sign-out, the `/api/oidc` endpoints and [all balances](#all-balances) requires. Every `POST` and `PUT` request with a body, and every `DELETE` request, must carry an `X-Requested-With` header with any value.

| Request | Body | Result |
| --- | --- | --- |
| `POST /api/login` | `email`, `password` | Signs in |
| `POST /api/logout` | | Signs out |
| `GET /api/oidc` | | `oidc`: `name` of the sign-in button (empty for the default label), or `null` when [single sign-on](../README.md#single-sign-on) is off |
| `GET /api/oidc/login` | | Redirects to the OpenID Connect provider. `?redirect=/settings` sets the dashboard page to return to |
| `GET /api/oidc/callback` | | The redirect URL registered at the provider. Signs in and redirects to the dashboard |
| `GET /api/session` | | The signed-in administrator |
| `PUT /api/profile` | `email`, `current_password`, `new_password` (empty keeps the password) | Updates the administrator |
| `GET /api/accounts` | | `accounts`: every account with its stored balance. `?refresh=1` queries OpenAI first |
| `POST /api/accounts` | `name`, `admin_key`, `response` (optional, as for `sync`) | Adds an account, calibrated when `response` is given, and returns it with its new `id` |
| `PUT /api/accounts/{id}` | `name`, `admin_key` (empty keeps the key) | Updates the account |
| `DELETE /api/accounts/{id}` | | Removes the account |
| `POST /api/accounts/{id}/sync` | `response`: the Credit grants response JSON as a string | Calibrates the account; returns `account`, `grants` and `page_used` |
| `GET /api/api-key` | | `api_key`: `hint` (last four characters) and `created_at` of the Admin API Key, or `null` |
| `POST /api/api-key` | | Generates a new key; returns `key`, `hint` and `created_at` |
| `DELETE /api/api-key` | | Revokes the key |

Signing in with a password, `GET /api/session` and `PUT /api/profile` return the administrator:

| Field | Meaning |
| --- | --- |
| `email` | Email of the administrator |
| `version` | Version of grantmeter |
| `single_sign_on` | `true` when single sign-on is on, otherwise absent |
| `emergency` | `true` when the administrator can sign in with a password while single sign-on is on, otherwise absent |
| `directory` | `true` when the email is synced from the [user directory](../README.md#user-directory) of the provider, otherwise absent |
| `switcher` | `script` and `element` of the [app switcher](../README.md#app-switcher), absent when there is none |

While single sign-on is on:

- `POST /api/login` answers 401 to everyone but the emergency administrators, with the same message as for a wrong password.
- `PUT /api/profile` answers 403 to everyone but the emergency administrators, and to a changed `email`.
- A failed sign-in redirects to `/sign-in?error=<code>`. The reason is in the server log.

| Code | Cause |
| --- | --- |
| `denied` | The sign-in was cancelled or declined at the provider |
| `expired` | The callback does not match a sign-in started in this browser in the last 10 minutes |
| `forbidden` | No administrator matches the identity |
| `unavailable` | The discovery document or the signing keys of the provider could not be read |
| `failed` | Any other failure, such as an ID token that fails verification or a user directory that cannot be read |

The `/api/oidc/login` and `/api/oidc/callback` endpoints answer 404 when single sign-on is off.

An account has `id`, `name`, `organization_id`, `key_hint` (last four characters of the Admin Key) and `calibrated`. A calibrated account also has the balance fields listed under [JSON fields](../README.md#json-fields), and `error` when the latest update failed.
