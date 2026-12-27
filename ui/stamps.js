// Экран «Марки»: доска 5×5 и линии.
import { board } from '../logic/board.js';
import { goalName } from '../logic/today.js';
import { art, cols, h } from './dom.js';
import { capital, dayMonth, number, plural } from './text.js';

const LOOKS = { idle: 'не начата', going: 'в пути', ready: 'готова к гашению', stamped: 'погашена', released: 'отпущена' };
const shortDate = (day) => `${day.slice(8)}.${day.slice(5, 7)}`;

export const postmark = (date, extra = '') => h('span', { class: `cancel ${extra}`, 'aria-hidden': 'true' }, h('span', {}, shortDate(date)));

export function barFill(share) {
  const fill = h('i');
  fill.style.width = `${Math.min(100, Math.round(share * 100))}%`;
  return h('span', { class: 'bar' }, fill);
}

// Марка: картинка, число, кружок состояния и полоса прогресса.
export function stampView({ goal, state, stamp, look }, { hit = false } = {}) {
  return [
    h('span', { class: 'pic' }, art(goal), stamp && postmark(stamp.date, hit ? 'hit' : '')),
    h('span', { class: 'line' }, h('span', { class: 'num' }, goal.stamp?.number ?? number(goal.target ?? 1)), h('span', { class: 'mark', 'aria-hidden': 'true' })),
    barFill(state.fraction),
  ];
}

function cell(ctx, item) {
  const { goal, state, stamp, look } = item;
  const label = `${capital(goalName(goal))}. ${capital(LOOKS[look])}${stamp ? ` ${dayMonth(stamp.date)}` : `, ${Math.round(state.fraction * 100)}%`}`;
  return h('button', { type: 'button', class: `stamp cell ${look}`, id: `stamp-${goal.id}`, 'aria-label': label, onclick: () => ctx.openGoal(goal.id) }, stampView(item));
}

export function stampsScreen(ctx) {
  const { doc, today } = ctx;
  const b = board(doc, today);
  const done = b.stamps.filter((s) => s.look === 'stamped').length;
  const ready = b.stamps.filter((s) => s.look === 'ready').length;
  const complete = b.lines.filter((l) => l.complete).length;
  const names = new Map(doc.goals.map((g) => [g.id, goalName(g)]));
  const rowState = (l) => (l.complete ? 'собрана' : l.blocked ? 'есть отпущенная цель' : `осталось ${l.left.length}`);
  return h('main', { class: 'page board-page' }, cols('board-cols', [
    h('header', { class: 'board-head' }, h('h1', {}, String(doc.year ?? 'Марки')),
      h('p', {}, `Погашено ${done} из ${b.stamps.length}`, ready > 0 && h('br'), ready > 0 && `Готово к гашению: ${ready}`)),
    h('div', { class: 'spheres', 'aria-hidden': 'true' }, doc.spheres.map((s) => h('span', {}, s.name))),
    h('div', { class: 'board' }, b.stamps.map((s) => cell(ctx, s))),
  ], [
    h('div', { class: 'legend', 'aria-hidden': 'true' }, ['going', 'ready', 'stamped'].map((l) => h('span', { class: l }, h('span', { class: 'mark' }), LOOKS[l]))),
    h('section', { class: 'on-bg stack lines' },
      h('div', { class: 'circles', role: 'img', 'aria-label': `Собрано линий: ${complete} из ${b.lines.length}` }, b.lines.map((l) => h('i', { class: l.complete ? 'full' : '' }))),
      h('p', {}, `Собрано линий: ${complete} из ${b.lines.length}`),
      b.nearest && h('p', {}, 'Ближайшая линия: ', h('strong', {}, `«${b.nearest.line.name}»`), `, осталось ${plural(b.nearest.left, 'марка', 'марки', 'марок')}`)),
    h('details', { class: 'stamp', open: ctx.linesOpen ?? matchMedia('(min-width: 1000px)').matches, ontoggle: (e) => ctx.keep({ linesOpen: e.target.open }) },
      h('summary', { id: 'all-lines' }, 'Все линии'),
      h('ul', { class: 'rows' }, b.lines.map((l) => h('li', { class: 'line-row' },
        h('span', {}, h('strong', {}, l.line.name), !l.complete && h('span', { class: 'item muted' }, `Ждут: ${l.left.map((id) => names.get(id)).join('; ')}`), l.complete && l.line.reward && h('span', { class: 'item' }, `Награда: ${l.line.reward}`)),
        h('span', { class: `when ${l.complete ? 'gold' : ''}` }, l.complete && '★ ', rowState(l)))))),
  ]));
}
