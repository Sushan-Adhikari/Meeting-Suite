// Two small charts: what is left on each day, and how much of each group is done.
const svg = (tag, props = {}, ...children) => { const e = document.createElementNS('http://www.w3.org/2000/svg', tag); for (const [k, v] of Object.entries(props)) e.setAttribute(k, v); e.append(...children); return e; };
const html = (tag, props = {}, ...children) => { const e = Object.assign(document.createElement(tag), props); e.append(...children); return e; };

export function burndown(days, unit, nice) {
  const W = innerWidth < 700 ? 360 : 760, H = innerWidth < 700 ? 210 : 250, L = 38, R = 60, T = 14, B = 30, top = Math.max(1, ...days.map(d => d.left));
  const step = [1, 2, 5, 10, 20, 50, 100, 200, 500, 1000].find(s => top / s <= 4) ?? top, high = Math.ceil(top / step) * step;
  const x = i => L + (W - L - R) * i / (days.length - 1), y = v => H - B - (H - T - B) * v / high, last = days.length - 1;
  const root = svg('svg', { viewBox: `0 0 ${W} ${H}`, role: 'img', 'aria-label': `${unit} left: ${days[0].left} on ${nice(days[0].day)}, ${days[last].left} on ${nice(days[last].day)}` });
  for (let v = 0; v <= high; v += step) root.append(svg('line', { x1: L, x2: W - R, y1: y(v), y2: y(v), class: v ? 'grid' : 'axis' }), svg('text', { x: L - 8, y: y(v) + 5, 'text-anchor': 'end' }, String(v)));
  for (const i of new Set(days.length > 4 ? [0, Math.round(last / 2), last] : [0, last])) root.append(svg('text', { x: x(i), y: H - 6, 'text-anchor': i === 0 ? 'start' : i === last ? 'end' : 'middle' }, nice(days[i].day)));
  root.append(svg('path', { d: days.map((d, i) => `${i ? `H${x(i)}V` : `M${x(i)} `}${y(d.left)}`).join(''), class: 'line' }), svg('circle', { cx: x(last), cy: y(days[last].left), r: 5, class: 'dot' }), svg('text', { x: x(last) + 11, y: y(days[last].left) + 5, class: 'end' }, `${days[last].left} left`));
  const at = svg('g', { class: 'at', visibility: 'hidden' }, svg('line', { y1: T, y2: H - B }), svg('circle', { r: 5 })), tip = html('p', { className: 'tip', hidden: true }), box = html('div', { className: 'plot' }, root, tip);
  root.append(at);
  box.onpointermove = e => {
    const r = root.getBoundingClientRect(), i = Math.min(last, Math.max(0, Math.round(((e.clientX - r.left) / r.width * W - L) / (W - L - R) * last)));
    at.setAttribute('visibility', 'visible'); at.setAttribute('transform', `translate(${x(i)} 0)`); at.lastChild.setAttribute('cy', y(days[i].left));
    tip.hidden = false; tip.textContent = `${nice(days[i].day)}: ${days[i].left} ${unit} left`; tip.style.left = `${x(i) / W * 100}%`; tip.dataset.side = i > last / 2 ? 'left' : 'right';
  };
  box.onpointerleave = () => { at.setAttribute('visibility', 'hidden'); tip.hidden = true; };
  return box;
}

export function share(title, groups, unit) {
  if (!groups.length) return [];
  const most = Math.max(...groups.map(g => g.total));
  return [html('h2', { textContent: title }), html('ul', { className: 'bars' }, ...groups.map(g => {
    const whole = html('i', {}, html('b'));
    whole.style.width = `${g.total / most * 100}%`; whole.firstChild.style.width = `${g.done / g.total * 100}%`;
    return html('li', {}, html('span', { textContent: g.name }), html('small', { textContent: `${g.done} of ${g.total} ${unit} done` }), whole);
  }))];
}
