import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fromLegacy, readDate, readLine, readNotes, summary, toggle } from '../notes.js';

const MEETING = '2026-12-23'; // a Wednesday

test('dates are read from the day of the meeting', () => {
  const cases = { today: '2026-12-23', tomorrow: '2026-12-24', friday: '2026-12-25', Mon: '2026-12-28', wednesday: '2026-12-30', 'next week': '2026-12-30', '12 Jan': '2027-01-12', 'Jan 12th': '2027-01-12', '30 december': '2026-12-30', '2027-02-01': '2027-02-01', '29 feb': '2028-02-29' };
  for (const [words, expected] of Object.entries(cases)) assert.equal(readDate(words, MEETING), expected, words);
  for (const wrong of ['31 feb', '31 apr', '2026-13-01', '2026-02-30']) assert.equal(readDate(wrong, MEETING), null, wrong);
});

test('finds who, what and when', () => {
  assert.deepEqual(readLine('@Asha send the survey by Friday', MEETING), { kind: 'action', text: 'Send the survey', owners: ['Asha'], due: '2026-12-25', done: false });
  assert.deepEqual(readLine('- [x] todo: book the hall', MEETING), { kind: 'action', text: 'Book the hall', owners: [], due: null, done: true });
  assert.deepEqual(readLine('@Bibek and @सीता test the login', MEETING).owners, ['Bibek', 'सीता']);
  assert.deepEqual(readLine('Decision: launch in January', MEETING), { kind: 'decision', text: 'launch in January' });
});

test('leaves ordinary notes alone', () => {
  for (const line of ['', 'We talked about the budget', 'Write to info@example.com', 'The demo is on Friday', '- a plain bullet', '@Asha']) assert.equal(readLine(line, MEETING), null, line);
});

test('a date that does not exist stays in the text', () => {
  assert.deepEqual(readLine('@Asha pay by 31 feb', MEETING), { kind: 'action', text: 'Pay by 31 feb', owners: ['Asha'], due: null, done: false });
});

test('ticking changes only its own line and can be undone', () => {
  const notes = 'Intro\n  - @Asha call the venue\n[ ] pay';
  const once = toggle(notes, 1);
  assert.equal(once, 'Intro\n  - [x] @Asha call the venue\n[ ] pay');
  assert.equal(readNotes({ notes: once, date: MEETING }).actions[0].done, true);
  assert.equal(readNotes({ notes: toggle(once, 1), date: MEETING }).actions[0].done, false);
});

test('the summary lists decisions and actions first', () => {
  const s = summary({ title: 'Launch', date: MEETING, people: 'Asha', notes: 'Agreed: go\n@Asha tell the team by tomorrow' });
  assert.match(s, /## Decisions\n\n- go\n\n## Actions\n\n- \[ \] \*\*Asha:\*\* Tell the team \(by 2026-12-24\)/);
});

test('opens files from the old version', () => {
  const m = fromLegacy({ meetingTitle: 'Sprint', meetingDate: MEETING, sections: [{ title: 'Login', notes: '', items: [{ text: 'Add reset link', checked: true, assignee: 'Hari KC', dueDate: '2027-01-05', notes: 'see ticket' }] }] });
  assert.deepEqual(readNotes(m).actions[0], { kind: 'action', text: 'Add reset link', owners: ['Hari'], due: '2027-01-05', done: true, line: 1 });
});
