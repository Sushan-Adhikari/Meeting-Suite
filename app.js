import { fromLegacy, readNotes, summary, toggle } from './notes.js';

const $ = id => document.getElementById(id), KEY = 'meetingSuite.v2';
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const nice = d => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const make = m => ({ id: crypto.randomUUID(), title: '', date: today(), people: '', notes: '', ...m });

const TEMPLATES = {
  blank: { title: '', notes: '' },
  standup: { title: 'Stand-up', notes: 'Done since last time\n\nDoing next\n\nBlocked\n' },
  planning: { title: 'Planning', notes: 'Goal\n\nWork to do\n[ ] \n\nRisks\n' },
  retro: { title: 'Retrospective', notes: 'What went well\n\nWhat did not\n\nWhat we will change\nDecision: \n' },
};
const EXAMPLE = { title: 'Example: college event planning', people: 'Asha, Bibek, Sita', notes: 'Hall is free on both Saturdays. The bigger one costs more but has a projector.\nDecision: book the big hall\n\n@Asha call the hall and pay the deposit by tomorrow\n@Bibek and @Sita design the poster by Friday\n[x] @Sita ask last year\'s team for their budget\n\nWe still need two more volunteers for the front desk.\ntodo: post in the student group by next week' };

let state = load(), lastDeleted = null, toastTimer;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.meetings?.length) return saved;
  } catch { /* fall through and start fresh */ }
  const meetings = [make(EXAMPLE)], old = legacyFromStorage();
  if (old) meetings.unshift(make(old));
  return { meetings, current: meetings[0].id };
}

// The 2025 version kept its page's HTML in storage. Read what it holds, and leave the original in place.
function legacyFromStorage() {
  try {
    const old = JSON.parse(localStorage.getItem('meetingSuiteData'));
    if (!old?.content) return null;
    const page = new DOMParser().parseFromString(old.content, 'text/html');
    const sections = [...page.querySelectorAll('.section')].map(s => ({
      title: s.querySelector('.section-title input')?.getAttribute('value') ?? '',
      items: [...s.querySelectorAll('.item-text input')].map(i => ({ text: i.getAttribute('value') ?? '' })).filter(i => i.text),
    }));
    return sections.length ? fromLegacy({ ...old, sections }) : null;
  } catch { return null; }
}

const current = () => state.meetings.find(m => m.id === state.current) ?? state.meetings[0];
function store() {
  try { localStorage.setItem(KEY, JSON.stringify(state)); }
  catch { say('This browser is not saving your notes. Use “Save a backup”.'); }
}
function say(text, undo) {
  clearTimeout(toastTimer);
  $('toast').replaceChildren(text, ...(undo ? [el('button', { className: 'undo', textContent: 'Undo', onclick: undo })] : []));
  $('toast').hidden = false;
  toastTimer = setTimeout(() => { $('toast').hidden = true; }, undo ? 8000 : 3000);
}

function actionRow(meeting, a, showMeeting) {
  const late = a.due && !a.done && a.due < today();
  const details = [a.owners.join(', '), showMeeting && meeting.title].filter(Boolean).join(', ');
  const small = el('small', {}, details, details && a.due ? ', ' : '');
  if (a.due) small.append(late ? el('b', { textContent: `was due ${nice(a.due)}` }) : `by ${nice(a.due)}`);
  const box = el('input', { type: 'checkbox', checked: a.done, onchange: () => { meeting.notes = toggle(meeting.notes, a.line); store(); render(); } });
  return el('li', { className: a.done ? 'done' : '' }, el('label', { style: 'display:contents' }, box, el('div', {}, el('span', { textContent: a.text }), small)));
}

