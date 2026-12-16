# Operating the game API

GitHub Pages serves the game. A separate FastAPI process on the operator’s PC owns presence, gameplay events, the owner dashboard and support tickets. A missing API URL disables the optional integration. The standalone build always disables it. Browser saves stay on the device.

## Start on a Windows PC

Use Python 3.12 and Node.js 22. Run the following in PowerShell at the repository root. The examples use `C:\Games\hth` and TCP port 8765. Choose a private local directory for the database. Grant access to the Windows service account and the operators who handle tickets.

```powershell
py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend\requirements.txt
Copy-Item backend\.env.example backend\.env
Copy-Item .env.example .env.local
```

Set `VITE_API_BASE_URL=http://127.0.0.1:8765` in the root `.env.local`. For local testing the backend example already allows `http://localhost:5173` and `http://127.0.0.1:5173`. Run from the same directory for each start so the relative database path stays consistent. Environment variables take precedence over `backend/.env`.

```powershell
.\.venv\Scripts\python.exe -m backend.cli migrate
.\.venv\Scripts\python.exe -m backend.cli set-admin owner
.\.venv\Scripts\python.exe -m uvicorn backend.app:app --host 127.0.0.1 --port 8765 --workers 1 --no-proxy-headers --no-access-log
```

Enter a unique password at the prompt. In another PowerShell window at the repository root, start Vite and check the API.

```powershell
Invoke-RestMethod http://127.0.0.1:8765/health
npm ci
npm run dev -- --port 5173 --strictPort
```

Open `http://127.0.0.1:5173/play/` to play and `http://127.0.0.1:5173/dashboard/` to sign in. On Linux/macOS use `python3.12 -m venv .venv`, `.venv/bin/python` and `cp` for the corresponding commands. The host needs no PostgreSQL server or Docker installation.

## Configuration and access

| Setting | Purpose |
| --- | --- |
| `VITE_API_BASE_URL` | Public HTTPS base URL in the Pages build, or HTTP on loopback during development. Restart Vite or rebuild after changing it. |
| `HTH_DB_PATH` | SQLite file, default `backend/data/game.sqlite3`. Use an absolute path on a local disk for a scheduled service. Keep it outside all published directories, including `public/` and `dist/`. |
| `HTH_ALLOWED_ORIGINS` | Comma-separated browser origins including scheme and optional port. For the existing Pages site use `https://willdxv-hth.github.io`. Omit paths and trailing slashes. |
| `HTH_TRUST_CLOUDFLARE` | Default false. Set true only with a dedicated loopback origin reached through your Cloudflare Tunnel. |
| `HTH_ADMIN_SESSION_SECONDS` | Absolute owner session lifetime, default 14400 seconds. |
| `HTH_TELEMETRY_RETENTION_DAYS` | Default 7. Controls raw session/event and playtime history. |
| `HTH_SUPPORT_RETENTION_DAYS` | Default 30. Counts from ticket creation, including open tickets. |
| `HTH_SMTP_*` | Optional owner mailbox and SMTP transport, configured only in the backend environment. |

Only the API URL belongs in the Pages build. The server stores salted scrypt password hashes and issues random expiring server-side sessions with hashed tokens. The dashboard holds its bearer token in tab memory. Reloading the page requires sign-in. Sign out revokes the token. Running `set-admin owner` again rotates the password and revokes existing sessions. `revoke-admin owner` removes that account and its sessions. There is no public registration.

The browser sends JSON and explicit Authorization headers, with credentials omitted. The API uses an exact CORS allowlist and rejects unapproved Origin headers. Cross-origin requests use preflight. There are no ambient authentication cookies or third-party cookie requirements. CORS applies to a whole origin, including other project paths hosted on the same GitHub Pages origin. Use a dedicated custom site origin if that boundary matters to the operator.

## What the dashboard measures

| Measurement | Definition |
| --- | --- |
| Active sessions and device mix | One tab session per active period. Trusted input in a visible game starts reporting. Heartbeats are spaced 15 seconds apart. Hiding a tab, closing it or reaching 60 seconds idle triggers a best-effort disconnect. The server excludes rows at 75 seconds since the last heartbeat. |
| Daily and hourly sessions | New sessions counted at server receipt time. The dashboard shows seven UTC dates and 24 UTC hours, including the current partial buckets. Returning to a tab can start another session. |
| Estimated playtime | Up to 15 seconds between consecutive reports that both say playing. Missing heartbeats, paused menus and background time do not add long periods of play. |
| Deliveries and map completions | Observed completion of manual stop orders and region objectives, including the finale. Preloaded demo progress and imported saves establish a baseline. Device categories, save totals, progress and events are client-reported estimates. |
| Errors | Coarse client error occurrences during active reporting, with no message, URL or stack trace. Transport outages appear as a connection problem on the dashboard. |
| Service status | Successful API/database read and the time of the last completed retention run. Figures refresh every five seconds while the dashboard is visible. |

