# Life Notes

Life Notes is an Android app for people who live with chronic symptoms (migraines, pain, fatigue...). You log your symptoms day by day, along with what may be related to them: sleep, meals, medicines, sport, notes. Over the weeks, the calendar and the statistics help you see how things evolve.

It is free, has no ads, and your data never leaves your phone.

<p align="center">
  <img src="docs/life-notes.png" alt="Three screens of Life Notes: the timeline of a day, Year in Pixels and the statistics of a month" width="640">
</p>

- Website: https://life-notes.fr/
- Google Play: https://play.google.com/store/apps/details?id=com.sebferrer.life_notes
- Changelog: https://life-notes.fr/updates

## About

I started Life Notes in 2020 and I still work on it in my spare time. It is a volunteer project with no commercial goal.

The app has no account and no server. Everything is stored in a local database on the phone, and nothing is collected or sent anywhere. The only way data gets out is when you export it yourself, as a backup file, a CSV, a PDF or an image.

Life Notes gives no diagnosis and does not replace a doctor. It is a notebook: it helps you remember, and gives you something concrete to bring to an appointment.

## Features

- A timeline of each day: symptoms with their intensity, medicines and doses, meals, sport, sleep, notes
- Your own symptoms, with a scale of 5 or 10, and up to 10 event types of your own (coffee, water, mood, anything you want to follow)
- A monthly calendar with the intensity of each symptom and the sleep of the month
- Year in Pixels: one colored square per day for a whole year
- Statistics for each symptom, medicine or habit
- A monthly PDF report to bring to an appointment
- A month or a year shared as an image
- Backup and restore from a file, and CSV export to work on your data in a spreadsheet
- Light and dark themes
- English, French, German, Spanish, Italian, Portuguese (Brazil) and Japanese

There is also an experimental feature, off by default, that looks for links between your habits and your symptoms. It is often wrong and only gives leads to check, never causes.

## Tech stack

- Angular 11 and Ionic 5, in TypeScript
- Capacitor 8 for the Android app (the project moved away from Cordova)
- PouchDB (IndexedDB) for the local database
- Transloco for the translations
- Chart.js for the charts, jsPDF and html2canvas for the PDF report and the shared images
- Playwright for the tests

The web app lives in `src`, the Android project in `android`. Two small native plugins are written in Java in `android/app/src/main/java`: one saves a file with the "Save as" dialog of the system, the other opens the Google Play rating card.

## Development

### Requirements

- Node.js 22 or later, and npm
- Android Studio with a JDK 21, for the Android app only (Android 7.0 minimum, SDK 36 to compile)
- Google Chrome, for the tests

The npm scripts set `NODE_OPTIONS=--openssl-legacy-provider` with the Windows syntax (Angular 11 needs this option on a recent Node.js). On macOS or Linux, export the variable yourself and run the `ng` commands directly.

### Setup

```bash
git clone https://github.com/sebferrer/life-notes.git
cd life-notes
npm install
```

### Run in the browser

```bash
npm start
```

The app is then served on http://localhost:4200. The browser is only there for development: a few features (sharing, saving files, rating the app) behave differently on a phone.

### Tests

```bash
npm test
```

This builds the app, then runs the unit tests, the user flows and the screenshot comparisons in a headless Chrome. Other commands are available to run only a part of them, see [tests/README.md](tests/README.md).

### Build and run on Android

```bash
npm run build:android
npx cap open android
```

`build:android` makes the production build of the web app in `www` and copies it into the Android project. Android Studio then builds and runs the APK.

The APK embeds that copy of `www`. If you skip this step, it ships the last version that was synced, not your changes.

`npm run build` is a development build (templates compiled at runtime, Angular in development mode). It is much slower on a phone, so it is used for the tests and never for the APK.

### Translations

Each language has a file in `src/assets/i18n`. To add one, create its file and its flag in `src/assets/svg`, then add a line in `src/app/models/language.model.ts`. A unit test checks that every language has the same keys as English.

## Contributing

Issues, pull requests and feedback are welcome. For a change of the interface, run the tests before opening a pull request: the screenshot comparisons catch most regressions.

## Author

Sébastien Ferrer

## License

MIT. See [LICENSE](LICENSE).