function renderFound() {
  const m = current(), { actions, decisions } = readNotes(m);
  $('actions').replaceChildren(...(actions.length ? actions.map(a => actionRow(m, a)) : [el('li', { className: 'plain', textContent: 'None yet. Try “@Asha send the slides by Friday”.' })]));
  $('decisions').replaceChildren(...(decisions.length ? decisions.map(d => el('li', { textContent: d.text })) : [el('li', { className: 'plain', textContent: 'None yet.' })]));
}
function renderList() {
  $('list').replaceChildren(...[...state.meetings].sort((a, b) => b.date.localeCompare(a.date)).map(m => {
    const left = readNotes(m).actions.filter(a => !a.done).length;
    const b = el('button', { onclick: () => { state.current = m.id; store(); render(); } }, m.title || 'Untitled', el('small', { textContent: `${m.date ? nice(m.date) : 'No date'}${left ? `, ${left} to do` : ''}` }));
    b.setAttribute('aria-current', m.id === current().id);
    return el('li', {}, b);
  }));
}
function renderOpen() {
  const people = new Map();
  for (const m of state.meetings) for (const a of readNotes(m).actions) if (!a.done) for (const who of a.owners.length ? a.owners : ['Nobody yet']) people.set(who, [...(people.get(who) ?? []), [m, a]]);
  $('open-actions').replaceChildren(...(people.size ? [...people].sort(([a], [b]) => (a === 'Nobody yet') - (b === 'Nobody yet') || a.localeCompare(b)).flatMap(([who, rows]) => [
    el('h2', { textContent: who }), el('ul', {}, ...rows.sort(([, a], [, b]) => (a.due ?? '9').localeCompare(b.due ?? '9')).map(([m, a]) => actionRow(m, a, true))),
  ]) : [el('p', { textContent: 'Nothing left to do.' })]));
}
function render() {
  const m = current();
  for (const f of ['title', 'date', 'people', 'notes']) if ($(f).value !== m[f]) $(f).value = m[f];
  renderList(); renderFound(); renderOpen();
}

for (const f of ['title', 'date', 'people', 'notes']) $(f).addEventListener('input', () => { current()[f] = $(f).value; store(); renderList(); renderFound(); renderOpen(); });
function view(open) {
  $('meetingView').hidden = open; $('openView').hidden = !open;
  $('showOpen').setAttribute('aria-pressed', open); $('showMeeting').setAttribute('aria-pressed', !open);
}
$('showMeeting').onclick = () => view(false);
$('showOpen').onclick = () => view(true);
$('add').onclick = () => { const m = make(TEMPLATES[$('template').value]); state.meetings.push(m); state.current = m.id; store(); render(); $(m.title ? 'notes' : 'title').focus(); };
$('remove').onclick = () => {
  lastDeleted = current();
  state.meetings = state.meetings.filter(m => m !== lastDeleted);
  if (!state.meetings.length) state.meetings.push(make());
  state.current = state.meetings[0].id; store(); render();
  say('Meeting deleted.', () => { state.meetings.push(lastDeleted); state.current = lastDeleted.id; store(); render(); $('toast').hidden = true; });
};
$('copy').onclick = async () => { try { await navigator.clipboard.writeText(summary(current())); say('Summary copied.'); } catch { say('The browser blocked copying. Use “Print or save as PDF”.'); } };
$('print').onclick = () => { $('notes').style.height = `${$('notes').scrollHeight}px`; print(); $('notes').style.height = ''; };
$('save').onclick = () => { const a = el('a', { href: URL.createObjectURL(new Blob([JSON.stringify(state, null, 1)], { type: 'application/json' })), download: `meetings-${today()}.json` }); a.click(); URL.revokeObjectURL(a.href); };
$('open').onclick = () => $('file').click();
$('file').onchange = async () => {
  try {
    const data = JSON.parse(await $('file').files[0].text());
    const incoming = Array.isArray(data.meetings) ? data.meetings : Array.isArray(data.sections) ? [fromLegacy(data)] : null;
    if (!incoming?.length) throw new Error('format');
    const text = v => (typeof v === 'string' ? v : '');
    const added = incoming.map(m => make({ title: text(m.title), date: text(m.date) || today(), people: text(m.people), notes: text(m.notes) }));
    state.meetings.push(...added); state.current = added[0].id; store(); render(); say(`${added.length} ${added.length === 1 ? 'meeting' : 'meetings'} added.`);
  } catch { say('That file is not a Meeting Suite backup.'); }
  $('file').value = '';
};
render();