In-game region, day, mode, interface language, category of device and progress are the only activity dimensions. The most recent 100 active rows are shown individually. Totals cover all active rows. Multiple tabs may count the same save. A player can disable reporting in **Accessibility → Live activity**. Identifiers and write capabilities are per session. The server stores capability hashes and assigns event times. Retries with the same session and event ID count once.

The application does not persist IP addresses, browser fingerprints, complete saves or raw errors. Rate limiting derives a temporary keyed identifier from the socket peer in memory. Single-worker operation keeps limits global to the service. With trusted Cloudflare mode, the service accepts the single Cloudflare client address only from a loopback peer. A shared NAT can still group players together. Keep access logging off and review Cloudflare, SMTP provider and Windows logging/retention separately.

## API surface

All paths are relative to the configured base URL. Send application/json for JSON bodies. Requests are limited to 8192 bytes. The service rejects unexpected telemetry fields and out-of-range counts. Normal responses include UTC server times where applicable.

| Method and path | Input or access | Result |
| --- | --- | --- |
| GET /health | Public | Service and database readiness |
| POST /v1/sessions | device, day, mode, delivered, rate, completed_regions, hubs, activity, language | 201 with session_id and a one-time return of the write_token |
| POST /v1/sessions/{id}/heartbeat | Session bearer, same activity fields | 204 |
| POST /v1/sessions/{id}/disconnect | Session bearer | 204, repeatable |
| POST /v1/sessions/{id}/events | Session bearer, event_id UUID, kind, day, quantity | 204, deduplicated per session |
| POST /v1/admin/login | username and password | token and expires_at |
| POST /v1/admin/logout | Admin bearer | 204, token revoked |
| GET /v1/admin/snapshot | Admin bearer | Live totals and samples, history and service state |
| POST /v1/support/tickets | request_id UUID, message, optional reply_email | 201 with reference and status |
| POST /v1/support/status | Ticket reference | Reference and status |
| GET /v1/admin/tickets?offset=0 | Admin bearer | Tickets, notification state and pagination |
| PATCH /v1/admin/tickets/{reference} | Admin bearer and status (open or resolved) | Updated ticket |

A missing/expired admin session returns 401, an invalid write capability 403 and an ended gameplay session 410. A conflicting idempotency key returns 409. A 429 response includes a retry interval. A failed poll clears live figures until an authorized snapshot succeeds.

## Tickets and mail

Players can send a message in **Accessibility → Support** and save the returned reference to check status later. A reply email is optional. Someone holding the reference can read open/resolved status. Message text and the reply address are available to authenticated administrators. Support details are separate from gameplay activity.

Configure the following in `backend/.env` to notify the owner. Use the provider’s verified sending identity, destination and app-specific SMTP credential. Use `HTH_SMTP_SECURITY=starttls` and port 587, or `ssl` and port 465 if required by your provider. Configuration names are `HTH_SMTP_HOST`, `HTH_SMTP_PORT`, `HTH_SMTP_SECURITY`, `HTH_SMTP_USERNAME`, `HTH_SMTP_PASSWORD`, `HTH_SMTP_FROM_ADDRESS` and `HTH_SMTP_TO_ADDRESS`. Restart the API when settings change.

The ticket and notification state are committed together. Submitting a ticket succeeds when SQLite commits it, independently of mail delivery. Forms with the email disclosure submit with `?email_copy=true`. The worker sends the reference, plain text message and optional unverified Reply-To address to the configured owner mailbox. Older submissions send only the reference. Database expiry does not delete mailbox copies. Manage retention in the mailbox separately. The dashboard shows queued, retry, sent, failed or disabled. Sent means the SMTP relay accepted the message. Retries follow 1, 5, 30 and 120 minute delays. A crash after SMTP acceptance can result in a repeat notification with the same reference. After fixing SMTP, run the following to requeue disabled or failed messages still within retention.

```powershell
.\.venv\Scripts\python.exe -m backend.support retry-mail
```

Each source can submit four requests per hour, with a 120-per-hour service limit. Status lookups have their own limit. The worker deletes expired tickets, messages and reply addresses at startup and on the retention schedule. Apply the same deletion policy to exported copies, backups and replies in your own mailbox.

## HTTPS, Pages and an approved network test

