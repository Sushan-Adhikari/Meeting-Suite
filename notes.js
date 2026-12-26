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

const LINE = /^(\s*(?:[-*•]\s+)?)(?:\[([ xX]?)\]\s*)?(.*)$/;

export function readLine(line, date) {
  const [, , box, rest] = line.match(LINE);
  const decision = rest.match(/^(?:decision|decided|agreed)\s*:\s*(.+)/i);
  if (decision) return { kind: 'decision', text: decision[1].trim() };
  const keyword = rest.match(/^(?:todo|to do|action)\s*:\s*/i);
  const owners = [...rest.matchAll(/(?<=^|[\s(,])@([\p{L}][\p{L}\p{M}\p{N}_-]*)/gu)].map(m => m[1]);
  if (box === undefined && !keyword && !owners.length) return null;
  let text = keyword ? rest.slice(keyword[0].length) : rest;
  const found = text.match(DUE), due = found ? readDate(found[1], date) : null;
  if (due) text = text.replace(found[0], '');
  text = text.replace(/(?<=^|[\s(,])@[\p{L}][\p{L}\p{M}\p{N}_-]*/gu, '').replace(/^[\s,:]+(?:and\s+)?/, '').replace(/\s+/g, ' ').replace(/\s+([.,])/g, '$1').trim();
  if (!text) return null;
  return { kind: 'action', text: text[0].toUpperCase() + text.slice(1), owners, due, done: /x/i.test(box ?? '') };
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

/** Ticks or unticks one line, changing nothing else in the notes. */
export function toggle(notes, index) {
  const lines = notes.split('\n'), [, start, box, rest] = lines[index].match(LINE);
  lines[index] = `${start}[${/x/i.test(box ?? '') ? ' ' : 'x'}] ${rest}`;
  return lines.join('\n');
}

export function summary(meeting) {
  const { actions, decisions } = readNotes(meeting), out = [`# ${meeting.title || 'Meeting'}`, '', [meeting.date, meeting.people].filter(Boolean).join(', ')];
  if (decisions.length) out.push('', '## Decisions', '', ...decisions.map(d => `- ${d.text}`));
  if (actions.length) out.push('', '## Actions', '', ...actions.map(a => `- [${a.done ? 'x' : ' '}] ${a.owners.length ? `**${a.owners.join(', ')}:** ` : ''}${a.text}${a.due ? ` (by ${a.due})` : ''}`));
  if (meeting.notes.trim()) out.push('', '## Notes', '', meeting.notes.trim());
  return out.join('\n') + '\n';
}

/** Reads a file saved by the 2025 version of the app. */
export function fromLegacy(old) {
  const notes = (old.sections ?? []).map(s => [
    s.title, s.notes,
    ...(s.items ?? []).map(i => {
      const who = (i.assignee ?? '').trim().split(/\s+/)[0].replace(/[^\p{L}\p{M}\p{N}_-]/gu, '');
      return `[${i.checked ? 'x' : ' '}] ${who ? `@${who} ` : ''}${i.text}${i.dueDate ? ` by ${i.dueDate}` : ''}${i.notes ? `\n  ${i.notes.replace(/\n/g, '\n  ')}` : ''}`;
    }),
  ].filter(Boolean).join('\n')).join('\n\n');
  return { title: old.meetingTitle ?? '', date: old.meetingDate || iso(Date.now()), people: old.meetingAttendees ?? '', notes };
}
