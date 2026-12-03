# Data Model: Customer OTP login

Migration adds two tables and one column. Nothing is dropped or rebuilt. Timestamps are ISO 8601 UTC (`Z`), from the
column default or `nowIso()`.

## `customer_otp_challenges` (new)

One live challenge per phone; a new send replaces it.

| Column | Type | Notes |
| --- | --- | --- |
| `phone` | TEXT PK | Normalised E.164 (`+8801XXXXXXXXX`). CHECK `phone GLOB '+8801[3-9]*'` and `length(phone) = 14`. |
| `code_hash` | TEXT NOT NULL | Hex HMAC-SHA256 of `otp:<phone>:<code>` with `BETTER_AUTH_SECRET`. CHECK `length = 64`. The code itself is never stored. |
| `expires_at` | TEXT NOT NULL | `sent_at` + 5 minutes. |
| `attempts` | INTEGER NOT NULL DEFAULT 0 | Wrong or right guesses made against this code. CHECK `BETWEEN 0 AND 5`. |
| `locked_until` | TEXT | Set to now + 15 minutes when `attempts` reaches 5 without a match. While in the future, sends and verifies are refused. |
| `sent_at` | TEXT NOT NULL | Drives the 60 second resend cooldown. |
| `created_at` | TEXT NOT NULL | Default now. |

Rows past `expires_at` (and unlocked) are purged by the scheduled handler.

## `customer_sessions` (new)

| Column | Type | Notes |
| --- | --- | --- |
| `id` | TEXT PK | UUID. |
| `customer_id` | TEXT NOT NULL | FK `customers.id` ON DELETE CASCADE. Index `idx_customer_sessions_customer`. |
| `token_hash` | TEXT NOT NULL UNIQUE | Hex SHA-256 of the cookie token. CHECK `length = 64`. |
| `expires_at` | TEXT NOT NULL | created + 30 days. Index `idx_customer_sessions_expires` for the purge. |
| `created_at` | TEXT NOT NULL | Default now. |

Lives in its own table: the Better Auth `session` table belongs to admin `user` rows and is never read for customers.

## `customers.account_created_at` (new column, nullable TEXT)

Set once, at the first verified login. NULL means a guest customer (orders only). It is a fact that cannot be derived
(sessions expire and are purged), so it is stored; the admin shows "has account" as `account_created_at IS NOT NULL`.
Added with `ALTER TABLE ... ADD COLUMN`, no rebuild.

## Normal form (for `database/README.md`)

| Table | Keys | Dependencies | 3NF |
| --- | --- | --- | --- |
| `customer_otp_challenges` | `phone` | `phone -> code_hash, expires_at, attempts, locked_until, sent_at, created_at` | Yes. `phone` is the natural key (not a copy of `customers.phone`: a challenge exists before the customer does). `expires_at` is `sent_at` + 5 min; both are stored so a policy change does not rewrite live rows (see Deliberate redundancy). |
| `customer_sessions` | `id`, `token_hash` | `id -> customer_id, token_hash, expires_at, created_at` | Yes. |

## Derived, not stored

- A customer's orders in "My orders": `orders.customer_id = session.customer_id` (guest orders share `customers.phone`).
- Whether the customer is blocked: `customers.status`.

## Audit queries (return no rows)

```sql
select * from customer_sessions where customer_id not in (select id from customers);
select * from customer_otp_challenges where attempts > 5;
select * from customers where account_created_at is not null and account_created_at < created_at;
```