1. Test locally first. For public service use a domain you control, an existing Cloudflare account and the official `cloudflared` client. The following commands are manual operator actions which create a tunnel and DNS route in that account. Replace example hostnames, paths and UUIDs throughout.
2. In PowerShell, run `cloudflared tunnel login`, then `cloudflared tunnel create hth-api`. Record its UUID and generated credential-file path. Run `cloudflared tunnel route dns hth-api api.your-domain.example`.
3. Save the following as `C:\Games\hth-host\cloudflared.yml`, outside the checkout. Restrict read access to the tunnel account. Use the actual generated credentials path.

   ```yaml
   tunnel: YOUR-TUNNEL-UUID
   credentials-file: 'C:\Users\YOUR-ACCOUNT\.cloudflared\YOUR-TUNNEL-UUID.json'
   ingress:
     - hostname: api.your-domain.example
       service: http://127.0.0.1:8765
     - service: http_status:404
   ```

4. Run `cloudflared tunnel --config C:\Games\hth-host\cloudflared.yml ingress validate`, then `cloudflared tunnel --config C:\Games\hth-host\cloudflared.yml run hth-api`. Keep Uvicorn bound to loopback. The tunnel makes an outbound connection. No router port forwarding or inbound Windows firewall exception is needed. Visit `https://api.your-domain.example/health`. [Cloudflare Tunnel documentation](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/)
5. Add the exact frontend HTTPS origin to `HTH_ALLOWED_ORIGINS` and restart the API. A GitHub Actions **repository variable** named `VITE_API_BASE_URL` sets the Pages build destination. Set it to `https://api.your-domain.example`. For a separate custom game domain, verify ownership and set the custom domain in **Settings → Pages**, apply GitHub’s DNS records, enable HTTPS and add that origin to the API allowlist. Changing the game’s host also changes the browser storage origin. Use **Accessibility → Export save / Import save** to move progress. [GitHub Pages custom domains](https://docs.github.com/en/pages/configuring-a-custom-domain-for-your-github-pages-site)
6. Arrange an approved test with college IT. Supply the exact game and API hostnames, outbound HTTPS port 443, expected request types and data fields. Use an approved device and account. Try a session, owner poll, ticket and reply-address-free status lookup from the permitted network. Check HTTPS and approved filtering with IT if a hostname or preflight is blocked.

## Restart, retention, backups and restore

For unattended Windows startup, create two tasks in **Task Scheduler → Create Task**. Run them under a dedicated account with access to its files, select **Run whether user is logged on or not**, trigger **At startup**, and enable restart after failure. Set the task duration to unlimited and the multiple-instances option to **Do not start a new instance**. Keep the host awake during service hours.

| Task | Program | Arguments | Start in |
| --- | --- | --- | --- |
| HTH API | `C:\Games\hth\.venv\Scripts\python.exe` | `-m uvicorn backend.app:app --host 127.0.0.1 --port 8765 --workers 1 --no-proxy-headers --no-access-log` | `C:\Games\hth` |
| HTH Tunnel | Full path to `cloudflared.exe` | `tunnel --config C:\Games\hth-host\cloudflared.yml run hth-api` | `C:\Games\hth-host` |

Use **End**, then **Run** on the appropriate task after configuration changes. Verify local and tunneled health and an authenticated snapshot after restarting. Automatic pruning runs with the API independent of visitors, at startup and every 15 minutes. A powered-off PC cannot run maintenance. Use the CLI to apply retention on demand.

```powershell
.\.venv\Scripts\python.exe -m backend.cli prune
.\.venv\Scripts\python.exe -m backend.cli export-daily | Set-Content -Encoding utf8 .\daily.csv
$stamp = Get-Date -Format 'yyyyMMdd-HHmmss'
.\.venv\Scripts\python.exe -m backend.cli backup "D:\HTH-backups\game-$stamp.sqlite3"
```

Create a private backup directory first on a filesystem that supports hard links, such as NTFS. Choose a new filename for each backup. Use the SQLite online backup command above to capture committed writes including the WAL. Schedule it at the desired frequency and rotate encrypted backups within the retention policy. A backup includes password hashes and support data. Store SMTP and tunnel credentials separately. The daily CSV contains aggregate statistics.

To restore, stop both tasks, retain the current database and its WAL/SHM files together in a recovery directory, and copy the chosen backup into a **new directory**. Point `HTH_DB_PATH` at that restored file. Use the matching code version. Run `migrate` and `prune`, rotate or revoke restored administrator credentials, and check notification states before reconnecting SMTP. Start the API, verify health and dashboard totals, then restart the tunnel. Restoring an older backup can re-enable old admin sessions or requeue previously sent mail. Verify with SMTP and the public tunnel disabled first.

## Migration, verification and rollback

The pre-cutover Pages source is commit `dd3aedc490cbdde63fcb5a63258b2badcc88e703`. Keep the hosted Supabase project, its administrator, scheduled cleanup, existing repository variables and the currently deployed artifact available through acceptance. Release 1.1 uses the self-hosted API. The v1.0.0 tag preserves the previous client, migration and SQL tests for rollback. [Previous production setup](https://github.com/Willdxv-hth/hth/blob/dd3aedc490cbdde63fcb5a63258b2badcc88e703/docs/live-dashboard.md)

1. If you need an export of the old live totals, run the following in the Supabase SQL editor as the database owner and download the result as CSV. Record the export time. The old schema contains short-lived presence and an Auth allowlist. Create a fresh owner with `set-admin` and let new tabs receive new capabilities. The old service has no historical delivery event or playtime ledger to import. Preserve the CSV as a dated legacy observation. The new charts begin with traffic observed by the new service.

   ```sql
   SELECT now() AS exported_at, device, day, count(*) AS live_sessions,
          sum(delivered) AS presents_in_active_saves, sum(rate) AS combined_rate
   FROM private.live_game_sessions
   WHERE last_seen > now() - interval '75 seconds'
   GROUP BY device, day ORDER BY device, day;
   ```

2. Back up any existing SQLite database, then run `migrate`. Numbered SQLite migrations and their version entries commit together and can be run again. Use a local build from this branch against the candidate API for acceptance. Test with two interacting tabs, stop one, allow the other to idle, confirm graph counts and check a saved game's reload. Confirm unauthenticated requests cannot read the snapshot or tickets. Check an opted-out tab and the standalone download. Disconnect the API and confirm the game still plays and the dashboard reports the outage.
3. Test a support receipt, status change, real SMTP delivery, SMTP outage/retry, reboot, retention and backup restore on the intended host. Validate on the approved college network and on physical devices available to the operator. Verify the replacement with the owner **before** approving merge/deployment. The Pages workflow deploys from `main` after the frontend and backend checks pass. The workflow builds/tests PRs without deploying them.
4. After approved cutover, recheck [the game](https://willdxv-hth.github.io/hth/play/) and [dashboard](https://willdxv-hth.github.io/hth/dashboard/) against the intended host. Existing open tabs on the previous build may continue reporting to Supabase. After acceptance and the rollback window agreed by the owner, obsolete Actions variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`, `VITE_SUPPORT_EMAIL`) can be removed. Retire the old hosted service separately with owner approval.
5. For a frontend rollback, keep the SQLite database and take a fresh backup including new tickets. Prepare a revert of the cutover commit(s) on a branch, restore the old public build variables if removed, verify the old release against its retained Supabase project and have the owner approve redeployment. Restore both the frontend source/lockfile and its Pages workflow. For an API-only rollback, restore the matching code and a pre-migration SQLite backup using the procedure above. Handle tickets received since the backup before switching databases.

## Run the checks

```powershell
npm ci
npm test
npm run build
npm run build:standalone
.\.venv\Scripts\python.exe -m pip install -r backend\requirements-test.txt
.\.venv\Scripts\python.exe -m unittest discover -s backend/tests -v
```

The FastAPI suite uses temporary on-disk SQLite databases and runs the actual migrations. The Pages workflow now runs this suite in place of the old PostgreSQL-only checks. With the virtual environment active, `npm run test:analytics` runs the same API tests. For the legacy SQL checks, use a separate checkout of v1.0.0 and run `bash scripts/test-analytics.sh` there with Docker available. Open the generated `play.html` directly for the standalone game.

### Touch controls and offline browser checks

Run these optional commands from the repository root with the Python virtual environment active. The smoke test serves the built artifacts on a temporary loopback port and deliberately rejects external HTTP requests. Use a test URL when building the artifacts.

```powershell
python -m pip install playwright
python -m playwright install chromium
$env:VITE_API_BASE_URL = 'http://127.0.0.1:47219'
npm run build
npm run build:standalone
python scripts/test-mobile.py --api-url $env:VITE_API_BASE_URL
Remove-Item Env:VITE_API_BASE_URL
```

The test exercises the direction pad and Interact button, opens the 25-door calendar and reloads the saved position and high-contrast setting at 320×640, 667×375 and 820×1180. It verifies that failed API requests allow hosted gameplay to continue and that the standalone HTML makes no additional HTTP requests during offline play. Use `--chromium PATH` to select a system Chromium executable. Direct file opening and physical iOS/Android testing are separate manual checks.
