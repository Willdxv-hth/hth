# Private live statistics

The game remains a static GitHub Pages site. Supabase receives anonymous activity reports and authenticates the dashboard owner. The published project's public URL and publishable key are configured in `src/analytics/site-config.ts`; GitHub Actions variables can override them for a different project. Only public browser credentials belong in that file. Owner passwords and privileged keys must never be committed. The standalone download disables statistics and remains usable offline.

The dashboard is at `https://willdxv-hth.github.io/hth/#dashboard`. Its URL is public; reading its data requires a signed-in, explicitly allowlisted administrator. Hiding a link or knowing the URL does not grant access.

## What the numbers mean

The dashboard counts recent **sessions/tabs**, not verified unique people or named accounts. Anonymous visitors do not need Supabase Auth accounts. The client sends a heartbeat while visible and recently interacting, stops after 60 seconds without trusted input, and attempts to disconnect when hidden or closed. The server expires a session 75 seconds after its last successful heartbeat, including after a browser crash. Closing a tab or going idle may therefore take time to disappear from the count.

Reported fields are a random session identifier, device category, in-game region/day, authentic/demo mode, delivery totals and rate from the current save, completed regions, hub count, activity, and interface language. Region means a location **inside the game**, not a player's real-world location. The application does not send names, email addresses, IP addresses, precise coordinates, a full user agent, or complete saves as telemetry. Supabase may keep its own platform request logs under its service policies.

Each tab has a separate random write capability; only its SHA-256 hash is stored in the database. Another tab cannot update or delete that session without the capability. Clients cannot read either session tables or the admin allowlist directly. The database permits only narrow public write RPCs and an administrator-only snapshot RPC. An authenticated account does not become an administrator merely by signing up or changing profile metadata.

Counts, device categories, and gameplay figures are self-reported and can be scripted. They are operational estimates, not verified identities or billing measurements. Save totals include demo progress and can count the same save in separate tabs. Aggregates cover every live row; the session list is capped at the 100 most recently seen rows and identifies when it is truncated.

## Create the backend

1. Create a Supabase project in your own account. A Free project can be used initially; its quotas and availability limits still apply. No project, paid plan, or subscription is created by this repository.
2. In Supabase's database extensions settings, enable **pg_cron** so retention continues when nobody visits the game.
3. As the database owner, run [the migration](../supabase/migrations/202612140001_live_stats.sql) in the project's SQL editor. It can be reapplied safely. It creates the private tables, validated RPCs, permissions, and a cleanup job when `pg_cron` is already enabled.
4. In **Authentication → Users**, create the owner account using an email address and password. Use Supabase's secure interface for the password; never commit it to the repository. Record that user's UUID. Then turn off **Allow new users to sign up** in the Auth settings; the owner dashboard has no signup form and does not need public registration. Player anonymous sign-in does **not** need to be enabled for this design.
5. Allow that UUID in the SQL editor:

   ```sql
   insert into private.live_dashboard_admins (user_id)
   values ('REPLACE_WITH_OWNER_AUTH_USER_UUID')
   on conflict (user_id) do nothing;
   ```

   To revoke an owner, delete their row from `private.live_dashboard_admins`. The next snapshot request is denied even if their Auth session is still signed in. Do not expose this table or grant public clients permission to edit it.

6. Find the project's HTTPS URL and its **publishable key** or legacy **anon key**. These are public frontend configuration; a service-role key or other privileged key must never be used in this website.

## Configure GitHub Pages

The published site already has its public project configuration in `src/analytics/site-config.ts`. To use another project through build-time overrides, open **Settings → Secrets and variables → Actions → Variables** and add both Supabase variables:

| Variable | Value |
| --- | --- |
| `VITE_SUPABASE_URL` | The actual Supabase project URL, such as `https://PROJECT_REF.supabase.co` |
| `VITE_SUPABASE_ANON_KEY` | The project's publishable key or legacy anon key |
| `VITE_SUPPORT_EMAIL` | A real inbox you control; leave empty until an address exists |

The frontend includes these values in its public build. The backend URL and public key do not grant dashboard access; the SQL permissions and admin Auth session enforce that. No privileged Supabase key is needed by the Pages workflow.

After changing variables, run **Actions → Deploy GitHub Pages → Run workflow** on `main`, or push a code change. Variables are embedded during the build, so changing them does not update an already published site by itself.

For local development, place the same non-privileged values in a Git-ignored `.env.local`, then restart Vite. Do not put passwords or a service-role key there. Open the site's `#dashboard` route and sign in with the owner account created above. Email/password sign-in does not require an email-delivery integration or a player registration flow.

## Retention

