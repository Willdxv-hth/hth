# Christmas presentation handoff

## Run the game

Use Node 22 from the repository root. In the prepared cloud shell, first run
`cd /workspace/hth` and `export PATH=/workspace/hth-tools/node_modules/.bin:$PATH npm_config_cache=/workspace/hth-tools/cache`.
On a fresh checkout run `npm ci`. Start `npm run dev` and visit the address printed by Vite. Leave VITE_API_BASE_URL unset for a self-contained demonstration. Run `npm run build` for dist and `npm run build:standalone` for play.html.

1. Start in a fresh browser profile or choose Tutorial → Replay Tutorial. From spawn, step left once and press E for Bernard. Press Enter to reveal the line and Enter again to close it. Walk five more steps left and one up. Press E to deliver and again to speed up unloading.
2. Go down one, right six, up two. Press E to refill. Down two, right seven and down three takes you beside the crooked tree. Press E, then Right twice and Enter to tie the star. Press Enter again to finish practice. The last prompt explains hubs, the Workshop and Calendar. Practice stops before hub construction.
3. Open Hackathon Demo (or Play the demo before December). Early Game shows manual deliveries. Compare upgrades after the first order. Choose Elf takeover and build the hub to watch new orders flow through the same route. Mid Game and Late Game show established networks. Choose Finale, then Launch Christmas Express. Profiles replace demo progress. Export that save before switching if needed.
4. If local file navigation is blocked, serve the built site on an approved computer using `npm run preview` after the normal build. Rehearse on the actual presentation device. Keep a copy of the previous working build.

[Practice](screenshots/tutorial.png) · [Dialogue](screenshots/bernard.png) · [Late game](screenshots/adventure.png)

## Audit ledger

| Path or setting | Evidence and decision |
| --- | --- |
| main and history | Fetch of branches and tags matched 3dee3d2. The operations branch points at 61d122a. v1.0.0 resolves to dd3aedc. The diff from that tag spans 57 files. Open PR list was empty at baseline. |
| supabase/, src/analytics/site-config.ts, scripts/test-analytics.sh | Already removed by the release. Tracked searches for Supabase and old variable names found only README and docs/live-dashboard.md. Retain historical and rollback instructions. No tracked TODO or FIXME matches at baseline. |
| package.json, package-lock.json, vite.config.ts, both .env.example files, .gitignore | Retain the Node 22 lockfile workflow and optional API settings. No legacy package match. No env file was copied. Dependencies, Python caches, local SQLite data, dist and play.html are ignored outputs. |
| .github/workflows/pages.yml and scripts/standalone.mjs | Retain existing publishing scope. Pages uploads dist only. Offline build disables the API. No approval to change distribution or deploy. |
| src/main.tsx, App.tsx, Panels.tsx, state/guide.ts, state/saveManager.ts, analytics/useLiveStats.ts | Keep hash-based dashboard entry. Isolate practice from save writers and reporting, remount after reset, guard late writes with the reset generation, restore focus and expose action costs. Existing tabs running pre-change code lack this guard. Storage denial is reported. |
| src/style.css, cabinet.css, accessibility.css, advent-calendar.css, game/world.css | Removed unmatched map-frame, journal-link, top-nav and pause-btn references after tracked search. Applied shared tokens to the cabinet, buttons, HUD, settings and dialogue. Retained high contrast. |
| src/game/World.tsx, game/scene.ts, gameAudio.ts, translations.ts | Added gold markers, original synthesised music and mentor blips, and translated core guidance and reset prompts. Kept authored regional palettes, pixel sprites and SVG artwork. Some secondary messages including finale counts remain English. |
| src/tests/guide.test.ts, scripts/test-mobile.py | Added practice, objective, reset and backup checks. Touch tests now exercise practice before proceeding to the demo. |
| Actions variables, production API, legacy service | GitHub variable name lookup returned 403. No deployed endpoint confirmed. Preserve legacy data, settings, tags and rollback service. |

## Checks and limits

- Baseline after npm ci and installation of backend/requirements-test.txt passed 26 frontend and 27 backend tests. Final npm test passed 29. Python 3.12 via `.venv/bin/python -m unittest discover -s backend/tests -v` passed 27. Includes date gating, logistics, upgrades, disruption repair, finale, save round trips, invalid primary recovery, offline limits, support status and simulated mail retries.
- TypeScript and Vite build and standalone generation passed. The [documented outage test](live-dashboard.md#touch-controls-and-offline-browser-checks) passed all six Chromium cases using system Python and /usr/bin/chromium. Hosted requests to the test API were refused. Standalone made no additional HTTP requests after loading. Direct file navigation was blocked by managed Chromium with ERR_BLOCKED_BY_ADMINISTRATOR.
- A stale Vite process following dependency installation failed to load the module. Restarting Vite resolved it. In reduced-motion Chromium the keyboard and mouse walkthrough above passed, including replay, reload, and reset with two same-origin tabs, both modes, backups and preserved opt-out. The touch checks cover movement, skipping, demo interaction, contrast and reload. Full touch-only completion and physical devices remain untested.
- Repeat dialogue and focus return failed initial checks and passed after fixes. Checked oscillator scheduling after gesture, two conversations, independent mute, pause/resume, fullscreen toggle and narrow French layout. No subjective speaker or device listening test.
- Separate loopback FastAPI instance with disposable SQLite data and a matching Vite origin received two new sessions and two successful heartbeats. Opt-out and reset disconnected both with no event count increase. Unauthenticated dashboard snapshot returned 401. Idle expiration, admin access, support and retry behavior have automated coverage. Real SMTP, production login, tunnel, deployment, college network and home PC acceptance remain outstanding.

## Release and rollback

Before rollout the owner should confirm the exact HTTPS API and browser origins, default-on reporting consent, retention, backups and SMTP. Follow [the operator guide](live-dashboard.md) for authorized cutover, real ticket delivery, recovery checks and the legacy rollback window. Avoid mixing builds in open tabs.

For this frontend change, keep main at 3dee3d2 or revert the feature merge and rebuild the previous artifact. No schema or save format migration is needed. A reset is irreversible without previously exported saves. For the separate infrastructure rollback, retain v1.0.0 and the original service and configuration. No production change was made here.
