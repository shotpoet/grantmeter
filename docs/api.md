# HTTP API

English | [简体中文](api.zh-CN.md)

`grantmeter serve` starts two listeners:

| Listener | Default address | Variable | Access |
| --- | --- | --- | --- |
| Balance API | `:2920` | `GRANTMETER_LISTEN` | No sign-in. For services on an internal network |
| Admin API and dashboard | `:2921` | `GRANTMETER_ADMIN_LISTEN` | Sign-in required |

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

Results are cached for one minute per account. Changes to accounts take effect without a restart.

Errors have the shape `{ "error": { "message": "..." } }`:

| Status | Cause |
| --- | --- |
| 400 | Neither header was sent |
| 404 | No account matches the header |
| 500 | The accounts file is unreadable |
| 502 | The balance could not be computed: a request to OpenAI failed or the account is not calibrated |

### Health check

`GET /healthz` answers `ok`. `grantmeter health` calls it from inside the container.

## Admin API

The dashboard uses these endpoints. Paths are relative to `GRANTMETER_ADMIN_BASE`. Request and response bodies are JSON, and errors have the same shape as above.

Signing in sets a session cookie, which every endpoint except sign-in and sign-out requires. Every `POST` and `PUT` request with a body, and every `DELETE` request, must carry an `X-Requested-With` header with any value.

| Request | Body | Result |
| --- | --- | --- |
| `POST /api/login` | `email`, `password` | Signs in |
| `POST /api/logout` | | Signs out |
| `GET /api/session` | | The signed-in administrator |
| `PUT /api/profile` | `email`, `current_password`, `new_password` (empty keeps the password) | Updates the administrator |
| `GET /api/accounts` | | `accounts`: every account with its balance. `?refresh=1` skips the cache |
| `POST /api/accounts` | `name`, `monthly_amount`, `admin_key`, `response` (optional, as for `sync`) | Adds an account, calibrated when `response` is given, and returns it with its new `id` |
| `PUT /api/accounts/{id}` | `name`, `monthly_amount`, `admin_key` (empty keeps the key) | Updates the account |
| `DELETE /api/accounts/{id}` | | Removes the account |
| `POST /api/accounts/{id}/sync` | `response`: the Credit grants response JSON as a string | Calibrates the account; returns `account`, `grants` and `page_used` |

An account has `id`, `name`, `organization_id`, `monthly_amount`, `key_hint` (last four characters of the Admin Key) and `calibrated`. A calibrated account also has the balance fields listed under [JSON fields](../README.md#json-fields), or `error` when the balance could not be computed.
