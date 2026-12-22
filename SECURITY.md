# Security model

FollowTrain has no accounts. Access rests on two things:

- **The train code** (in the link and QR code) lets anyone read that train. Treat a train as public to whoever has the link.
- **A random token**, handed out once by `create_train` or `join_train` and kept in that browser's local storage, proves "this is my entry" or "I am the host". The database stores only its SHA-256 hash.

## How it is enforced

The browser uses Supabase's public (anon) key, so everything below is enforced in the database (`migrations/secure_api.sql`), not in the UI.

- The anon role has **no access to any table**. Row-level security is also on with no policies, as a second lock.
- It can only execute these functions:

| Function | Needs |
|---|---|
| `get_train` | the train code; never returns tokens or hashes |
| `create_train`, `join_train` | nothing; refused when locked, full (200 people) or expired |
| `update_participant` | the token of that entry |
| `remove_participant` | the token of that entry, or the host's token |
| `set_train_locked`, `rename_train`, `clear_train`, `end_train` | the host's token |

- Input is validated again on the server. Handles are stored as bare handles, never URLs, so a malicious link cannot be planted; avatars may only come from `unavatar.io`.
- Trains expire after 72 hours. An hourly `pg_cron` job deletes them and everything in them.
- The service worker never caches train data.

## Known limits

- New trains are capped at 300 an hour in total.
- A lost token cannot be recovered. Hosts can copy their host link to a second device while they still have access.
- Anyone holding a host link has full control of that train.

## Checking it

`migrations/tests/run.sh` starts a throwaway Postgres and runs `secure_api.test.sql` as the anon role: direct table reads, calls with another person's token, public row ids used as tokens, and hostile input must all fail.

## Reporting a problem

Open an issue without the exploit details at https://github.com/TheBooleanJulian/followtrain-v2/issues and ask for a private contact.
