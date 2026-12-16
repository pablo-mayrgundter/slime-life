# Slime Lab

A lab notebook and 3D simulator for a slime mold terrarium, made for a young scientist. Live at https://pmy.party/slime-life/.

- **Today**: daily care following the kit's rules, streaks, calendar reminders
- **Journal**: photos, flip-book, a growth map you color in, growth chart
- **3D world**: a crystal terrarium where you drop oats, shine light, or steer the slime, and predict the next 2 days
- **Signals**: electrical pulses on a vein network traced from a real petri dish
- **Milestones**: 21 things to spot

Photos and notes stay on the device (IndexedDB). There is no server, account or analytics.

## Install on an iPad

Open the site in Safari, tap Share, then Add to Home Screen. Do it before adding photos: the Home Screen app keeps separate storage from Safari. After the first launch it works offline.

## GitHub Pages and PR previews

- `.github/workflows/pages.yml`: on push to `main`, builds and publishes to the root of the `gh-pages` branch, keeping `pr-preview/`.
- `.github/workflows/pr-preview.yml`: builds each PR into `https://pmy.party/slime-life/pr-preview/pr-N/` with [`rossjrw/pr-preview-action`](https://github.com/rossjrw/pr-preview-action) and removes it when the PR closes.
- `.github/actions/build`: the shared install, test and build step.

A preview is on the same site as the live app, so it would share its storage. To keep the real journal safe, each preview uses its own database (`src/store.js`) and doesn't install the offline service worker.

## Development

```bash
npm install
npm test
npm run build   # dist/ is the app; artifact/ is the same without offline support
```

- `src/mold.js`: growth model. A front advances about 1 cm/hour toward food and away from light; veins thicken with flow and wither without it.
- `src/terrarium.js`: three.js scene, and the shader that paints slime on the rocks.
- `src/signals.js`: coupled oscillators on the vein graph in `src/dish.json`.
- `src/app.js`: journal, care, milestones, predictions.
