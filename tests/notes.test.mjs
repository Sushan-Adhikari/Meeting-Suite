import assert from 'node:assert/strict';
import { test } from 'node:test';
import { calendar, forecast, fromLegacy, pieces, progress, readDate, readLine, readNotes, summary, toggle } from '../notes.js';

const plain = { doneOn: null, points: 0, priority: null, tags: [] };
const MEETING = '2026-12-23'; // a Wednesday

test('dates are read from the day of the meeting', () => {
  const cases = { today: '2026-12-23', tomorrow: '2026-12-24', friday: '2026-12-25', Mon: '2026-12-28', wednesday: '2026-12-30', 'next week': '2026-12-30', '12 Jan': '2027-01-12', 'Jan 12th': '2027-01-12', '30 december': '2026-12-30', '2027-02-01': '2027-02-01', '29 feb': '2028-02-29' };
  for (const [words, expected] of Object.entries(cases)) assert.equal(readDate(words, MEETING), expected, words);
  for (const wrong of ['31 feb', '31 apr', '2026-13-01', '2026-02-30']) assert.equal(readDate(wrong, MEETING), null, wrong);
});

test('finds who, what and when', () => {
  assert.deepEqual(readLine('@Asha send the survey by Friday', MEETING), { kind: 'action', text: 'Send the survey', owners: ['Asha'], due: '2026-12-25', done: false, ...plain });
  assert.deepEqual(readLine('- [x] todo: book the hall', MEETING), { kind: 'action', text: 'Book the hall', owners: [], due: null, done: true, ...plain });
  assert.deepEqual(readLine('@Bibek and @सीता test the login', MEETING).owners, ['Bibek', 'सीता']);
  assert.deepEqual(readLine('Decision: launch in January', MEETING), { kind: 'decision', text: 'launch in January' });
});

test('leaves ordinary notes alone', () => {
  for (const line of ['', 'We talked about the budget', 'Write to info@example.com', 'The demo is on Friday', '- a plain bullet', '@Asha']) assert.equal(readLine(line, MEETING), null, line);
});

test('a date that does not exist stays in the text', () => {
  assert.deepEqual(readLine('@Asha pay by 31 feb', MEETING), { kind: 'action', text: 'Pay by 31 feb', owners: ['Asha'], due: null, done: false, ...plain });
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
  const m = fromLegacy({ meetingTitle: 'Sprint', meetingDate: MEETING, sections: [{ title: 'Login', notes: '', items: [{ text: 'Add reset link', checked: true, assignee: 'Hari KC', dueDate: '2027-01-05', epic: 'User login', storyPoints: 3, tags: ['🎯 MVP'], priority: 'high', notes: 'see ticket' }] }] });
  assert.deepEqual(readNotes(m).actions[0], { kind: 'action', text: 'Add reset link', owners: ['Hari'], due: '2027-01-05', done: true, line: 1, ...plain, points: 3, priority: 'high', tags: ['User-login', 'MVP'] });
});

test('finds tags, points and priority, and leaves lookalikes alone', () => {
  assert.deepEqual(readLine('@Asha reset #login (5pts) !high by Friday', MEETING), { kind: 'action', text: 'Reset', owners: ['Asha'], due: '2026-12-25', done: false, ...plain, points: 5, priority: 'high', tags: ['login'] });
  assert.equal(readLine('[ ] buy 12 points of sale, item #4, wow!', MEETING).tags.length, 0);
  assert.equal(readLine('[ ] print page 3pt', MEETING).points, 3);
  assert.equal(readLine('[ ] scale to 1024pts-wide', MEETING).points, 0);
});

test('a tick keeps its day, and unticking removes it', () => {
  const once = toggle('@Asha call', 0, '2026-12-27');
  assert.equal(once, '[x 2026-12-27] @Asha call');
  assert.equal(readLine(once, MEETING).doneOn, '2026-12-27');
  assert.equal(toggle(once, 0, '2026-12-28'), '[ ] @Asha call');
});

