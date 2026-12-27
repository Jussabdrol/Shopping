# Slim Boodschappen — Smart Grocery App

A Dutch-language mobile web app for planning weekly menus and
generating a grocery checklist sorted by store section. Built with
Next.js 14 (App Router), Postgres, and deployed end-to-end on
Railway.

- **Deploy**: see [`DEPLOYMENT.md`](./DEPLOYMENT.md)
- **Design tokens**: see below
- **Hi-fi HTML prototype**: [`Grocery App.html`](./Grocery%20App.html) (reference only)

## Run locally

```bash
cp .env.example .env.local
# Fill in DATABASE_URL, APP_PASSWORD, SESSION_SECRET
npm install
npm run dev                  # → http://localhost:3000
```

Leave those env vars unset and the app falls back to a localStorage-
only demo mode (no login, no database). When you wire them up, the
app applies `db/schema.sql` on first query and any existing local
data is uploaded once and then cleared.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Start the dev server |
| `npm run build` | Production build |
| `npm start` | Run the production server (reads `PORT`) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm test` | Run the tests (Vitest, in-memory Postgres) |

## Tech stack

| Layer | Choice |
|---|---|
| Framework | Next.js 14 App Router (TypeScript) |
| Styling | Tailwind + hand-written CSS that ports the design tokens |
| Auth | Shared `APP_PASSWORD` + signed session cookie (`jose` HS256) |
| DB | Railway Postgres via `pg` |
| Hosting | Railway (Nixpacks) |

## Features

- **Weekmenu tab**: collapsible day sections (Maandag → Zondag + Algemeen), add ingredients with a category badge, autocomplete from history
- **Boodschappenlijst tab**: items grouped by store section (Groenten, Vlees, Vers/Zuivel, Droge voeding, Schoonmaak & overig), progress bar, deduplication, per-item check + bulk clear
- **Multi-week**: `‹` / `›` to navigate, `+` to create a new week
- **Modules**: a bottom bar switches between *Boodschappen* (`/`) and *Baby* (`/baby`)
- **Baby module**: an editable check-off list per category (add, edit, move, delete points; manage categories; optional date and note per point). It has its own tables (`baby_settings`, `baby_categories`, `baby_items`) and needs the database. A starting list can be imported once through the `BABY_SEED_JSON` variable, so personal content stays out of this repository
- **MCP endpoint**: `/mcp` is a read-only remote MCP server (Streamable HTTP, stateless) for a Claude custom connector, with the tools `open_gerechten`, `open_boodschappen` and `baby_voortgang`. It skips the password login and instead requires `Authorization: Bearer <MCP_API_KEY>` or `x-api-key: <MCP_API_KEY>`; see [`DEPLOYMENT.md`](./DEPLOYMENT.md#mcp-endpoint-for-claude)
- **Offline-friendly**: works without any backend config via localStorage, with one-shot migration into Postgres on first login

---

## Design tokens

The selected interface palette combines a warm-white canvas (`#FBF9F7`),
white cards, lavender-gray navigation (`#70657F`), dusty-rose actions
(`#916A72`), pale lavender week panels (`#EFECF3`), and sand details
(`#EEE3D3`). Body text is `#423D48`; secondary text is `#716871`.
The brand icon uses lavender-gray with a sand checkmark. Category badges
retain their distinct food-group colors. Current tokens, responsive styles,
focus states, and safe-area spacing live in `app/globals.css`.
The tables below preserve the original design document for reference.

## Home-screen icon

On iPhone/iPad, open the app in Safari, tap Share, then **Add to Home
Screen** (Dutch: **Zet op beginscherm**). On Android, use the browser's
**Add to Home screen** or **Install app** option. Installation help is
also available on the login and app screens, and hidden in standalone mode.

The manifest, Apple touch icon (180px), and regular/maskable icons
(192px/512px) are served from `public/`. `public/icons/icon.svg` is the
editable source. The opaque square icons leave masking to the operating
system. The manifest stays publicly accessible when authentication is on.
This adds home-screen presentation, not an offline cache or service worker;
the connected app still needs an internet connection.

## Original design reference

### Colors

| Token | Hex | Usage |
|---|---|---|
| `bg-cream` | `#FAF7F0` | App background |
| `bg-card` | `#FFFFFF` | Cards, day sections, grocery items |
| `bg-muted` | `#EBE7DC` | Tab bar bg, badges, dividers |
| `bg-input` | `#FDFBF7` | Inputs, selects |
| `green-primary` | `#2D5A1B` | Active tab, add button, checkmarks, progress bar |
| `green-dark` | `#1C2B0A` | Headings |
| `green-active` | `#1E3E12` | Button press state |
| `green-muted` | `#7A8C6E` | Subtitle text |
| `green-faint` | `#9AAA8A` | Counts, chevrons, source labels |
| `orange-accent` | `#C4622D` | Algemeen dot, delete hover |
| `border` | `#E0DDD4` | Input borders |
| `border-light` | `#EBE7DC` | Card borders |
| `border-faint` | `#F0EDE4` | Day body top border |
| `divider` | `#F5F2EA` | Ingredient row dividers |
| `text-primary` | `#2A3620` | Ingredient names |
| `text-heading` | `#1C2B0A` | App title, day names |

### Category badge colors

| Category | Background | Text |
|---|---|---|
| Groenten | `#E8F5E0` | `#2D6B0E` |
| Vlees | `#FDEEE8` | `#A83A1A` |
| Vers/Zuivel | `#EAF3FD` | `#1A5C9A` |
| Droge voeding | `#FDF6E8` | `#8A6A10` |
| Schoonmaak & overig | `#EDE8FD` | `#4A2A9A` |

### Typography

| Usage | Family | Size | Weight |
|---|---|---|---|
| App title | Lora (serif) | 26px | 600 |
| Section titles (store) | Lora | 15px | 600 |
| Day name, tab labels | DM Sans | 14 / 13px | 600 / 500 |
| Ingredient names | DM Sans | 13px | 400 |
| Grocery item names | DM Sans | 14px | 400 |
| Badges, counts | DM Sans | 10–11px | 500 |

Google Fonts:
```
https://fonts.googleapis.com/css2?family=Lora:wght@400;500;600&family=DM+Sans:wght@300;400;500;600
```

### Spacing & radii

- Cards / day sections: `16px`
- Grocery items: `12px`
- Inputs / selects / add button: `10px`
- Week selector: `14px`
- Tab bar: `12px`, inner buttons `10px`
- Badges: `20px` (pill)
- Horizontal content padding: `24px`
- Card gap: `10px`

---

## State shape

```ts
type Ingredient = {
  id: string;
  name: string;
  category: 'vegetables' | 'meats' | 'dairy' | 'dry' | 'cleaning';
};

type WeekData = {
  [dayKey: string]: Ingredient[];   // 'Maandag' | … | 'Zondag' | 'general'
};

type Weeks   = { [weekNum: number]: WeekData };
type Checked = { [ingredientId: string]: boolean };
type HistoryItem = { name: string; category: string };
```

Local-only keys (used when the database is not configured or before
first login): `grocery-weeks`, `grocery-current-week`,
`grocery-checked`, `grocery-history`, and `grocery-migrated-to-remote`.