Heartbeats opportunistically remove up to 100 rows older than 23 hours. This bounds the work done by a public request, but it cannot remove data while the site is idle. The scheduled job is required to enforce the intended retention window without incoming traffic.

If `pg_cron` was enabled **after** the migration, run this as the database owner:

```sql
select cron.schedule(
  'santa-prune-live-sessions',
  '*/15 * * * *',
  'select private.prune_live_game_sessions(10000);'
);
```

This named schedule is safe to refresh. With a healthy scheduler and fewer than 10,000 expired rows per run, rows are normally retained for less than 23 hours 15 minutes. Monitor the cleanup job if usage grows, or increase its frequency so batches keep up. Live statistics always exclude rows older than 75 seconds regardless of cleanup state.

Inspect the scheduled job and recent results in Supabase Cron. A failed or disabled scheduler means retention is not being enforced while the site is idle. The cleanup function is not callable by public clients or signed-in dashboard users.

## Verify a configured project

1. Open the public game in two tabs or browsers and interact with the game. Use **Advent Mode → Early Game** if calendar dates would otherwise lock play.
2. Sign into `#dashboard` using the allowlisted owner. Check that both sessions appear, in-game region and device counts update, and the refresh status is current.
3. An unauthenticated dashboard and a signed-in account outside the allowlist must be denied data access. Public clients must not be able to select the private tables directly.
4. Close a game tab and verify its row disappears, allowing for the 75-second expiry fallback. Stop interacting with the other tab and verify it eventually expires too. A backend error must display a connection problem rather than falsely reporting zero players.
5. Confirm the retention job runs successfully even when no sessions are reporting.

Do not call this a live, connected dashboard until these checks pass against the actual project. No hosted Supabase project or owner account is included in the source repository.

## Automated SQL integration checks

Run:

```sh
bash scripts/test-analytics.sh
```

The script uses the selected Docker daemon (`DOCKER_HOST` is supported), pulls `postgres:17-alpine` when absent, creates a disposable database with `--network none`, and executes the actual migration twice before running the integration checks. It publishes no ports, uses no persistent volume, and removes only its own test container. The trust authentication setting is confined to this isolated test container and is not a production Supabase setting.

In the managed Cloud environment, select its verified local Docker endpoint:

```sh
env -u DOCKER_CONTEXT -u DOCKER_TLS -u DOCKER_TLS_VERIFY -u DOCKER_CERT_PATH \
  DOCKER_HOST=unix:///var/run/docker.sock bash scripts/test-analytics.sh
```

The tests exercise real PostgreSQL permissions and RLS, capability forgery, direct-access denial, admin allowlisting and revocation, server timestamps, payload bounds, stale-session filtering, bounded cleanup, complete aggregates beyond the sample limit, and repeatable disconnects. The test-only `auth.uid()` shim reads the same session claim used by the production function. These checks do not validate a hosted Supabase Auth gateway, project provisioning, or production network access; the configured-project checks above remain necessary.

## Support email and a custom domain

The support link opens the player's email app with a message to `VITE_SUPPORT_EMAIL`. A mail link is free; it does not provision an inbox, send mail in the background, or purchase a domain. Set the variable only after the inbox is real. Owning a domain alone does not create email hosting.

A custom domain can be attached to this existing GitHub Pages site after its registration and DNS setup. Configure the chosen domain in the repository's Pages settings and follow GitHub's displayed DNS and HTTPS instructions. Domain registration and email hosting are separate services with their own prices and renewal terms.

### Starting budget

| Item | Starting cost |
| --- | --- |
| Existing public GitHub Pages website | US$0 |
| Supabase Free backend | US$0 within the free quotas |
| Support email link in the game | US$0 |
| Ordinary `.com` domain | Roughly US$10–25 per year; an estimate, not a registrar quote |
| Receiving forwarded domain email | Can be free with a suitable provider |
| A mailbox that sends replies as `support@your-domain` | Provider-dependent; separate from registration |

[Supabase's current Free plan](https://supabase.com/pricing) includes a 500 MB database and 5 GB egress; free projects can pause after one week of inactivity. Its Pro plan starts at US$25 per month. A free backend is suitable for starting out, but it does not promise continuous availability or unlimited usage.

[Cloudflare Email Routing](https://developers.cloudflare.com/email-routing/) is one forwarding option. Forwarding receives messages at your domain and delivers them to an existing inbox; it does not by itself provide outbound mail from that address. Confirm the selected provider's terms before configuring it.

Possible `.com` names are `santas25days.com` and `santadeliverygame.com`. Their registry RDAP endpoints returned no registration record when checked on 14 December 2026; that is not a registrar availability guarantee or price quote. No domain, mailbox or paid subscription has been purchased. Before buying, choose the exact domain and review its registration price, renewal price, taxes, privacy options and automatic renewal terms.
