# Card Catalog

A private, phone- and iPad-first app for cataloging sports cards by binder, page and pocket.
Name, logo and colors are placeholders; change the whole look in `src/app/theme.css`.

## What works today
- Binders with pages and pockets (4, 9, 12 or 18 per page), shown as a digital binder page.
- Add a card into a pocket: front/back photo from the camera, plus typed details.
- Card identity (what the card is) is kept separate from each owned copy, so duplicates are counted.
- One card per pocket is enforced; move cards between pockets and binders.
- Search, sport filters, favorites, for-trade, duplicates, "not in a binder", sorting.
- Backup (JSON with photos), restore, and CSV export. Nothing is hard-deleted.
- Installable on iPad/iPhone via Safari > Share > Add to Home Screen; opens offline once loaded.

- Add cards from photos: one card (front/back) or a whole binder page (split into pockets).
  Details are read by Claude vision on the server (`/api/recognize`); anything not readable is left blank
  and flagged "Needs details" so it can be filled in later.

## Not built yet
- Accounts and cloud sync (Supabase). **All data lives in the browser on one device for now**, so make backups from the More tab.
- Prices. None are shown until there is a real, named source.

## Run it
```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## Deploy
Import the repo in Vercel (framework: Next.js). To switch on reading cards from photos, add the
environment variable `ANTHROPIC_API_KEY` (from console.anthropic.com) in Vercel > Settings > Environment Variables,
then redeploy. Without it the app still works; details are typed by hand. Open the Vercel URL in Safari on the iPad and use Add to Home Screen.
