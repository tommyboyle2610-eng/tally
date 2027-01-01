# Setup guide

Start with the [quick start](../README.md#quick-start), which runs Tally in a browser with nothing else to configure. This page covers the rest.

- [Connect Firebase](#connect-firebase)
- [Build the Android app](#build-the-android-app)
- [Run the tests](#run-the-tests)

## Connect Firebase

Firebase gives Tally accounts and sync. Skip this section if you are happy with data that stays on one device.

### 1. Create the project

1. Create a project in the [Firebase console](https://console.firebase.google.com).
2. Under **Authentication**, turn on the **Email/Password** and **Google** sign-in methods.
3. Under **Firestore Database**, create a database.

### 2. Add the web settings

1. In **Project settings**, add a **Web app**. Firebase shows its configuration values.
2. Copy the example file:

   ```sh
   cp .env.example .env.local
   ```

3. Fill in the four values in `.env.local`. Git ignores this file, so the values stay on your computer.

Restart `npm run dev`. Tally now opens on its sign-in screen. Use email and password here, because the Google button only appears in the Android app. Anything you added before connecting Firebase moves into your account the first time you sign in on that device.

### 3. Publish the database rules

The rules in `firestore.rules` let each person reach only their own data. Publish them before you store anything real:

```sh
npx firebase-tools login
npx firebase-tools deploy --only firestore:rules --project your-project-id
```

You can also paste the contents of the file into the **Rules** tab of Firestore in the console.

### 4. Add the Android app

1. In **Project settings**, add an **Android app** with the package name `app.tally.habits`.
2. Add the SHA-1 fingerprint of the key that signs your build. Google sign-in does not work without it. This command, run in the `android` folder, prints the fingerprints:

   ```sh
   ./gradlew signingReport
   ```

   Debug and release builds use different keys, so add the fingerprint for each one you plan to install.
3. Download `google-services.json` and save it as `android/app/google-services.json`. Git ignores this file too. If you add a fingerprint later, download the file again.

`capacitor.config.ts` includes the native sign-in plugin only when that file exists, so run `npx cap sync android` after adding it. That command also rewrites `android/app/capacitor.build.gradle` and `android/capacitor.settings.gradle` to match, so without `google-services.json` Git shows those two files as changed.

## Build the Android app

You need:

- JDK 21
- The Android SDK with platform 37, which you can install from Android Studio
- `JAVA_HOME` pointing to the JDK, and either `ANDROID_HOME` or `android/local.properties` pointing to the SDK

Tally runs on Android 8.0 (API level 26) and later.

Build the web app, copy it into the Android project, then build the APK:

```sh
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```

In the Windows command prompt, use `gradlew.bat` in place of `./gradlew`.

The finished file is `android/app/build/outputs/apk/debug/app-debug.apk`. Copy it to a phone and open it, or install it over USB with `adb install`.

Repeat all four commands after changing anything in `src/`, because the APK contains a copy of the built web app.

### Release builds

`./gradlew assembleRelease` makes a smaller, optimized APK. To sign it, create a key with the JDK's `keytool`, then describe it in `android/keystore.properties`:

```properties
storeFile=your-key.keystore
storePassword=your-password
keyAlias=your-alias
```

The path in `storeFile` is relative to the `android` folder, and the key must use the same password as the store. Without this file the release APK is unsigned, and Android refuses to install it.

Keep the key and its password somewhere safe. Android only accepts an update signed with the same key as the installed app. Git ignores `keystore.properties` and `*.keystore`, so neither is ever committed.

### Publish an update

The Android app looks at this repository's newest GitHub release, at most twice a day, and offers it when its version is higher than the installed one. To publish one:

1. Raise `versionCode` and `versionName` in `android/app/build.gradle`. Android refuses an update whose `versionCode` is lower than the installed one.
2. Build the release APK with the four commands above, using `assembleRelease`, and sign it with the same key as before.
3. Create the release. The tag is `v` plus the `versionName`, and people see the notes in the app, so write them for users:

```sh
cp android/app/build/outputs/apk/release/app-release.apk tally-1.3.apk
gh release create v1.3 tally-1.3.apk --title "Tally 1.3" --notes "What changed"
```

In a fork, put your own repository's address in `src/lib/update.ts` and `PhonePlugin.java`. The app installs updates from that address only.

## Run the tests

The unit tests need nothing beyond `npm install`:

```sh
npm test
```

The database rules have their own tests, which run against the Firestore emulator. The emulator needs Java:

```sh
npx firebase-tools emulators:exec --only firestore --project demo-rules "npm run test:rules"
```

`npm run build` also checks the types before it builds.

## Put the web app online

Tally also runs as a website on phones, tablets and computers. It can be installed from the browser's menu, and it opens offline after the first visit. Reminders and the home screen widget only work in the Android app.

These steps use Firebase Hosting, in the same project as your accounts and data. Fill in `.env.local` first, or the site will have no sign-in.

```sh
npm run build
npx firebase-tools login
npx firebase-tools deploy --only hosting --project your-project-id
```

The site opens at `https://your-project-id.web.app`, where Google sign-in works without further setup. For any other address, add it in the Firebase console under Authentication, Settings, Authorized domains.
