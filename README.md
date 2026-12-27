<img src="logo.svg" width="56" alt="">

# Meeting Suite

Type meeting notes in plain words. Who does what, by when, and what was decided are picked out as you write.

**[Open it](https://meeting-suite-three.vercel.app)**

![Notes in the middle, with the actions and decisions found in them on the right](screenshot.png)

## How to use it

Create a meeting and type. These are the only things to know:

```
Decision: book the big hall
@Asha call the hall and pay the deposit by tomorrow
@Bibek and @Sita design the poster by Friday
todo: post in the student group by next week
```

There is more if you need it, for example for a sprint:

```
@Asha log in and out #login 3pt !high
[ ] live updates #dashboard 5pt !low
```

`#login` groups actions, `3pt` says how big one is, `!high` or `!low` says how urgent, and `[ ]` makes an action without a person.

Tick an action when it is done, or tick it off in the text with `[x]`. **Copy summary** gives you decisions and actions to paste into an email. **Everything to do** collects the open actions from all meetings, grouped by person, and can save their dates as a file for your calendar. **Progress** shows how much was left on each day, how much each person and tag has done, and when the rest would be finished at the same pace. The search box looks through all meetings. Notes are saved in your browser and are not sent anywhere, so save a backup file if they matter.

![Points left on each day of a sprint, and what each person and tag has done](progress.png)

## How it works

[How it works](https://meeting-suite-three.vercel.app/#how) in the app takes a line of your own apart and explains the dates, the chart and the forecast.

The notes are the only copy of the data. `notes.js` reads each line with a small set of rules (no AI model), and ticking an action edits its line in the notes, for example to `[x 2026-12-27]`. The burndown chart is drawn from those days. Dates are read from the day of the meeting, so "by Friday" does not change meaning later. A date that does not exist, such as 31 February, is left in the text.

## Run it

```
git clone https://github.com/Sushan-Adhikari/Meeting-Suite.git
cd Meeting-Suite
```

There is nothing to install or build. You need Node 20 or later for the tests and any static server for the page.

```
npm test
python3 -m http.server 8000
```

GitHub Actions runs the tests on every push.

## Limits

- It understands English words for dates and actions. Names can be in any script.
- An action has to fit on one line.
- There are no accounts and no syncing between devices.

## History

The first version, from 2025, is in `legacy/`. It was a single page with forms for sections, story points and charts. It saved the page's HTML without the ticks and typed text, so much of a meeting was lost on reload. Its “burndown” chart compared sections instead of days. Its JSON exports still open here, with their points, tags and priorities.
