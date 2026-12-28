<p align="center"><img src=".github/assets/hero.png" alt="FollowTrain v2: AirDrop for socials — one QR code, everyone follows everyone, no login required" width="100%"></p>

<div align="center">

# FollowTrain v2

**AirDrop for socials — one QR code, everyone follows everyone, no login required.**

![React](https://img.shields.io/badge/-React-61DAFB?logo=react&logoColor=black)
![Supabase](https://img.shields.io/badge/-Supabase-3ECF8E?logo=supabase&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/-Tailwind-06B6D4?logo=tailwindcss&logoColor=white)
![Cloudflare Workers](https://img.shields.io/badge/-Cloudflare_Workers-F38020?logo=cloudflare&logoColor=white)
![License](https://img.shields.io/badge/license-AGPLv3%20%2B%20Commercial-00D4C8.svg)

</div>

---

## What it does

FollowTrain v2 solves the awkward "what's your IG?" shuffle at events. One person creates a "train" and shares the link or QR code. Everyone joins, sees each other's profiles across 13 platforms, and opens any of them with a tap. No app download, no account. Trains delete themselves after 72 hours.

**Live:** https://followtrain.thebooleanjulian.dev · **[Try the demo train](https://followtrain.thebooleanjulian.dev/?train=DEMO)** (sample people, runs entirely in your browser)

## Features

- Create a train and share it by link, QR code or 6-character code
- Join with a display name and any mix of Instagram, TikTok, X, LinkedIn, YouTube, Twitch, Facebook, WhatsApp, Telegram, Discord, GitHub, WeChat and LINE
- Paste a username or a whole profile link; either works
- New people appear on everyone's screen within about 5 seconds
- Edit or remove your own entry
- Host controls: lock, rename, kick, remove all guests, end the train, and a host link for a second device
- Export everyone's handles to the clipboard or a text file, by platform
- Activity feed, colour themes, dark mode, English and Chinese
- Installable, mobile-first, and opens offline

## Tech Stack

| Layer | Choice |
|---|---|
| Frontend | React 18 (create-react-app) + Tailwind CSS |
| Data | Supabase Postgres, reached only through checked database functions |
| Routing | react-router-dom v7 |
| Icons, QR | lucide-react, react-qr-code |
| Hosting | Cloudflare Workers (static assets) |

## Screenshots

| Home | Create a train |
|---|---|
| ![Home page](docs/screenshots/01-home.png) | ![Create form](docs/screenshots/02-create.png) |

**The train**

![Train page with four participants](docs/screenshots/03-train.png)

| Share by QR code | Host controls |
|---|---|
| ![QR code dialog](docs/screenshots/04-qr.png) | ![Host controls](docs/screenshots/05-host-controls.png) |

| Export | Phone, dark mode | Phone, Chinese |
|---|---|---|
| ![Export panel](docs/screenshots/06-export.png) | ![Dark mode on a phone](docs/screenshots/07-mobile-dark.png) | ![Chinese on a phone](docs/screenshots/08-mobile-zh.png) |

All people shown are made up.

## Quick Start

```bash
git clone https://github.com/TheBooleanJulian/followtrain-v2
cd followtrain-v2
npm install
cp .env.example .env
# Add your Supabase URL and anon key to .env
npm start
```

The app runs on [http://localhost:3000](http://localhost:3000).

## Configuration

| Variable | Required | Description |
|---|---|---|
| `REACT_APP_SUPABASE_URL` | Yes | Your Supabase project URL |
| `REACT_APP_SUPABASE_ANON_KEY` | Yes | Your Supabase anon/public key |

## Project Structure

```
followtrain-v2/
|-- src/
|   |-- App.js            # Home, create, routing, dark mode and language switches
|   |-- TrainPage.js      # The train: cards, host controls, export, activity, theme
|   |-- ui.js             # Shared pieces, including the one profile form
|   |-- api.js            # All data access, plus the in-browser demo train
|   |-- platforms.js      # One entry per platform: validation and links
|   |-- theme.js          # Colour presets
|   |-- i18n.js           # English and Chinese strings
|   `-- LegalPage.js
|-- migrations/
|   |-- shared_project.sql  # 1. Tables and the hourly cleanup job
|   |-- secure_api.sql      # 2. Closes the tables, adds the checked functions
|   `-- tests/              # Access checks
|-- public/                 # Icon, service worker, terms and privacy text
`-- wrangler.jsonc
```

## Database Setup

FollowTrain's data lives in the `followtrain_v2` schema of the shared
`thebooleanjulian` Supabase project (one project, one schema per app).

1. Run `migrations/shared_project.sql`, then `migrations/secure_api.sql`. Both are safe to
   re-run, but always finish with `secure_api.sql`: the first file alone reopens the tables.
   In the shared project they are applied from the `thebooleanjulian-db` repository.
2. Add `followtrain_v2` to Project Settings → Data API → **Exposed schemas**.
3. Set `REACT_APP_SUPABASE_URL` / `REACT_APP_SUPABASE_ANON_KEY` (locally in `.env`,
   and as Workers Builds variables) to the shared project's values.

See [SECURITY.md](SECURITY.md) for who can do what.

## Testing

```bash
CI=true npm test                              # handle parsing, export, translations
PG_BIN=/path/to/pgsql/bin sh migrations/tests/run.sh   # access checks in a throwaway Postgres
```

## Deployment

Cloudflare Workers, static assets only (`wrangler.jsonc`), at
https://followtrain.thebooleanjulian.dev. Workers Builds is connected and deploys every
push to `main`. It reads `REACT_APP_SUPABASE_URL` and `REACT_APP_SUPABASE_ANON_KEY` from
its build variables; without them the demo works but real trains do not.

To deploy by hand, set both variables in the shell and run `npx wrangler deploy` (it runs
the build itself). Apply any new migration first.

## Status / Roadmap

- [x] Create, join, edit, leave
- [x] Host controls and activity feed
- [x] QR code and link sharing
- [x] 13 platforms
- [x] Dark mode, themes, English and Chinese
- [x] Automatic deletion after 72 hours
- [ ] Additional languages

## Changelog

See [CHANGELOG.md](CHANGELOG.md).

## License

This project is dual licensed.

- **Community Edition** — [GNU Affero General Public License v3 (AGPLv3)](LICENSE). Free to use, modify, and self-host. If you distribute a modified version or run it as a network service, you must make the corresponding source available.
- **Commercial License** — for organisations that want to embed, modify, or distribute this software without AGPLv3's obligations. See [COMMERCIAL-LICENSE.md](COMMERCIAL-LICENSE.md).
<!-- tbj:license:end -->

---

<div align="center">
<sub>Built by <a href="https://github.com/TheBooleanJulian">@TheBooleanJulian</a></sub>
</div>
