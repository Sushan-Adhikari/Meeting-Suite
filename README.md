<img src="logo.svg" width="56" alt="">

# Meeting Suite

Type meeting notes in plain words. Who does what, by when, and what was decided are picked out as you write.

**[Open it](https://meeting-suite-three.vercel.app)**

```
Decision: book the big hall
@Asha call the hall and pay the deposit by tomorrow
@Bibek and @Sita design the poster by Friday
todo: post in the student group by next week
```

"Everything to do" collects the open actions from all meetings, grouped by person. Notes are saved in your browser and are not sent anywhere, so save a backup file if they matter.

## How it works

The notes are the only copy of the data. `notes.js` reads each line with a small set of rules (no AI model), and ticking an action edits its line in the notes. Dates are read from the day of the meeting, so "by Friday" does not change meaning later. A date that does not exist, such as 31 February, is left in the text.

## Run it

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

The first version, from 2025, is in `legacy/`. It was a single page with forms for sections, story points and charts. It saved the page's HTML without the ticks and typed text, so much of a meeting was lost on reload. Its JSON exports still open here, but story points, tags and priorities are not carried over.
