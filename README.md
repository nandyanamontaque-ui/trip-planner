# Sendera (working name)

An all-in-one group trip planner: everyone's ideas heard, everyone paid back.
Web first, then iPhone, from one codebase (Expo + React Native), with a Supabase database.

## What works now (stage 1: the trip spine)
- Accounts (email + password)
- Trips with a start date
- Stops in order, with nights, dates that follow the order, and move up/down
- Places inside each stop, from OpenStreetMap search or typed by hand
- Travel between stops: mode plus a rough time estimate you can overwrite
- Day-by-day plan: put places on days
- Map of the route (web)
- English and Spanish (`src/locales/`)

## Run it on your Mac
1. Install Node.js (LTS) from https://nodejs.org
2. In Terminal:
   ```
   git clone https://github.com/nandyanamontaque-ui/trip-planner.git
   cd trip-planner
   npm install
   npx expo start --web
   ```
3. For the iPhone: install "Expo Go" from the App Store, run `npx expo start`, and scan the QR code.

## Where things live
- `src/app/` screens (each file is a page)
- `src/components/` building blocks (route, days, map, search)
- `src/lib/` data, dates, travel estimates, translations setup
- `src/locales/en.ts`, `es.ts` every word the app shows
- `src/constants/theme.ts` colors and fonts (swap the palette here)
- `src/lib/config.ts` app name and Supabase connection
- `supabase/migrations/` the database setup

## Build order
1. Spine (this) 2. Together: invites, ideas board, votes, fair picks, live sync
3. Money: expenses, splits, currencies 4. Booking imports 5. AI assistant 6. iPhone app
