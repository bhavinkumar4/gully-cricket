# The Bengaluru Donors Gully Cricket

A free live score tracker for gully cricket matches. It is built as a static web app, so you can host it for free and use Firebase Firestore free plan for live match data.

## What You Get

- Create a match with team names, players, bowlers, overs, and wickets
- Share a 6-character match code
- Friends can join as viewers and watch live scores
- Ball-by-ball scoring
- Wides, no-balls, byes, leg-byes, wickets, undo
- Batting scorecard, bowling scorecard, and over history
- Apple-style responsive UI
- PWA-ready, so friends can add it to their phone home screen

## Important Free Rule

Use Firebase Spark plan only. Do not upgrade to Blaze unless you understand billing.

Firebase config values in `firebase-config.js` are not passwords. Security is controlled by `firestore.rules`.

## Test First On Your Computer

The app works in demo mode before Firebase is connected.

1. Open this folder.
2. Double-click `index.html`.
3. Create a match and test scoring.

Demo mode stores matches only on your current device. Live joining from other phones starts after Firebase setup.

## Set Up Free Firebase Database

1. Go to https://console.firebase.google.com
2. Click `Add project`.
3. Enter a project name like `gully-cricket`.
4. Disable Google Analytics if you want the simplest setup.
5. After the project opens, go to `Build > Authentication`.
6. Click `Get started`.
7. Open `Sign-in method`.
8. Enable `Anonymous`.
9. Go to `Build > Firestore Database`.
10. Click `Create database`.
11. Choose `Production mode`.
12. Choose the nearest region.
13. Open `Rules`.
14. Paste the full content from `firestore.rules`.
15. Click `Publish`.

## Add Your Firebase Config

1. In Firebase Console, click the gear icon near `Project Overview`.
2. Open `Project settings`.
3. Scroll to `Your apps`.
4. Click the Web app icon `</>`.
5. Register the app name as `Gully Cricket`.
6. Copy the `firebaseConfig` object.
7. Open `firebase-config.js`.
8. Replace the placeholder values with your real values.

Example shape:

```js
window.firebaseConfig = {
  apiKey: "your-key",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abc123"
};
```

## Publish Free With Cloudflare Pages

This is the easiest free hosting path for a beginner.

1. Create a GitHub account at https://github.com
2. Create a new repository named `gully-cricket`.
3. Upload all files from this folder:
   - `index.html`
   - `app.js`
   - `styles.css`
   - `firebase-config.js`
   - `manifest.json`
   - `service-worker.js`
   - `firebase.json`
   - `firestore.rules`
   - `assets/icon.svg`
4. Go to https://pages.cloudflare.com
5. Sign in with GitHub.
6. Click `Create a project`.
7. Select your `gully-cricket` repository.
8. Framework preset: `None`.
9. Build command: leave empty.
10. Build output directory: `/`
11. Click `Deploy`.

Cloudflare will give you a free URL like:

```txt
https://gully-cricket.pages.dev
```

## Publish Free With GitHub Pages

This is also completely free and does not need a build step.

1. Create a GitHub account at https://github.com
2. Create a new repository named `gully-cricket`.
3. Upload all files from this folder.
4. Open the repository `Settings`.
5. Open `Pages`.
6. Under `Build and deployment`, select `Deploy from a branch`.
7. Branch: `main`.
8. Folder: `/ root`.
9. Click `Save`.

GitHub will give you a free URL like:

```txt
https://your-username.github.io/gully-cricket/
```

## Publish Free With Firebase Hosting

Use this if you want database and hosting in the same Firebase project.

1. Install Node.js from https://nodejs.org
2. Open a terminal in this folder.
3. Install Firebase CLI:

```bash
npm install -g firebase-tools
```

4. Log in:

```bash
firebase login
```

5. Connect your project:

```bash
firebase use --add
```

6. Deploy:

```bash
firebase deploy
```

Firebase will give you a free URL like:

```txt
https://your-project.web.app
```

## How To Use During A Match

1. One person opens the app and creates the match.
2. That device is the scorer device.
3. Tap the match code to copy it.
4. Share the code with friends.
5. Friends open the same website and enter the code.
6. The scorer selects a bowler and starts scoring each ball.

## Add To Phone Home Screen

Android Chrome:

1. Open your app URL.
2. Tap the three-dot menu.
3. Tap `Add to Home screen`.

iPhone Safari:

1. Open your app URL.
2. Tap the share button.
3. Tap `Add to Home Screen`.

## Beginner Notes

- Keep the Firebase project on Spark plan.
- Do not put private passwords in the code.
- The scorer is protected by Firebase Anonymous Auth. The device that creates the match can update it.
- Viewers can read scores but cannot update a match.
- If you clear browser data on the scorer phone, anonymous auth may reset and that phone may stop owning old matches.

## Files

- `index.html`: app page
- `styles.css`: Apple-style UI
- `app.js`: cricket logic and Firebase live sync
- `firebase-config.js`: your Firebase project config
- `firestore.rules`: database security rules
- `firebase.json`: optional Firebase Hosting setup
- `manifest.json`: PWA metadata
- `service-worker.js`: app install and basic offline shell
- `assets/icon.svg`: app icon
