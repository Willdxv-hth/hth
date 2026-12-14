# Santa’s 25 Days of Christmas

**The Great Delivery Adventure**

## Play online

GitHub Pages address: [Santa’s 25 Days of Christmas](https://willdxv-hth.github.io/hth/).

Enable hosting in the repository’s **Settings → Pages**, with **Build and deployment → Source** set to **GitHub Actions**. The site then builds, tests, and deploys automatically when changes land on `main`. The **Deploy GitHub Pages** workflow can also be run manually from the repository’s Actions tab.

## Owner dashboard and support

The private [owner dashboard](https://willdxv-hth.github.io/hth/#dashboard) shows anonymous active sessions, device categories, game regions and progress once connected to your Supabase project. Owner sign-in and a database administrator allowlist protect the statistics; players do not need accounts. Until a backend is configured, the game sends no activity and the dashboard shows its connection instructions.

Follow [live dashboard setup](docs/live-dashboard.md) to create a free-tier backend, apply the database migration, add the owner account, and configure the public GitHub Actions variables. The same guide covers email support and custom domains. Copy [.env.example](.env.example) to `.env.local` for local configuration. Never put a Supabase secret or service-role key in a frontend build.

The optional email support link appears in **Accessibility** after `VITE_SUPPORT_EMAIL` is set to a real mailbox. It opens the player's email app; a custom domain and mailbox must be arranged separately.

The game has touch controls and responsive menus. Chromium mobile emulation has been checked at phone and tablet widths, including 320px portrait and phone landscape; physical iPhone/Safari and Android testing remains separate.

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

Find an order, start the delivery and stay beside the stop while you unload. Refill at the workshop. Finish the region’s orders and required tasks, then build a hub to fulfill new orders automatically. Use the Delivery Network to see which part of the supply chain is limiting throughput.

The **Advent Calendar** uses December dates in Europe/London. **Advent Mode** in the region header opens the demo controls. Use **Early Game** for the manual delivery loop, **Mid Game** or **Late Game** to inspect a working network, and **Finale** to launch the Christmas Express. Demo profiles replace the current demo save. Authentic and demo progress are stored separately.

## Development

Open this directory in Visual Studio Code. With Node.js 22 and npm available, run:

```sh
npm ci
npm run dev
npm test
npm run build
```

Vite prints the local development address in the terminal. Deploy the contents of `dist/` to a static host after building. The game uses React and TypeScript for menus, Phaser for the tile-based world, and a state reducer for the time-based logistics simulation. It requires no server-side service.

Run `npm run build:standalone` to rebuild the self-contained `play.html` from source.

- `src/data/regions.ts` contains the 25 authored map layouts, characters, and quests.
- `src/game/` contains the original pixel renderer, movement, and collision handling.
- `src/simulation/` contains transport tuning, shared production, inventory flow, disruptions, and network progression.
- `src/state/` contains gameplay actions, calendar rules and browser saves.
- `src/tests/gameplay.test.ts` covers calendar dates, delivery, infrastructure, and persistence.
