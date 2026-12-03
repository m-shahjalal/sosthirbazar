# End-to-end scripts

Python scripts (standard library only) that drive a running API and the local D1 file.

## Setup

1. Start an API of your own (the user's dev server may use 4000):

   ```sh
   cd apps/api
   pnpm exec wrangler dev --port 4300 --inspector-port 9330 --var RATE_LIMIT_BYPASS_TOKEN:e2e-bypass-token
   ```

   `.dev.vars` must exist (copy `.dev.vars.example`). It shares the local D1 file under `apps/api/.wrangler/state`.
2. Environment variables (all optional):

   | Variable | Default | Meaning |
   | --- | --- | --- |
   | `API` | `http://localhost:4300` | API base URL |
   | `E2E_PASSWORD` | `E2e-Passw0rd-001` | Password of the e2e owner and staff accounts |
   | `RATE_LIMIT_BYPASS` | `e2e-bypass-token` | Must equal the `RATE_LIMIT_BYPASS_TOKEN` the API was started with |
   | `WRANGLER_LOG` | `wrangler-005.log` next to the scripts | API stdout log, read by the OTP script for codes |

   The local D1 file is found from the script location, so no absolute paths are needed.

## Run

```sh
cd scripts/e2e
python3 e2e_auth.py          # one script
for f in e2e_*.py; do case $f in e2e_cleanup.py) ;; *) python3 $f || break ;; esac; done   # all
python3 e2e_006.py           # storefront redesign sections (nav, ...)
```

## Cleanup

`python3 e2e_cleanup.py` removes every row the scripts create (names and codes start with `E2E` or `e2e`) and prints the counts, the stock sum,
ledger drift, `integrity_check` and `foreign_key_check`. `--users` also removes the e2e accounts.
Baseline of the seeded dev data: 18 products, 18 variants, stock 1120, ledger drift 0, 1 order, seed payment methods.
