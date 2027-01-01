<picture>
  <source media="(prefers-color-scheme: light)" srcset="docs/promo/hero-light.png">
  <img src="docs/promo/hero-dark.png" alt="Tally on three phones, in front of a smiling sun and five habit characters on a green hill">
</picture>

# Tally

Tally is an Android app that keeps your to-do list and your habits on one screen, works offline, and comes in five very different themes.

[Run it in a browser](#quick-start) | [Full setup guide](docs/setup.md) | [Promotional images](docs/promo/README.md)

<img src="docs/promo/demo.gif" align="right" width="270" alt="Ticking off Gym wakes its character and finishes the day, then the app switches to the Bloc and Comic themes">

### One tap per habit

The Today screen shows what is due and what you have promised yourself. Tap a habit to finish it. In the default theme each habit is a character that sleeps until you start and cheers when you are done, and the sun climbs as the day fills up.

### Type tasks the way you say them

Write "gym tomorrow 6pm" and Tally fills in the day and the time. It also reads repeats such as "every weekday" and priorities such as "!high". Tap a suggestion to turn it back into plain words.

### Made for real weeks

Rest days and pauses do not break a streak. If you are up late, your day can end as late as 4 am. In the evening, Tally offers to go through whatever is left.

<br clear="right">

## Five themes

![The Today screen in the Buddies, Slate, Bloc, Comic and Blank themes](docs/promo/themes.png)

Every theme has its own type, layout and artwork, in dark and light. Four of them also take any of five accent colors. Blank stays one color on purpose.

## What it does

<p>
  <img src="docs/images/quick-add.png" width="24%" alt="Adding a task by typing Gym tomorrow 6pm">
  <img src="docs/images/tasks-dark.png" width="24%" alt="The Tasks screen, grouped into Today, Upcoming and No date">
  <img src="docs/images/habits-light.png" width="24%" alt="The Habits screen in light mode, with streaks and the last seven days">
  <img src="docs/images/progress-dark.png" width="24%" alt="The Progress screen with a heatmap, a weekly recap and completion rates">
</p>

**Tasks** have a due date and time, a priority, notes, subtasks, repeats and lists. Swipe one right to finish it, or hold and drag to reorder. If you want less, the Medium and Bare settings hide the fields you do not use.

**Habits** can be done or not done, counted in minutes, or something you are quitting. Schedule them every day, on chosen weekdays, or every few days.

**Progress** shows 16 weeks of activity, a recap of the week, completion rates, and the current and best streak for each habit.

**Reminders** arrive on time or up to a day ahead. You can mark a task done or snooze it from the notification, and a morning summary can list what the day holds.

**The home screen widget** shows the day's habits and tasks in your theme's colors. Tap one to tick it off, or tap the plus to add a task. Ticks made while Tally is closed reach your account the next time you open it. Add it from Settings, under Home screen.

**On your phone**, reminders play Tally's own chime, you can choose between five app icons, and Tally tells you when there is a new version.

**In a browser**, Tally moves its navigation to the side and uses the whole width of a computer screen. You can install it from the browser's menu, and it opens offline.

**Your data** works offline and syncs between devices when you sign in with Google or email. You can save everything to one backup file, restore it, or delete your account and all its data from Settings.

<p>
  <img src="docs/images/intro-themes.png" width="24%" alt="The intro, previewing the Bloc theme on a small phone">
  <img src="docs/images/habit-edit.png" width="24%" alt="Editing a habit, with its streak, last seven days, rest day and pause">
  <img src="docs/images/evening-sweep.png" width="24%" alt="The evening sweep asking what to do with an unfinished task">
  <img src="docs/images/today-comic-light.png" width="24%" alt="The Today screen in the Comic theme, light mode">
</p>

## Quick start

You need [Node.js](https://nodejs.org) 24 or 26. You do not need a Firebase project, an account or Android Studio to try Tally in a browser.

```sh
git clone https://github.com/tommyboyle2610-eng/tally.git
cd tally
npm install
npm run dev
```

Open the address it prints, usually `http://localhost:5173`, and narrow the window to phone width. Without Firebase settings there is no sign-in, and everything you add stays in that browser. Notifications, vibration and Google sign-in only work in the Android app.

### Next steps

| To do this | Read |
| --- | --- |
| Turn on accounts and sync with your own Firebase project | [Connect Firebase](docs/setup.md#connect-firebase) |
| Install Tally on a phone | [Build the Android app](docs/setup.md#build-the-android-app) |
| Put the web app online | [Put the web app online](docs/setup.md#put-the-web-app-online) |
| Run the tests | [Run the tests](docs/setup.md#run-the-tests) |

## Project layout

Tally is React 19 and TypeScript, built with Vite and wrapped for Android with Capacitor. Accounts and sync use Firebase Authentication and Cloud Firestore.

```
src/             The app: shared components and styles
src/screens/     Today, Tasks, Habits, Progress, Settings, sign-in and the intro
src/lib/         Logic: storage, sync, dates, streaks, quick add, notifications, widget, backup
android/         The Android project
tests/           Unit tests, plus tests for the database rules
firestore.rules  Who can read and write what in the database
docs/            Setup guide, screenshots and promotional images
```

## License

No license has been chosen yet.
