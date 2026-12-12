# Desktop Clock

A transparent, click-through, always-on-top desktop clock for Windows, built with Electron.

## Install and run

```
npm install
npm run shortcuts
```

This adds a **Desktop Clock** shortcut to the Start Menu and the Desktop. The shortcut starts the clock without a terminal window. Opening it again while the clock is running opens the settings window. To skip the Desktop shortcut, run `powershell -ExecutionPolicy Bypass -File scripts\shortcuts.ps1 -NoDesktop`. Add `-Remove` instead to delete the shortcuts.

From a terminal:

- `npm start`: starts the clock in the background and returns, so you can close the terminal
- `npm run dev`: runs attached to the terminal and prints logs there

Without a terminal, log messages go to `desktop-clock.log` in the config folder (tray → *Open config folder*). The file is rotated at 1 MB.

The first run opens the settings window. After that the app lives in the tray: click the tray icon to open settings, or right-click it to show or hide clocks, add one, or quit.

## Using it

- Clicks always pass through the clock to whatever is behind it.
- Hover a clock to dim it. A small button bar appears above it: **move** (drag), **smaller / bigger** (or scroll on the bar), **settings**, **hide**.
- If the bar gets in the way (games, for example), turn on **Require Ctrl to show buttons**. Then hold Ctrl while moving the mouse onto the clock.
- Each clock has its own window and its own design, time zone and format. Add as many as you like (up to 20).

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

- `src/main.js`: windows, click-through and hover logic, tray, config, import/export
- `src/preload.js`: the bridge between the pages and the main process
- `src/renderer/clock.*`: draws one clock (to add a design, write a function in `RENDERERS`)
- `src/renderer/settings.*`: settings window (to add an option, add it to `DEFAULT_CLOCK` in `main.js` and a field in `SECTIONS`)

## Dev helpers

When it isn't a packaged build, the app restarts itself whenever a file in `src/` actually changes. Set `CLOCK_NO_RELOAD=1` to turn that off.

- `CLOCK_USER_DATA=<folder>`: use a separate test config
- `CLOCK_SNAPSHOT=<folder>`: save a PNG of every window, then quit
- `CLOCK_ADAPT_DEBUG=1`: log the brightness and busyness measured behind each auto clock
