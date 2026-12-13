# Beach Body

A personal, phone-first log for food, training and body progress, built for a swimmer's-physique goal and an Indian vegetarian-plus-chicken diet.

It is a static web app with no accounts. Everything you enter, progress photos included, is stored in your browser's IndexedDB on the device you use it on. Use **Settings → Download backup** regularly.

**Cloud sync (optional):** Settings → Cloud sync copies the log and photos to a Supabase database (`supabase/schema.sql`). The tables sit in a schema the API doesn't expose; the app reaches them only through `bb_*` database functions that check the phone's random sync key, and the database stores only a SHA-256 hash of that key. Each record keeps its edit time and the newest edit wins, so targets changed in the database (`bb.patch('config/profile', ...)`) arrive on the phone at its next sync.

A passcode keeps other people out of the app: each device asks for it once. `access.json` holds only a random salt and a PBKDF2-SHA256 hash of the passcode. To set or change it, run `powershell -ExecutionPolicy Bypass -File tools\set-passcode.ps1`, then commit `access.json`.

## Features

- **Dishes:** in Add food, tap Dish, add ingredients with grams or ml, set servings, and save. It lands in My Foods as "1 serving", so logging one serving adds that share of the nutrition.
- **Food:** instant, offline search across a built-in list of South Indian and other Indian foods, raw proteins, fruit, juices, nuts, protein powders and air fryer dishes, plus your saved foods, saved meals and recent items. Each food has one entry, and Claude's estimates reuse it. South Indian dishes are computed from standard home recipes (ingredient grams, oil absorbed when fried, cooked weight) using IFCT 2017 and USDA ingredient values, so values are per 100 g as eaten. Macros plus 12 micronutrients per day.
- **Claude estimates (optional):** uses Claude Haiku 5.5. For a dish that isn't in the database, photograph it or describe it and Claude estimates the nutrition. Every estimated item is saved so it's an instant search next time. Uses your own Anthropic API key, kept on your device and sent only to `api.anthropic.com`.
- **Voice logging:** say "dinner chicken breast 100 grams, 1 chapati, snacks 1 black coffee" and the phone splits it into meals, foods and amounts from the food list (no AI), for a quick check before adding.
- **Training:** Hevy workouts pasted from their web page (read on the device, no AI), cardio logging, and a Sunday-to-Saturday week view with a colored mark per day for gym, cardio, steps, food on target and skincare. Every exercise gets its own history, chart and PRs (heaviest weight, estimated 1RM, most reps, longest hold), worked out from the saved workouts.
- **Body:** daily weight with a 7-day average, weekly measurements in inches with a US Navy body fat estimate, and front/side/back progress photos with side-by-side comparison.
- **Trends:** calories, protein, steps and weight charts, a weekly fat-loss rate check, and an optional weekly review written by Claude.
- **Cloud sync (optional):** a copy in your own Supabase database, read there for analysis; target changes made there come back to the phone.

## Install

Open the site in Chrome on your phone, tap ⋮, then **Install app** or **Add to Home screen**. It works offline after the first load.

## Development

Plain HTML, CSS and JavaScript with no build step. Serve the folder with any static server, for example `npx serve .`. The service worker only registers over HTTPS.


## Coach plan and Coach sync
- `coach.json` (repo root) holds a short-term plan (calorie, protein and step targets plus a note) with `from` and `until` dates. The app reads it on open and lapses back to your own targets after `until`.
- Settings has an optional **Coach sync**: it sends a copy of your log and progress photos to a private GitHub repo you own (fine-grained token, Contents read and write on that repo only). The token stays on the phone. Never point it at a public repo.
