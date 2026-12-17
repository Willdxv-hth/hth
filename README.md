# Santadventure

[Home](https://santadventure.org/) · [Play Santa’s 25 Days of Christmas](https://santadventure.org/play/) · [Player support](https://santadventure.org/support/) · [Owner dashboard](https://santadventure.org/dashboard/)

The homepage and player support live in `src/site`. Configure the server-side mailbox using the [setup guide](docs/live-dashboard.md). Keep credentials in the private backend environment.

Enable hosting in the repository’s **Settings → Pages**, with **Build and deployment → Source** set to **GitHub Actions**. The site then builds, tests, and deploys automatically when changes land on `main`. The **Deploy GitHub Pages** workflow can also be run manually from the repository’s Actions tab.

## Hack the Halls

Santa starts with a sack and three houses. Each regional hub adds another route that can deliver without him. By Christmas Day the challenge is keeping an entire network supplied.

[Two-minute demo and judging guide](docs/judging.md) · [Git contributors](https://github.com/Willdxv-hth/hth/graphs/contributors) · [Commit history](https://github.com/Willdxv-hth/hth/commits/main/)

## Try the delivery loop

In **Hackathon Demo → Early Game**, deliver 10 presents to Snowdrop Cottage. Select **Compare upgrades**. With 15 presents still to deliver, extra sleigh compartments let you finish in one full load. The elf crew instead cuts the time spent unloading. Reserve 25 candy canes for a hub after all three orders.

For a shorter demonstration, pick **Elf takeover**. At Snowdrop Cottage, build the hub and watch the elves work through new regional orders. Travel to another day and check **Delivery network** to see the original route keep running. Each demo profile replaces your demo progress. Export your save first if you want to keep it.

## Owner dashboard and support

Players can use the full game without an account or backend. On a site configured with `VITE_API_BASE_URL`, the private dashboard shows live sessions, estimated playtime, delivery and map events, service status and support tickets. Activity reporting stays off until the player chooses **Allow analytics**. Choose **Essential only** to keep playing without reporting. Change the choice under **Cookie settings** in the site footer or **Accessibility → Live activity** in the game. This preference and game saves use browser local storage. Support requests work independently. The downloadable game runs offline and never sends telemetry.

The optional service runs on Python 3.12, FastAPI and SQLite. The operator guide includes Windows startup, administrator creation, SMTP, backups, Cloudflare Tunnel, custom domains and a staged migration from the deployed Supabase version. Release v1.0.0 preserves the legacy SQL and rollback checks. [Setup and cutover guide](docs/live-dashboard.md)

## Play locally

With Node.js 22 and npm installed, run:

```sh
npm ci
npm run build:standalone
```

Open the generated `play.html` in a current desktop or mobile browser. It also works on a static web host. Progress belongs to the browser and the address used to open the game. Use **Accessibility → Export save** to move it.

Use the corner controls to enter full screen or open **Accessibility**. Language, reduced motion, high contrast and audio settings apply immediately. In the Advent Calendar, opening an available door reveals its region before you travel.

## Controls

| Action | Desktop | Touch |
| --- | --- | --- |
| Move Santa | WASD or arrow keys | Direction pad |
| Interact nearby | E, Space, or click the object | Interact button or tap the object |
| Pause | Escape or Pause | Pause |
| Full screen | F or the full-screen control | Full-screen control |

Find an order, start the delivery and stay beside the stop while you unload. Press E, Space or tap **Help unload** to speed up the handoff. Refill at the workshop. Finish the region’s orders and required tasks, then build a hub to fulfill new orders automatically. Use the Delivery Network to see which part of the supply chain is limiting throughput.

The **Advent Calendar** uses December dates in Europe/London. **Hackathon Demo** in the bottom navigation opens the demo controls. Use **Early Game** for the manual delivery loop, **Mid Game** or **Late Game** to inspect a working network, and **Finale** to launch the Christmas Express. Demo profiles replace the current demo save. Authentic and demo progress are stored separately.

## Development

Open this directory in Visual Studio Code. With Node.js 22 and npm available, run:

```sh
npm ci
npm run dev
```

Use a second terminal in the same directory to check the project while the server runs.

```sh
npm test
npm run build
```

Vite prints the local development address in the terminal. Deploy the contents of `dist/` to a static host after building. The game uses React and TypeScript for menus, Phaser for the tile-based world, and a state reducer for the time-based logistics simulation. Gameplay and local saves work independently of the optional API.

Run `npm run build:standalone` to rebuild the self-contained `play.html` from source.

- `src/data/regions.ts` contains the 25 authored map layouts, characters, and quests.
- `src/game/` contains the original pixel renderer, movement, and collision handling.
- `src/simulation/` contains transport tuning, shared production, inventory flow, disruptions, and network progression.
- `src/state/` contains gameplay actions, calendar rules and browser saves.
- `src/tests/gameplay.test.ts` covers calendar dates, delivery, infrastructure, and persistence.

## First run and presentation

A new browser starts in North Pole practice, even outside December. The arrow points directly towards the goal. Walk around obstacles. Press E beside Bernard. Enter reveals the whole line or closes it once visible. In practice, press E at the doorstep to start unloading and at the workshop to refill. At the crooked tree, press E, move the star with the arrow keys and press Enter to tie it. Press Enter again to finish practice. Touch players can use the on-screen buttons. Use **Skip Tutorial** to go straight to the game. **Tutorial → Replay Tutorial** returns to practice without changing your adventure. Practice has no live reporting. Finish or skip to return to your save.

Select **Next Objective** to review deliveries, tasks and optional finds. Tasks become mandatory on days 3–24. On Day 25 the objective opens Christmas Dispatch directly. Complete the first 24 regions and build at least six hubs to launch the Christmas Express. **Reset Game → Erase all gameplay** removes both adventures, their backups and onboarding for this browser origin. Export saves first. Preferences, exported files and server records stay intact. Close tabs running older versions before resetting.

For an offline presentation, take the generated `play.html` and `THIRD-PARTY-NOTICES.txt` with you. Pages publishes `dist/` only. See the [demo walkthrough, verification and rollback notes](docs/demo-handoff.md).

## Verify the project

Run `git log --oneline --graph -20` in a Git clone to inspect the history. A downloaded ZIP omits the commit history. Follow an action from `src/App.tsx` to `src/state/gameState.ts` and then `src/simulation/network.ts`. Comments there explain how the manual and timed deliveries share reward logic and how the warehouse protects manual deliveries. See `src/game/navigation.ts` for diagonal collision checks and `src/state/saveManager.ts` for protection against stale saves from another tab.

Use the [unprompted playtest](docs/usability-playtest.md) to check how new players handle the first reward. Automated checks can verify the calculation, but only players can tell us whether the choice makes sense.

For the keyboard and calendar browser check, install Python Playwright and Chromium on Linux, start the development server and run `python3 scripts/test-keyboard.py http://127.0.0.1:5173/play/` with the port shown by Vite. The test uses a temporary browser profile. See the [mobile test instructions](docs/live-dashboard.md#touch-controls-and-offline-browser-checks) for hosted and offline checks.
