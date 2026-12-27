import { burndown, share } from './charts.js';
import { startHow } from './how.js';
import { calendar, forecast, fromLegacy, progress, readNotes, summary, toggle } from './notes.js';

const $ = id => document.getElementById(id), KEY = 'meetingSuite.v2';
const today = () => { const d = new Date(); return new Date(d - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10); };
const nice = d => new Date(`${d}T00:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
const el = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };
const make = m => ({ id: crypto.randomUUID(), title: '', date: today(), people: '', notes: '', ...m });

const TEMPLATES = {
  blank: { title: '', notes: '' },
  standup: { title: 'Stand-up', notes: 'Done since last time\n\nDoing next\n\nBlocked\n' },
  planning: { title: 'Planning', notes: 'Goal\n\nWork to do\n[ ] \n\nRisks\n' },
  requirements: { title: 'Requirements', notes: 'What it is for\n\nWho uses it\n\nWhat it has to do\n[ ] \n\nSpeed, security and other systems\n\nOpen questions\n' },
  ideas: { title: 'Ideas', notes: 'The problem\n\nIdeas\n\nFor and against\n\nNext steps\n[ ] \n' },
  retro: { title: 'Retrospective', notes: 'What went well\n\nWhat did not\n\nWhat we will change\nDecision: \n' },
};
const ago = n => { const d = new Date(`${today()}T00:00:00Z`); return new Date(d - n * 864e5).toISOString().slice(0, 10); };
const SPRINT = () => ({ title: 'Example: app sprint', date: ago(9), people: 'Asha, Bibek, Sita', notes: `Goal: people can log in and see their classes.\nDecision: no dark mode in this sprint\n\n[x ${ago(7)}] @Asha registration form #login 5pt\n[x ${ago(5)}] @Asha log in and out #login 3pt !high\n@Bibek password reset #login 5pt by ${ago(1)}\n[x ${ago(2)}] @Sita dashboard layout #dashboard 8pt\n@Sita class timetable #dashboard 8pt !high by ${ago(-3)}\n@Bibek live updates #dashboard 5pt !low` });
const EXAMPLE = { title: 'Example: college event planning', people: 'Asha, Bibek, Sita', notes: 'Hall is free on both Saturdays. The bigger one costs more but has a projector.\nDecision: book the big hall\n\n@Asha call the hall and pay the deposit by tomorrow\n@Bibek and @Sita design the poster by Friday\n[x] @Sita ask last year\'s team for their budget\n\nWe still need two more volunteers for the front desk.\ntodo: post in the student group by next week' };

let state = load(), lastDeleted = null, toastTimer;

function load() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY));
    if (saved?.meetings?.length) return saved;
  } catch { /* fall through and start fresh */ }
  const meetings = [make(EXAMPLE), make(SPRINT())], old = legacyFromStorage();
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
  const details = [a.owners.join(', '), a.points && `${a.points} ${a.points === 1 ? 'point' : 'points'}`, ...a.tags.map(t => `#${t}`), a.priority === 'low' && 'low priority', showMeeting && meeting.title].filter(Boolean).join(', ');
  const small = el('small', {}, ...(a.priority === 'high' && !a.done ? [el('b', { textContent: 'High priority' }), details || a.due ? ', ' : ''] : []), details, details && a.due ? ', ' : '');
  if (a.due) small.append(late ? el('b', { textContent: `was due ${nice(a.due)}` }) : `by ${nice(a.due)}`);
  const box = el('input', { type: 'checkbox', checked: a.done, onchange: () => { meeting.notes = toggle(meeting.notes, a.line, today()); store(); render(); } });
  return el('li', { className: a.done ? 'done' : '' }, el('label', { style: 'display:contents' }, box, el('div', {}, el('span', { textContent: a.text }), small)));
}

