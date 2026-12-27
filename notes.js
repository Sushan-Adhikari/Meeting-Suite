// Finds actions and decisions in plain meeting notes. The notes stay the only copy of the data.

const DAY = 86400000;
const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const day = '(?:sun|mon|tues?|wed(?:nes)?|thu(?:rs)?|fri|sat(?:ur)?)(?:day)?';
const month = '(?:jan|feb|mar|apr|may|jun|jul|aug|sept?|oct|nov|dec)[a-z]*';
const DUE = new RegExp(`\\s*\\b(?:by|due|before|on)\\s+(\\d{4}-\\d{2}-\\d{2}|today|tomorrow|next week|(?:next )?${day}|\\d{1,2}(?:st|nd|rd|th)?\\s+${month}|${month}\\s+\\d{1,2}(?:st|nd|rd|th)?)(?![\\w-])`, 'i');

const iso = t => new Date(t).toISOString().slice(0, 10);

/** "friday" or "12 Jan", read from the date of the meeting. Returns YYYY-MM-DD, or null for a date that does not exist. */
export function readDate(words, from) {
  const w = words.toLowerCase().trim(), base = Date.parse(`${from}T00:00:00Z`);
  if (Number.isNaN(base)) return null;
  if (/^\d{4}-/.test(w)) { const t = Date.parse(`${w}T00:00:00Z`); return Number.isNaN(t) || iso(t) !== w ? null : w; }
  if (w === 'today') return iso(base);
  if (w === 'tomorrow') return iso(base + DAY);
  if (w === 'next week') return iso(base + 7 * DAY);
  const m = MONTHS.findIndex(x => new RegExp(`\\b${x}`).test(w)), d = w.match(/\d+/);
  if (m >= 0 && d) {
    // a day and month without a year means the next one after the meeting
    for (let y = new Date(base).getUTCFullYear(), n = 0; n < 5; y++, n++) {
      const t = Date.UTC(y, m, +d[0]);
      if (new Date(t).getUTCMonth() === m && t >= base) return iso(t);
      if (+d[0] > 31 || (m !== 1 && new Date(t).getUTCMonth() !== m)) return null;
    }
    return null;
  }
  const target = WEEKDAYS.findIndex(x => x.startsWith(w.replace('next ', '').slice(0, 3)));
  if (target < 0) return null;
  return iso(base + ((target - new Date(base).getUTCDay() + 7) % 7 || 7) * DAY);
}