test('the burndown counts work from its meeting until the day it was ticked', () => {
  const p = progress([
    { date: '2026-12-01', notes: '[x 2026-12-03] @Asha a #x 5pt\n@Asha and @Bibek b 3pt\n[x] c 1pt\n[ ] unsized' },
    { date: '2026-12-03', notes: '@Bibek d #x 2pt' },
  ], '2026-12-04');
  assert.deepEqual(p.days.map(d => d.left), [8, 8, 5, 5]);
  assert.deepEqual([p.unit, p.total, p.done, p.unsized], ['points', 11, 6, 1]);
  assert.deepEqual(p.people, [{ name: 'Asha', total: 8, done: 5 }, { name: 'Bibek', total: 5, done: 0 }]);
  assert.deepEqual(p.tags, [{ name: 'x', total: 7, done: 5 }]);
  assert.equal(progress([{ date: '2026-12-01', notes: '[ ] a' }], '2026-12-01').unit, 'actions');
  assert.deepEqual(progress([], '2026-12-01').days, []);
});

test('the pieces of a line are the whole line, and each one has its rule', () => {
  const kinds = line => pieces(line, MEETING).filter(p => p.kind !== 'plain').map(p => `${p.kind}=${p.text}`);
  assert.deepEqual(kinds('@Asha call the hall by Friday #event 3pt !high'), ['owner=@Asha', 'due=by Friday', 'tag=#event', 'points=3pt', 'priority=!high']);
  assert.deepEqual(kinds('- [x 2026-12-27] @Asha and @Bibek call (5 points)'), ['box=[x 2026-12-27]', 'owner=@Asha', 'owner=@Bibek', 'points=(5 points)']);
  assert.deepEqual(kinds('todo: send it by 31 February'), ['keyword=todo:']);
  assert.deepEqual(kinds('Decision: no @names here'), ['decision=Decision:']);
  assert.deepEqual(kinds('We met by Friday #late 3pt'), []);
  for (const line of ['', '  - [ ] @Asha a #b 2 pts, by tomorrow !low.', '• @आशा फोन by today', 'agreed : yes', '[x]', '@Asha']) assert.equal(pieces(line, MEETING).map(p => p.text).join(''), line);
});

test('the forecast divides what is left by the pace', () => {
  const p = progress([{ date: '2026-12-01', notes: '[x 2026-12-03] a 6pt\n[ ] b 7pt' }], '2026-12-04');
  assert.deepEqual(forecast(p, p.done), { pace: 2, more: 4, day: '2026-12-08' });
  for (const [notes, today] of [['[ ] a', '2026-12-04'], ['[x] a', '2026-12-04'], ['[x] a\n[ ] b', '2026-12-01']]) { const q = progress([{ date: '2026-12-01', notes }], today); assert.equal(forecast(q, q.done), null); }
  assert.equal(forecast(progress([], '2026-12-04'), 0), null);
});

test('the calendar file has the open actions with a date, in the form calendars expect', () => {
  const file = calendar([{ id: 'm', title: 'Plan, part 1', date: MEETING, notes: `@Asha call; then write by 2026-12-30\n[x] @Asha old by 2026-12-30\n[ ] no date\n@आशा ${'लामो काम '.repeat(20)}by 2027-01-02` }], '20261227T000000Z');
  assert.equal(file.match(/BEGIN:VEVENT/g).length, 2);
  assert.match(file, /DTSTART;VALUE=DATE:20261230\r\nSUMMARY:Asha: Call\\; then write\r\nDESCRIPTION:From the meeting “Plan\\, part 1”\r\n/);
  for (const row of file.split('\r\n')) assert.ok(Buffer.byteLength(row) <= 75, row);
  assert.match(file.replace(/\r\n /g, ''), new RegExp(`${'लामो काम '.repeat(20).trim()}`));
  assert.equal(new Set(file.match(/UID:.*/g)).size, 2);
});
