# Stackr - Master Package

One-tap stacking game. Plain HTML/CSS/JS, no build step, no dependencies.

## Contents
- web-app/       Full installable PWA (index.html, style.css, game.js, manifest.json, sw.js, icons/)
- single-file/   stackr.html - the whole game in one file. Double-click to play, works offline.

## Features
Time-based movement (same speed on phone, PC, 60Hz or 144Hz), flat rounded blocks, 4 unlockable themes (score 0/15/30/50),
perfect-drop combos, daily seeded challenge, sound + haptics, share-score button (score image + link), offline play, saved best scores.

## 1. Test locally
    cd web-app
    python3 -m http.server 8000
Open http://localhost:8000

## 2. Put it online (free, HTTPS required for install, offline mode and image sharing)
- Netlify: drag the web-app folder onto app.netlify.com/drop
- Or Cloudflare Pages / GitHub Pages / Vercel: upload the web-app folder.
Share the resulting link anywhere.

## 3. Make an Android app
    cd web-app
    npm init -y
    npm i @capacitor/core @capacitor/cli @capacitor/android
    npx cap init "Stackr" com.yourname.stackr --web-dir=.
    npx cap add android
    npx cap sync
    npx cap open android     # build the AAB in Android Studio, upload to Google Play

## 4. Monetize
Edit showInterstitialAd() in game.js and connect your ad SDK (AdMob plugin for Capacitor). It fires every 4 games (AD_EVERY).

## 5. Before launch checklist
- Rename "Stackr" (index.html, manifest.json, share text in game.js) and replace icons in web-app/icons.
- Update the share link: it uses the page address, so deploy first.
- Bump CACHE name in sw.js (e.g. stack-tower-v2) every time you update files.
