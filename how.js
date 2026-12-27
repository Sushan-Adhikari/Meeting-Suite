// The page that explains the rules. It runs the same code as the app.
import { forecast, pieces, progress, readDate, readLine } from './notes.js';

const DAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const NAMES = { decision: 'decision', box: 'tick box', keyword: 'keyword', owner: 'who', tag: 'group', due: 'when', points: 'size', priority: 'how urgent' };
const el = (tag, className, ...children) => { const e = document.createElement(tag); if (className) e.className = className; e.append(...children); return e; };

export function startHow($, { today, nice }) {
  const cut = () => {
    const line = $('try').value, found = readLine(line, today());
    $('cut').replaceChildren(...pieces(line, today()).filter(p => p.text.trim()).map(p => el('span', p.kind, p.text.trim(), el('small', '', NAMES[p.kind] ?? (found ? 'what' : 'just a note')))));
    $('cut-says').textContent = !found ? 'No rule fits, so this stays a note.' : found.kind === 'decision' ? `Decision: ${found.text}`
      : `${found.owners.join(' and ') || 'Nobody yet'}: ${found.text}${found.due ? `, by ${nice(found.due)}` : ''}${found.done ? ', done' : ''}.`;
  };
  $('try').oninput = cut; cut();

  for (const id of ['from-day', 'to-day']) $(id).replaceChildren(...DAYS.map((d, i) => Object.assign(el('option', '', d), { value: i })));
  $('from-day').value = 3; $('to-day').value = 5;
  const days = () => {
    const m = +$('from-day').value, w = +$('to-day').value, n = (w - m + 7) % 7, from = `2026-02-0${m + 1}`; // 1 February 2026 was a Sunday
    const same = readDate(DAYS[w], from), really = (Date.parse(same) - Date.parse(from)) / 864e5;
    $('day-says').textContent = `(${w} − ${m} + 7) mod 7 = ${n}. ${n ? `So it is ${really} ${really === 1 ? 'day' : 'days'} after the meeting.` : 'It cannot mean today, because then you would say “today”. So the app takes 7.'}`;
  };
  $('from-day').onchange = $('to-day').onchange = days; days();

  const sprint = progress([{ date: '2026-12-01', notes: '[x 2026-12-03] @Asha a 5pt\n[x 2026-12-05] @Asha b 3pt\n[x 2026-12-08] @Sita c 8pt\n@Bibek d 5pt\n@Sita e 8pt\n@Bibek f 5pt' }], '2026-12-10'), f = forecast(sprint, sprint.done);
  $('pace-example').textContent = `For example, ${sprint.done} points in ${sprint.days.length - 1} days is a pace of ${f.pace.toFixed(1)}. With ${sprint.days.at(-1).left} left, that is ${sprint.days.at(-1).left} / ${f.pace.toFixed(1)}, so ${f.more} more days, counting the last one as a whole day.`;
}
