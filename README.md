# Beach Body

A personal, phone-first log for food, training and body progress, built for a swimmer's-physique goal and an Indian vegetarian-plus-chicken diet.

It is a static web app with no accounts. Everything you enter, progress photos included, is stored in your browser's IndexedDB on the phone, and cloud sync keeps a copy in Supabase. There is no in-app AI: analysis and target changes happen in Claude, which reads and writes the Supabase copy.

**Cloud sync:** Settings → Cloud sync copies the log and photos to a Supabase database (`supabase/schema.sql`). The tables sit in a schema the API doesn't expose; the app reaches them only through `bb_*` database functions that check the phone's random sync key, and the database stores only a SHA-256 hash of that key. Each record keeps its edit time and the newest edit wins, so targets changed in the database (`bb.patch('config/profile', ...)`) arrive on the phone at its next sync. A short-term plan goes in `config/plan` as `{ from, until, targets, stepGoal, message }`: it overrides the targets between those dates and shows its message on Today.

A passcode keeps other people out of the app: each device asks for it once. `access.json` holds only a random salt and a PBKDF2-SHA256 hash of the passcode. To set or change it, run `powershell -ExecutionPolicy Bypass -File tools\set-passcode.ps1`, then commit `access.json`.

## Features

- **Today:** a fight-camp poster with calories left, the weeks until fight night (the goal date in Settings), and protein, carbs, fat and fiber against target. It turns black when you go over and gets an On target stamp when calories and protein land. Gym and skincare tick with a marker. A weekly check-in reminder shows up when the last one is a week old, the weight box shows your 7-day average and its change, and steps and water have progress bars.
- **Fill the gaps:** under micronutrients, the two biggest gaps today, each with a one-tap suggestion from foods you have logged in the last 60 days, at your usual portion.

- **Dishes:** in Add food, tap Dish, add ingredients with grams or ml, set servings, and save. It lands in My Foods as "1 serving", so logging one serving adds that share of the nutrition.
- **Food:** instant, offline search across a built-in list of South Indian and other Indian foods, raw proteins, fruit, juices, nuts, protein powders and air fryer dishes, plus your saved foods, saved meals and recent items. Each food has one entry. South Indian dishes are computed from standard home recipes (ingredient grams, oil absorbed when fried, cooked weight) using IFCT 2017 and USDA ingredient values, so values are per 100 g as eaten. Macros plus 12 micronutrients per day.
- **Voice logging:** say "dinner chicken breast 100 grams, 1 chapati, snacks 1 black coffee" and the phone splits it into meals, foods and amounts from the food list (no AI), for a quick check before adding.
- **Training:** gym and skincare checks, cardio logging (runs, rides, walks), and a Sunday-to-Saturday camp wall where finished days are crossed off, with a mark per day for gym, cardio, steps, food on target and skincare. Lifting lives in Hevy; Claude reads it there.
- **Body:** daily weight with a 7-day average, weekly measurements in inches with a US Navy body fat estimate, and front/side/back progress photos with side-by-side comparison.
- **Trends:** 7-day averages, calories, protein, steps and weight charts, a weekly fat-loss rate check, and average micronutrients.
- **Cloud sync:** a copy in your own Supabase database, read there for analysis; target changes made there come back to the phone.

## Install

Open the site in Chrome on your phone, tap ⋮, then **Install app** or **Add to Home screen**. It works offline after the first load.

## Development

Plain HTML, CSS and JavaScript with no build step. Serve the folder with any static server, for example `npx serve .`. The service worker only registers over HTTPS.
