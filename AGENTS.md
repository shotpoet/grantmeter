# grantmeter

A command-line tool, HTTP service and Go package that tracks the OpenAI API credits granted with a ChatGPT Pro or Business subscription, for any number of OpenAI accounts. Usage, data sources and the computation rules are in [README.md](README.md); the NewAPI integration is in [docs/newapi.md](docs/newapi.md).

## Layout

- The repository root is the Go module `github.com/shotpoet/grantmeter`. Package `grantmeter` holds the cycle extrapolation, the Admin API client and the balance computation, and can be imported by other projects.
- `internal/cli`: subcommands, the accounts file, terminal output and the HTTP service.
- `cmd/grantmeter`: entry point.
- `deployments/compose.yaml`: Compose example for the HTTP service.

## Constraints

- OpenAI's public API has no endpoint for grants or balance. Issue and expiry times exist only in `GET /v1/dashboard/billing/credit_grants`, which accepts a browser session and answers an Admin Key with 403, so a person copies that response from the browser once per calibration.
- The Costs endpoint reports per UTC day. Both `start_time` and `end_time` are floored to the day, so `end_time` must be the next midnight to include today.
- The reference for the cycle spend is `used_amount` in the credit grants response. After changing the computation, compare with the `Page used` line that `sync` prints.
- The accounts file holds Admin Keys and never enters the repository. Output and logs never print a key.
- This repository is public, and so are its workflow logs. Nothing in the repository or in a workflow's output may reveal a server address, host name, directory, account name or any other private detail of a deployment; such values live in repository variables and environment secrets.

## Conventions

- Standard library only, no third-party dependencies.
- No unit tests. Verify changes with `sync` and `status` against a real account.
- Code comments are in Chinese. Command output and error messages are in English.
- Documentation is bilingual in separate files that link to each other: English in `README.md` and `docs/<name>.md` is the default, Chinese in `README.zh-CN.md` and `docs/<name>.zh-CN.md`. Update both when commands, fields or rules change.
- Commit messages are in English and follow Conventional Commits, without AI attribution.
- `make build` writes `bin/grantmeter`; `make lint` must report no issues.
- The deploy job of the workflow runs only where the repository variable `DEPLOY_ENABLED` is `true`, on a self-hosted runner labelled `grantmeter`, and reads the Compose project directory from the `DEPLOY_DIR` secret of the `production` environment.