function renderFound() {
  const m = current(), { actions, decisions } = readNotes(m);
  $('actions').replaceChildren(...(actions.length ? actions.map(a => actionRow(m, a)) : [el('li', { className: 'plain', textContent: 'None yet. Try “@Asha send the slides by Friday”.' })]));
  $('decisions').replaceChildren(...(decisions.length ? decisions.map(d => el('li', { textContent: d.text })) : [el('li', { className: 'plain', textContent: 'None yet.' })]));
}
function renderList() {
  const words = $('search').value.trim().toLowerCase(), has = text => text.toLowerCase().includes(words);
  const shown = state.meetings.filter(m => has(`${m.title}\n${m.people}\n${m.notes}`));
  $('list').replaceChildren(...(shown.length ? [] : [el('li', { className: 'plain', textContent: 'No meeting mentions that.' })]), ...shown.sort((a, b) => b.date.localeCompare(a.date)).map(m => {
    const line = words && m.notes.split('\n').find(has);
    const left = readNotes(m).actions.filter(a => !a.done).length;
    const b = el('button', { onclick: () => { state.current = m.id; store(); render(); } }, m.title || 'Untitled', el('small', { textContent: line || `${m.date ? nice(m.date) : 'No date'}${left ? `, ${left} to do` : ''}` }));
    b.setAttribute('aria-current', m.id === current().id);
    return el('li', {}, b);
  }));
}
const URGENT = { high: 0, medium: 1, low: 2 };
function renderOpen() {
  const people = new Map();
  $('calendar').hidden = !state.meetings.some(m => readNotes(m).actions.some(a => a.due && !a.done));
  for (const m of state.meetings) for (const a of readNotes(m).actions) if (!a.done) for (const who of a.owners.length ? a.owners : ['Nobody yet']) people.set(who, [...(people.get(who) ?? []), [m, a]]);
  $('open-actions').replaceChildren(...(people.size ? [...people].sort(([a], [b]) => (a === 'Nobody yet') - (b === 'Nobody yet') || a.localeCompare(b)).flatMap(([who, rows]) => [
    el('h2', { textContent: who }), el('ul', {}, ...rows.sort(([, a], [, b]) => (a.due ?? '9').localeCompare(b.due ?? '9') || URGENT[a.priority ?? 'medium'] - URGENT[b.priority ?? 'medium']).map(([m, a]) => actionRow(m, a, true))),
  ]) : [el('p', { textContent: 'Nothing left to do.' })]));
}
let scope = 'all';
function renderProgress() {
  if (!state.meetings.some(m => m.id === scope)) scope = 'all';
  $('scope').replaceChildren(el('option', { value: 'all', textContent: 'all meetings' }), ...state.meetings.map(m => el('option', { value: m.id, textContent: m.title || 'Untitled' })));
  $('scope').value = scope;
  const p = progress(state.meetings.filter(m => scope === 'all' || m.id === scope), today());
  $('sofar').textContent = p.total ? `${p.done} of ${p.total} ${p.unit} done.${p.unsized ? ` ${p.unsized} ${p.unsized === 1 ? 'action has' : 'actions have'} no points and ${p.unsized === 1 ? 'is' : 'are'} not counted.` : ''}` : 'There are no actions here yet.';
  const f = forecast(p, p.done);
  $('pace').textContent = f ? `So far that is ${+f.pace.toFixed(1)} ${p.unit} a day. At this pace the rest takes ${f.more} more ${f.more === 1 ? 'day' : 'days'}, until ${nice(f.day)}.` : '';
  $('burndown').hidden = p.days.length < 2 || !p.total;
  $('burnTitle').textContent = `${p.unit === 'points' ? 'Points' : 'Actions'} left on each day`;
  if (!$('burndown').hidden) $('burnChart').replaceChildren(burndown(p.days, p.unit, nice));
  $('byPeople').replaceChildren(...share('By person', p.people, p.unit));
  $('byTags').replaceChildren(...share('By tag', p.tags.map(t => ({ ...t, name: `#${t.name}` })), p.unit));
}
function render() {
  const m = current();
  for (const f of ['title', 'date', 'people', 'notes']) if ($(f).value !== m[f]) $(f).value = m[f];
  renderList(); renderFound(); renderOpen(); renderProgress();
}

for (const f of ['title', 'date', 'people', 'notes']) $(f).addEventListener('input', () => { current()[f] = $(f).value; store(); renderList(); renderFound(); renderOpen(); renderProgress(); });
function view(name) {
  for (const [v, button] of [['meetingView', 'showMeeting'], ['openView', 'showOpen'], ['progressView', 'showProgress'], ['howView', 'showHow']]) { $(v).hidden = v !== name; $(button).setAttribute('aria-pressed', v === name); }
}
$('showMeeting').onclick = () => view('meetingView');
$('showOpen').onclick = () => view('openView');
$('showProgress').onclick = () => view('progressView');
$('showHow').onclick = () => view('howView');
const fromAddress = () => { if (location.hash === '#how') view('howView'); };
addEventListener('hashchange', fromAddress);
$('calendar').onclick = () => download(calendar(state.meetings, new Date().toISOString().replace(/[-:]|\.\d+/g, '')), 'text/calendar', 'meeting-dates.ics');
$('search').oninput = renderList;
$('scope').onchange = () => { scope = $('scope').value; renderProgress(); };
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
function download(text, type, name) { const a = el('a', { href: URL.createObjectURL(new Blob([text], { type })), download: name }); a.click(); URL.revokeObjectURL(a.href); }
$('save').onclick = () => download(JSON.stringify(state, null, 1), 'application/json', `meetings-${today()}.json`);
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
render(); startHow($, { today, nice }); fromAddress();
addEventListener('resize', renderProgress);
