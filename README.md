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

## Not built yet
- Automatic card recognition (CardSight AI / Claude vision) and binder-page scanning.
- Accounts and cloud sync (Supabase). **All data lives in the browser on one device for now**, so make backups from the More tab.
- Prices. None are shown until there is a real, named source.

## Run it
```bash
npm install
npm run dev      # http://localhost:3000
npm run build && npm start
```

## Deploy
Import the repo in Vercel (framework: Next.js, no settings or env vars needed). Open the Vercel URL in Safari on the iPad and use Add to Home Screen.
