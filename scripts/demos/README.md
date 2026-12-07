# Demo videos and showcase site

The showcase at https://chrischrisjnr.github.io/openschool/ is the `site/` folder,
published by `.github/workflows/pages.yml` whenever it changes on the default branch.

## Re-record the videos and screenshots

1. Build and start the app on a fresh demo school with the demo clock:

   ```bash
   npm run build
   ```

   ```bash
   npm run demo -- --prod
   ```

2. In another terminal, record (needs Playwright's Chromium and `ffmpeg`):

   ```bash
   node scripts/demos/record.cjs
   ```

   Pass scene names to record only some, e.g. `node scripts/demos/record.cjs quad-live stills`.
   Scenes change the demo data (they pay, post and donate), so restart `npm run demo`
   before recording the same scene twice.

3. Rebuild the highlight reel and the pages:

   ```bash
   node scripts/demos/reel.cjs
   ```


   ```bash
   node scripts/demos/site.mjs
   ```

Output goes to `site/media` (MP4 + poster JPG per scene, screenshots in `stills/`).
