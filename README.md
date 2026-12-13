# Desktop Clock

A transparent, click-through, always-on-top desktop clock for Windows, built with Electron.

**New here? Read the [User Guide](USER_GUIDE.md)**: everything the clock can do, in plain language.

## Install

You need Windows 10 or 11, and an internet connection for the first setup.

1. **Install Node.js.** Download the **LTS** version from [nodejs.org](https://nodejs.org/en/download) and install it with the standard options.
2. **Download Desktop Clock.** On this page, click the green **Code** button, then **Download ZIP**. (Or clone it with git.)
3. **Unzip it to a lasting place.** Right-click the ZIP and choose **Extract All…**, then move the result somewhere permanent such as *Documents*: the shortcuts start the clock from this folder, so don't leave it in *Downloads* if you tidy that up.

   The ZIP holds a folder inside a folder (`desktop-clock-main\desktop-clock-main`). **The project folder is the one that contains `Install.cmd`, `package.json` and `README.md`.** Everything below happens there.
4. **Double-click `Install.cmd`.** It downloads what the clock needs (about 150 MB, a few minutes), adds **Desktop Clock** to the Start menu and the desktop, and starts it.

That's it. From then on, open **Desktop Clock** from the Start menu. Opening it again while it runs opens the settings window.

**Doing it by hand instead.** Open a terminal in the project folder (in File Explorer, right-click an empty spot in the folder and choose **Open in Terminal**), then run:

```
npm install
npm run shortcuts
npm start
```

`npm install` also downloads Electron itself (its `postinstall` step). To skip the Desktop shortcut, run `powershell -ExecutionPolicy Bypass -File scripts\shortcuts.ps1 -NoDesktop` instead of `npm run shortcuts`.

**Updating.** Download the new ZIP and unzip it over the same project folder (replace the files), then double-click `Install.cmd` again. Your clocks, alarms and settings are kept: they live in `%APPDATA%\desktop-clock`, not in the project folder.

**Removing.** Double-click `Uninstall.cmd` in the project folder. It closes the clock, removes the shortcuts and stops it starting with Windows. Then delete the project folder, and `%APPDATA%\desktop-clock` too if you also want your settings gone.

## Running from a terminal

- `npm start`: starts the clock in the background and returns, so you can close the terminal
- `npm run dev`: runs attached to the terminal and prints logs there

Without a terminal, log messages go to `desktop-clock.log` in the config folder (tray → *Open config folder*). The file is rotated at 1 MB.

The first run opens the settings window. After that the app lives in the tray: click the tray icon to open settings, or right-click it to show or hide clocks, add one, or quit.

## Using it

- Clicks always pass through the clock to whatever is behind it.
- Hover a clock to dim it. A small button bar appears above it: **move** (drag), **smaller / bigger** (or scroll on the bar), **quick stopwatch**, **quick timer**, **always on top** (pin), **settings**, **hide**.
- If the bar gets in the way (games, for example), turn on **Require Ctrl to show buttons**. Then hold Ctrl while moving the mouse onto the clock.
- Each clock has its own window and its own design, time zone and format. Add as many as you like (up to 20, counting stopwatches and timers).
- **Always on top** really keeps a clock above other windows, and it is re-applied every few seconds in case Windows or another app takes it away.
- When a monitor sleeps or is unplugged, its clocks wait on another monitor and go back to their own spot when it returns. Their saved positions only change when you move them.

## Stopwatches, timers and alarms

Add them from settings (**+ Stopwatch**, **+ Timer**, **+ Alarm**) or from the tray menu.

- **Stopwatches** and **timers** are desktop widgets like the clocks, with the same fonts, colors, auto color and Text or Dot matrix designs. Their hover bar has **start / pause**, **lap** (stopwatch) or **+1 minute** (timer), and **reset**. The same controls are in settings.
- **Quick buttons:** every clock's hover bar has a stopwatch and an hourglass button, and the tray has matching *Start quick stopwatch / timer* items. They start one shared *quick* stopwatch or timer. It is created just below the clock the first time, and after that it is shown again at its spot. A click leaves a running one alone, resumes a paused one, or otherwise starts a fresh run. Quick widgets hide themselves when reset (and the quick timer when its alert is dismissed). They are tagged *Quick* in settings.
- **Defaults:** *Set as default* in a stopwatch's or timer's settings saves its look and settings (not its position, name or state) for new ones and for the quick buttons. Each fresh quick start takes up the current default. *Restore built-in default* goes back to the standard 5:00 timer and tenths stopwatch. Defaults are not included in Export.
- A stopwatch shows tenths or hundredths if you like, and its last few laps underneath.
- A timer shows when it will end. When it reaches zero, an alert window opens and a sound plays until you click **Dismiss** (the timer goes back to its full time) or **Restart**.
- **Alarms** ring once or on chosen weekdays, with a label, a sound and a snooze length. The alert window offers **Snooze** and **Dismiss**. The tray icon's tooltip shows the next alarm.
- Sounds are the Windows alarm and ring sounds from `C:\Windows\Media`; use **Test** in settings to hear one. A sound stops by itself after 10 minutes, and the alert stays open.
- Running stopwatches and timers keep counting while the app is closed or the PC sleeps. A timer that ended meanwhile alerts as soon as the app runs again. An alarm missed by up to 30 minutes still rings, marked with when it was due; older missed alarms are skipped.

## Eye breaks

Looking at a screen for a long time strains the eyes. Turn on **Eye breaks** (settings → *Eye breaks*, or the tray menu) and every few minutes (20 by default) every screen is covered for a few seconds (20 by default), with a countdown and a reminder to look into the distance.

- A small notice at the top of every screen warns shortly before (10 seconds by default), so a break doesn't cut into a sentence. It can also start the break right away.
- Time away from the PC counts as a rest: after 5 minutes without input, while locked, or while asleep, the count starts over when you are back.
- Skipping is off by default, so the break really happens. Turn on *Allow Skip and Postpone* for a **Skip** button during a break and a **Postpone 5 min** button in the notice. Only the Skip button ends a break early: Esc and Alt+F4 never do.
- Alarm and timer alerts stay visible above a break. The clocks are covered like everything else.
- *Take a break now* is in settings and the tray. The tray tooltip shows when the next break is due.

## Designs

| Design | Notes |
|---|---|
| Text | Any installed font, weight, gradient, seconds and AM/PM sizes |
| Dot matrix | 5×7 LED-style dots; unlit dots can be faint or hidden |
| Analog | Tick styles, dial outline, colored second hand |
| Binary | BCD columns for hours, minutes, seconds |

## Auto color (adapts to the background)

Set **Color mode → Auto** for a clock. About every 1.5 seconds the app samples the screen behind that clock. It then switches to whichever of your two colors (*on dark backgrounds* / *on light backgrounds*) has more contrast. A background panel's color and opacity are taken into account. Over busy backgrounds, such as photos or the edge between light and dark, it also adds an outline in the opposite tone. You can turn that off with *Outline on busy backgrounds*.

Auto clocks are excluded from screen capture so they don't sample themselves. As a side effect they **won't appear in screenshots, recordings or screen sharing**. Fixed-color clocks still do.

## Settings file

Everything is saved to `%APPDATA%\desktop-clock\config.json` (tray menu → *Open config folder*). Use **Export** and **Import** in settings to share designs. Importing adds the clocks from a file and never replaces your own.

## Code map

- `src/main.js`: windows, click-through and hover logic, tray, config, import/export, stopwatch/timer actions, alarm schedule
- `src/preload.js`: the bridge between the pages and the main process
- `src/renderer/clock.*`: draws one clock, stopwatch or timer (to add a design, write a function in `RENDERERS`)
- `src/renderer/alert.*`: the window that opens when a timer ends or an alarm rings
- `src/breaks.js` and `src/renderer/break.*`: eye breaks (schedule, full-screen break, warning notice); `npm test` checks the schedule
- `src/renderer/settings.*`: settings window (to add an option, add it to `DEFAULT_CLOCK` in `main.js` and a field in `SECTIONS`)
- `Install.cmd` / `Uninstall.cmd`: double-click setup and removal for people who don't use a terminal
- `scripts/`: background launcher (`npm start`), icon generator, Start menu and desktop shortcuts
- `test/`: plain-Node tests, run with `npm test`

## Dev helpers

When it isn't a packaged build, the app restarts itself whenever a file in `src/` actually changes. Set `CLOCK_NO_RELOAD=1` to turn that off.

- `CLOCK_USER_DATA=<folder>`: use a separate test config
- `CLOCK_SNAPSHOT=<folder>`: save a PNG of every window, then quit
- `CLOCK_ADAPT_DEBUG=1`: log the brightness and busyness measured behind each auto clock
- `npm test`: checks the eye-break schedule (away, locked and asleep count as rest; warnings and breaks on every screen)