// "[x 2026-12-27]" also keeps the day an action was ticked
const LINE = /^(\s*(?:[-*•]\s+)?)(?:\[([ xX]?)(?:\s+(\d{4}-\d{2}-\d{2}))?\]\s*)?(.*)$/;
const TAG = /(?<=^|[\s(,])#([\p{L}][\p{L}\p{M}\p{N}_-]*)/gu;
const POINTS = /\s*(?:\((\d{1,3}) ?(?:pts?|points?)\)|(?<=^|\s)(\d{1,3}) ?(?:pts?|points?)(?![\w-]))/i;
const PRIORITY = /(?<=^|\s)!(high|medium|low)(?![\w-])/i;

export function readLine(line, date) {
  const [, , box, ticked, rest] = line.match(LINE);
  const decision = rest.match(/^(?:decision|decided|agreed)\s*:\s*(.+)/i);
  if (decision) return { kind: 'decision', text: decision[1].trim() };
  const keyword = rest.match(/^(?:todo|to do|action)\s*:\s*/i);
  const owners = [...rest.matchAll(/(?<=^|[\s(,])@([\p{L}][\p{L}\p{M}\p{N}_-]*)/gu)].map(m => m[1]);
  if (box === undefined && !keyword && !owners.length) return null;
  let text = keyword ? rest.slice(keyword[0].length) : rest;
  const found = text.match(DUE), due = found ? readDate(found[1], date) : null;
  if (due) text = text.replace(found[0], '');
  const points = text.match(POINTS), priority = text.match(PRIORITY)?.[1].toLowerCase() ?? null, tags = [...text.matchAll(TAG)].map(m => m[1]);
  text = text.replace(POINTS, '').replace(PRIORITY, '').replace(TAG, '');
  text = text.replace(/(?<=^|[\s(,])@[\p{L}][\p{L}\p{M}\p{N}_-]*/gu, '').replace(/^[\s,:]+(?:and\s+)?/, '').replace(/\s+/g, ' ').replace(/\s+([.,])/g, '$1').trim();
  if (!text) return null;
  const done = /x/i.test(box ?? '');
  return { kind: 'action', text: text[0].toUpperCase() + text.slice(1), owners, due, done, doneOn: (done && ticked) || null, points: points ? +(points[1] ?? points[2]) : 0, priority, tags };
}

/** Cuts a line into its parts, for the page that explains the rules. Together they are the line again. */
export function pieces(line, date) {
  const found = readLine(line, date), parts = [];
  if (!found) return [{ text: line, kind: 'plain' }];
  const [, start, , , rest] = line.match(LINE), body = line.length - rest.length, mark = (m, kind, from = body) => {
    if (!m) return;
    const space = m[0].length - m[0].trimStart().length;
    parts.push({ from: from + m.index + space, to: from + m.index + m[0].length, kind });
  };
  if (found.kind === 'decision') mark(rest.match(/^\w+\s*:/), 'decision');
  else {
    if (body > start.length) mark(line.slice(start.length, body).trimEnd().match(/.+/), 'box', start.length);
    mark(rest.match(/^(?:todo|to do|action)\s*:/i), 'keyword');
    for (const m of rest.matchAll(/(?<=^|[\s(,])@[\p{L}][\p{L}\p{M}\p{N}_-]*/gu)) mark(m, 'owner');
    for (const m of rest.matchAll(TAG)) mark(m, 'tag');
    if (found.due) mark(rest.match(DUE), 'due');
    if (found.points) mark(rest.match(POINTS), 'points');
    if (found.priority) mark(rest.match(PRIORITY), 'priority');
  }
  parts.sort((a, b) => a.from - b.from);
  const all = []; let at = 0;
  for (const p of parts) { if (p.from > at) all.push({ text: line.slice(at, p.from), kind: 'plain' }); all.push({ text: line.slice(p.from, p.to), kind: p.kind }); at = p.to; }
  if (at < line.length) all.push({ text: line.slice(at), kind: 'plain' });
  return all;
}

export function readNotes(meeting) {
  const actions = [], decisions = [];
  meeting.notes.split('\n').forEach((line, index) => {
    const found = readLine(line, meeting.date);
    if (found?.kind === 'action') actions.push({ ...found, line: index });
    if (found?.kind === 'decision') decisions.push({ ...found, line: index });
  });
  return { actions, decisions };
}

/** Ticks or unticks one line, changing nothing else in the notes. A tick also notes the day. */
export function toggle(notes, index, day) {
  const lines = notes.split('\n'), [, start, box, , rest] = lines[index].match(LINE);
  lines[index] = `${start}[${/x/i.test(box ?? '') ? ' ' : day ? `x ${day}` : 'x'}] ${rest}`;
  return lines.join('\n');
}

/** How much is left on each day, and how much of the work each person and tag has done. Counts points if there are any, otherwise actions. */
export function progress(meetings, today) {
  const all = meetings.flatMap(m => readNotes(m).actions.map(a => ({ ...a, from: m.date })));
  const unit = all.some(a => a.points) ? 'points' : 'actions', size = a => (unit === 'points' ? a.points : 1);
  const sum = list => list.reduce((n, a) => n + size(a), 0);
  const group = names => {
    const groups = new Map();
    for (const a of all) for (const name of names(a)) groups.set(name, [...(groups.get(name) ?? []), a]);
    return [...groups].map(([name, list]) => ({ name, total: sum(list), done: sum(list.filter(a => a.done)) })).filter(g => g.total).sort((a, b) => b.total - a.total || a.name.localeCompare(b.name));
  };
  // Work arrives on the day of its meeting. A tick without a day counts from then too.
  const end = a => (a.doneOn && a.doneOn > a.from ? a.doneOn : a.from), days = [];
  const dated = all.filter(a => a.from), first = dated.map(a => a.from).sort()[0];
  if (first) {
    const last = [today, ...dated.map(a => a.from), ...dated.filter(a => a.done).map(end)].sort().at(-1);
    for (let t = Date.parse(first); t <= Date.parse(last); t += DAY) {
      const d = iso(t);
      days.push({ day: d, left: sum(dated.filter(a => a.from <= d && !(a.done && end(a) <= d))) });
    }
  }
  return { unit, total: sum(all), done: sum(all.filter(a => a.done)), unsized: unit === 'points' ? all.filter(a => !a.points).length : 0, days, people: group(a => a.owners), tags: group(a => a.tags) };
}

/** If the rest goes as fast as the work so far, when is it done? Null while there is nothing to go by. */
export function forecast({ days }, done) {
  const passed = days.length - 1, left = days.at(-1)?.left;
  if (passed < 1 || !done || !left) return null;
  const pace = done / passed, more = Math.ceil(left / pace - 1e-9);
  return { pace, more, day: iso(Date.parse(days.at(-1).day) + more * DAY) };
}

/** The open actions that have a date, as a file that calendar programs can open. */
export function calendar(meetings, stamp) {
  const clean = t => t.replace(/[\\;,]/g, '\\$&').replace(/\r?\n/g, '\\n'), bytes = new TextEncoder();
  const fold = line => { // the format allows 75 bytes in a line, and a space continues it
    const rows = ['']; let used = 0;
    for (const c of line) { const n = bytes.encode(c).length; if (used + n > 74) { rows.push(' '); used = 1; } rows[rows.length - 1] += c; used += n; }
    return rows.join('\r\n');
  };
  const events = meetings.flatMap(m => readNotes(m).actions.filter(a => a.due && !a.done).map(a => [
    'BEGIN:VEVENT', `UID:${m.id}-${[...a.text + a.owners].reduce((h, c) => (h * 31 + c.codePointAt(0)) >>> 0, 7)}@meeting-suite`, `DTSTAMP:${stamp}`, `DTSTART;VALUE=DATE:${a.due.replaceAll('-', '')}`,
    `SUMMARY:${clean(`${a.owners.length ? `${a.owners.join(', ')}: ` : ''}${a.text}`)}`, ...(m.title ? [`DESCRIPTION:${clean(`From the meeting “${m.title}”`)}`] : []), 'END:VEVENT']));
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Meeting Suite//EN', ...events.flat(), 'END:VCALENDAR'].map(fold).join('\r\n') + '\r\n';
}

export function summary(meeting) {
  const { actions, decisions } = readNotes(meeting), out = [`# ${meeting.title || 'Meeting'}`, '', [meeting.date, meeting.people].filter(Boolean).join(', ')];
  if (decisions.length) out.push('', '## Decisions', '', ...decisions.map(d => `- ${d.text}`));
  if (actions.length) out.push('', '## Actions', '', ...actions.map(a => `- [${a.done ? 'x' : ' '}] ${a.owners.length ? `**${a.owners.join(', ')}:** ` : ''}${a.text}${[a.due && `by ${a.due}`, a.points && `${a.points} points`, a.priority && `${a.priority} priority`].filter(Boolean).map((x, i) => (i ? `, ${x}` : ` (${x}`)).join('')}${a.due || a.points || a.priority ? ')' : ''}`));
  if (meeting.notes.trim()) out.push('', '## Notes', '', meeting.notes.trim());
  return out.join('\n') + '\n';
}

/** Reads a file saved by the 2025 version of the app. */
export function fromLegacy(old) {
  const tag = t => (t ?? '').replace(/[^\p{L}\p{M}\p{N}]+/gu, '-').replace(/^[-\d]+|-+$/g, '');
  const notes = (old.sections ?? []).map(s => [
    s.title, s.notes,
    ...(s.items ?? []).map(i => {
      const who = (i.assignee ?? '').trim().split(/\s+/)[0].replace(/[^\p{L}\p{M}\p{N}_-]/gu, '');
      return `[${i.checked ? 'x' : ' '}] ${who ? `@${who} ` : ''}${i.text}${[...new Set([i.epic, ...(i.tags ?? [])].map(tag))].filter(Boolean).map(t => ` #${t}`).join('')}${i.storyPoints && !POINTS.test(i.text) ? ` ${i.storyPoints}pt` : ''}${/^(high|medium|low)$/.test(i.priority) ? ` !${i.priority}` : ''}${i.dueDate ? ` by ${i.dueDate}` : ''}${i.notes ? `\n  ${i.notes.replace(/\n/g, '\n  ')}` : ''}`;
    }),
  ].filter(Boolean).join('\n')).join('\n\n');
  return { title: old.meetingTitle ?? '', date: old.meetingDate || iso(Date.now()), people: old.meetingAttendees ?? '', notes };
}
