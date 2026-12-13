# Desktop Clock: User Guide

Desktop Clock puts a clock right on your desktop, on top of whatever you're working on. It can also be a stopwatch or a countdown timer, wake you with alarms, and remind you to rest your eyes.

This guide walks through everything it can do, one piece at a time.

---

## Contents

1. [Installing Desktop Clock](#installing-desktop-clock)
2. [Getting started](#getting-started)
3. [The clock on your screen](#the-clock-on-your-screen)
4. [The settings window](#the-settings-window)
5. [Making a clock look the way you like](#making-a-clock-look-the-way-you-like)
6. [Stopwatches](#stopwatches)
7. [Timers](#timers)
8. [Quick stopwatch and quick timer](#quick-stopwatch-and-quick-timer)
9. [Alarms](#alarms)
10. [When a timer finishes or an alarm rings](#when-a-timer-finishes-or-an-alarm-rings)
11. [Eye breaks](#eye-breaks)
12. [The menu by the clock icon](#the-menu-by-the-clock-icon)
13. [Sharing designs](#sharing-designs)
14. [Something not right?](#something-not-right)
15. [Updating and removing Desktop Clock](#updating-and-removing-desktop-clock)

---

## Installing Desktop Clock

You only do this once. Allow about ten minutes, and make sure you're connected to the internet.

**1. Install Node.js**

Desktop Clock needs a free program called **Node.js** to run.

- Go to [nodejs.org](https://nodejs.org/en/download).
- Download the version marked **LTS**.
- Open the file you downloaded and click through the installer. The standard options are fine.

**2. Download Desktop Clock**

- On the Desktop Clock page on GitHub, click the green **Code** button.
- Choose **Download ZIP**.

**3. Unzip it somewhere it can stay**

- Find the ZIP file you downloaded (usually in your **Downloads** folder).
- Right-click it and choose **Extract All…**, then **Extract**.
- Move the new folder somewhere it can stay for good, like your **Documents** folder. Desktop Clock runs from this folder, so if it's deleted, the clock stops working.

**4. Find the right folder**

The download has a folder inside a folder. Open them until you see a file called **Install** (or **Install.cmd**) next to **README** and **USER_GUIDE**. That's the right place.

**5. Double-click Install**

- A window opens and shows what's happening. The first time, it downloads what the clock needs, which can take a few minutes.
- If Node.js isn't installed yet, the window says so and opens the download page for you. Install it, then double-click **Install** again.
- When it's finished, the clock appears on your screen and the window says **All done!** Press any key to close it.

From now on, open **Desktop Clock** from the Start menu or the icon on your desktop.

---

## Getting started

If you've just installed it, Desktop Clock is already running. Otherwise, open **Desktop Clock** from the Start menu or from its icon on your desktop.

The first time, a clock appears near the top right of your screen and the settings window opens so you can make it your own. After that, Desktop Clock quietly stays out of your way.

**Where to find it later.** Desktop Clock has a small clock icon at the bottom right of your screen, next to the volume and network icons. If you can't see it, click the little **^** arrow there to show hidden icons.

- **Click** the icon to open the settings window.
- **Right-click** it for a menu of shortcuts (see [The menu by the clock icon](#the-menu-by-the-clock-icon)).

**Start it with your computer.** In the settings window, under **General**, tick **Start with Windows**. The clock will then appear every time you sign in.

---

## The clock on your screen

The clock is see-through. Clicks go straight through it to whatever is underneath, so it never gets in your way, even when it sits on top of a document or a web page.

**The button bar.** Move your mouse over the clock. It fades a little so you can see what's behind it, and a small row of buttons appears just above it:

| Button | What it does |
|---|---|
| ✥ (four arrows) | Hold it down and drag to move the clock |
| – and + | Make the clock smaller or bigger. You can also scroll your mouse wheel over the bar |
| Stopwatch | Starts the quick stopwatch (see [Quick stopwatch and quick timer](#quick-stopwatch-and-quick-timer)) |
| Hourglass | Starts the quick timer |
| Pin | Keeps the clock on top of other windows. Yellow means it's on |
| Cog | Opens the settings for this clock |
| ✕ | Hides this clock |

**Getting a hidden clock back.** Right-click the clock icon at the bottom right of your screen and tick the clock's name. You can also tick it in the list in the settings window.

**If the buttons get in the way** (in a game, say), open settings and under **General** tick **Require Ctrl to show buttons**. The buttons then only appear while you hold down the **Ctrl** key as you move onto the clock. To never show them at all, untick **Show buttons on hover**.

**Several monitors.** If the screen a clock sits on switches off or goes to sleep, the clock waits on another screen. When that screen comes back, the clock goes back to its usual spot on its own.

---

## The settings window

Open it by clicking the clock icon at the bottom right of your screen, or with the cog button on any clock.

On the left you'll find:

- **Clocks and timers**: everything showing on your desktop. The tick box next to each one shows or hides it. Click a name to change its settings on the right.
- **+ Clock, + Stopwatch, + Timer**: add a new one.
- **Duplicate**: make a copy of the selected one, with the same look.
- **Remove**: delete the selected one for good.
- **Alarms**: your alarms, with **+ Alarm** to add one.
- **Eye breaks**: your rest reminders.
- **General**: a few settings that apply to everything.

You can have up to 20 clocks, stopwatches and timers altogether, and up to 50 alarms.

Changes take effect as soon as you make them. There's no Save button to remember.

---

## Making a clock look the way you like

Select a clock in the settings window and work down the page.

### General

- **Name**: a name for your own use, shown in the settings list and in the menu by the clock icon. Handy when you have several clocks.
- **Type**: a clock, a stopwatch or a timer. You can switch at any time.
- **Design**:
  - **Text**: plain numbers in any font you have.
  - **Dot matrix**: numbers made of dots, like an old station sign.
  - **Analog**: a round face with hands.
  - **Binary**: columns of dots for the curious.

  Stopwatches and timers come in Text or Dot matrix.
- **Always on top**: keeps the clock above other windows (the same as the pin button).
- **Show**: time and date, time only, or date only.
- **Time zone**: show the time somewhere else in the world. Leave it on **Local** for your own time.
- **Language / format**: how the date is written, for example English or German. Leave it empty to follow your computer.
- **Caption**: a short line of text with the clock, such as "Tokyo" or "Mum". You can put it above or below.

### Time and date format

Choose 12-hour or 24-hour time, whether to show seconds and AM/PM, a leading zero (09:05 or 9:05), blinking colons, and how long the date should be.

### Size and type

Change the size, font, weight (thin to bold), italics and letter spacing. You can also make the seconds and AM/PM smaller than the rest, and set the alignment.

### Color

- **Fixed color**: pick any color, or a blend of two colors.
- **Auto**: the clock watches what's behind it and switches between a light and a dark color, so it stays easy to read on any background. Over a busy picture it can add a thin outline too.

  Good to know: a clock set to Auto won't appear in screenshots, screen recordings or when you share your screen. Clocks with a fixed color still do.

You can also set how see-through the clock is, and add a soft shadow, a strong outline or a glow.

### Background

Give the clock a colored panel behind it, and choose how see-through it is, how rounded its corners are and how much space is around the numbers.

### Behavior

- **Visible**: show or hide the clock.
- **Dim on mouse-over**: how much the clock fades when your mouse is over it.
- **Reset position**: brings the clock back to its starting spot if you've lost track of it.

---

## Stopwatches

Add one with **+ Stopwatch** in settings, or with **Add stopwatch** from the menu by the clock icon.

Move your mouse over the stopwatch to see its buttons:

- **▶ / ❚❚**: start and pause.
- **Flag**: record a lap. Your latest laps are listed under the time.
- **↺**: reset to zero.

You'll find the same buttons in the settings window, along with:

- **Fractions of a second**: none, tenths (0.1) or hundredths (0.01).
- **Laps shown**: how many recent laps to list, from none up to 10.

A stopwatch keeps counting even if you close Desktop Clock or your computer goes to sleep. It shows the right time when you come back.

---

## Timers

Add one with **+ Timer** in settings, or with **Add timer** from the menu by the clock icon.

Move your mouse over the timer to see its buttons:

- **▶ / ❚❚**: start and pause.
- **+1**: add a minute.
- **↺**: reset to the full time.

In settings you can choose:

- **Duration**: hours, minutes and seconds.
- **Sound**: the sound to play when time's up. Press **Test** to hear it, or pick **No sound**.
- **Show when it ends**: shows the finishing time under the countdown, like "Ends 4:32 PM".

Like the stopwatch, a timer keeps running while Desktop Clock is closed or your computer sleeps. If it finished while you were away, you'll be told as soon as Desktop Clock is running again.

---

## Quick stopwatch and quick timer

Every clock's button bar has a **stopwatch** button and an **hourglass** button. They're the fastest way to time something.

- **The first time** you press one, a stopwatch or a 5-minute timer appears just below that clock and starts right away.
- **Press it again later** and the same stopwatch or timer comes back where you left it:
  - If it's still **running**, it's left alone. Pressing twice never cuts your time short.
  - If it's **paused**, it carries on.
  - If it was **reset** or has **finished**, it starts fresh.
- **When you're done**, it tidies itself away. The quick stopwatch hides when you reset it. The quick timer hides when you reset it or close its "Time's up" message.

The same two actions are in the menu by the clock icon: **Start quick stopwatch** and **Start quick timer**.

In the settings list, these two are marked **Quick**.

### Choosing your own defaults

Want the quick timer to be 25 minutes instead of 5, or the stopwatch to look a certain way?

1. Set up a timer (or stopwatch) exactly how you like it: time, sound, size, colors.
2. In its settings, press **Set as default**.

From then on, the quick button and every new timer start that way. Your clocks' hourglass buttons show the new time when you hover over them.

To go back to the original 5-minute timer, press **Restore built-in default**.

---

## Alarms

Add one with **+ Alarm** in settings, or with **Add alarm…** from the menu by the clock icon. For each alarm you can set:

- **On**: switch the alarm on or off without deleting it.
- **Time**: when it should ring.
- **Repeat**: tick the days you want, such as Monday to Friday. Leave every day unticked for a one-off alarm, which switches itself off after ringing.
- **Label**: what it's for, like "Stand-up meeting". It shows when the alarm rings.
- **Sound**: press **Test** to hear it.
- **Snooze for**: 5, 10, 15, 20 or 30 minutes.

Under the settings, **Next** tells you exactly when the alarm will ring next. Hover over the clock icon at the bottom right of your screen to see your next alarm at a glance.

**If your computer was asleep** when an alarm was due, it still rings when you come back, as long as you're less than 30 minutes late. The message tells you when it was meant to go off.

To delete an alarm, select it and press **Delete alarm**.

---

## When a timer finishes or an alarm rings

A small window pops up in the middle of the screen you're using, on top of everything, and your chosen sound plays over and over.

- For a **timer**: **Dismiss** stops it and sets the timer back to its full time. **Restart** runs it again.
- For an **alarm**: **Snooze** rings again later. **Dismiss** stops it.

The message won't take over your keyboard, so if you're in the middle of typing, nothing you type goes astray.

If you're away, the sound stops by itself after 10 minutes, but the message stays until you come back.

---

## Eye breaks

Staring at a screen for a long time can leave your eyes tired, dry and red. Eye breaks give them a regular rest.

**How it works.** Every 20 minutes, every screen goes dark for 20 seconds with a countdown and a gentle reminder to look at something far away. When the countdown ends, everything comes back as it was.

**A warning first.** A few seconds before each break, a small notice appears at the top of every screen: "Eye break in 10 s". That gives you time to finish your sentence. It also has a **Start now** button if you'd rather rest straight away.

**Turning it on.** In the settings window, select **Eye breaks** on the left and tick **On**. You can also tick **Eye breaks** in the menu by the clock icon.

**Your settings:**

- **Every**: how often you get a break, from 1 to 120 minutes.
- **For**: how long each break lasts, from 5 seconds to 5 minutes.
- **Warn before**: how much notice you get, or no warning at all.
- **Allow Skip and Postpone**: see below.
- **Message**: the reminder shown during the break.
- **Take a break now**: start one whenever you like (also in the menu by the clock icon).

**Breaks you can't wriggle out of.** At first there's no way to skip a break. That's on purpose: it only helps if you actually take it. If you need a way out, tick **Allow Skip and Postpone**. This adds:

- a **Skip** button during the break. This is the only way to end a break early.
- a **Postpone 5 min** button on the warning notice.

**Time away counts as rest.** If you step away from your computer (no typing or mouse movement for 5 minutes, locked, or asleep), that counts as a break. The countdown to your next break starts over when you're back.

**Good to know:**

- Alarm and timer messages still appear on top of an eye break, so you won't miss them.
- Hover over the clock icon at the bottom right of your screen to see when your next eye break is due.

---

## The menu by the clock icon

Right-click the clock icon at the bottom right of your screen for these shortcuts:

| Item | What it does |
|---|---|
| Settings… | Opens the settings window |
| Start quick stopwatch / Start quick timer | The same as the buttons on your clocks |
| Add clock / Add stopwatch / Add timer / Add alarm… | Adds a new one |
| Eye breaks | Switches eye breaks on or off |
| Take an eye break now | Starts a break straight away |
| Eye break settings… | Opens the eye break settings |
| Your clocks, by name | Tick or untick to show or hide each one |
| Show buttons on hover / Require Ctrl for buttons | The same as in settings under General |
| Start with Windows | Opens Desktop Clock every time you sign in |
| Open config folder | Opens the folder where your settings are kept |
| Quit | Closes Desktop Clock completely |

---

## Sharing designs

Made a clock you love? You can save its look to a file and share it, or keep it as a backup.

- **Export this design…** (at the bottom of a clock's settings) saves one clock.
- **Export all…** (on the left, under **Designs**) saves all of them.
- **Import…** adds the clocks from a file. It never replaces the ones you already have.

Only the look and settings are shared. Where your clocks sit on screen, running stopwatches and timers, your alarms and your eye break settings stay with you.

---

## Something not right?

**A clock has disappeared.**
Right-click the clock icon at the bottom right of your screen and tick its name. If it's ticked but you still can't see it, open settings, select it and press **Reset position**.

**The clock goes behind other windows.**
Hover over the clock and press the pin button so it turns yellow. You can also tick **Always on top** in its settings.

**I can't see the buttons on my clock.**
Make sure **Show buttons on hover** is ticked under **General**. If **Require Ctrl to show buttons** is ticked, hold down **Ctrl** as you move your mouse onto the clock.

**I can't click on something under the clock.**
You can. Clicks go straight through the clock. Only the small button bar, when it's showing, catches clicks.

**My clock isn't in my screenshot or screen share.**
That clock is set to **Auto** color. Switch it to **Fixed color** if you need it to show up.

**No sound when an alarm rings.**
Check your computer's volume, and make sure the alarm's **Sound** isn't set to **No sound**. Press **Test** in its settings to try it.

**An eye break started at a bad moment.**
Breaks always give a warning first (unless you turned it off). If you often need more time, raise **Warn before**, or tick **Allow Skip and Postpone** to get a Postpone button.

**I want to close Desktop Clock completely.**
Right-click the clock icon at the bottom right of your screen and choose **Quit**. Your clocks, alarms and settings are kept for next time.

**Windows shows a warning when I double-click Install.**
Windows is careful with files downloaded from the internet. If it asks whether to run the file, click **Run**. If it says "Windows protected your PC", click **More info**, then **Run anyway**.

---

## Updating and removing Desktop Clock

**Getting a newer version.**
Download the ZIP again and unzip it into the same folder as before, replacing the old files. Then double-click **Install** again. Your clocks, alarms and settings are kept.

**Removing Desktop Clock.**
1. In the Desktop Clock folder, double-click **Uninstall** (or **Uninstall.cmd**) and press **Y** when asked.
2. It closes the clock, removes it from the Start menu and your desktop, and stops it starting with Windows.
3. You can then delete the Desktop Clock folder.

Your clocks, alarms and settings are kept in a separate place, in case you install it again. The Uninstall window tells you where, if you'd like to delete them too.
