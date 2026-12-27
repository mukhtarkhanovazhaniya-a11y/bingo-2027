// Карточки денег: год по месяцам и накопления.
import { addDays, daysBetween, monthOf } from '../logic/dates.js';
import { setNeedBy } from '../logic/doc.js';
import { monthTable, savingMonths } from '../logic/money.js';
import { dueDay } from '../logic/pace.js';
import { h } from './dom.js';
import { confirmButton } from './entries.js';
import { errorLine, showError } from './note-form.js';
import { fullDay, inDays, monthName, number, plural } from './text.js';

const tenge = (n) => `${number(n)}\u00a0₸`;
const missing = (m) => Math.min(m.toAmount, m.toPercent ?? Infinity);
const signed = (n) => `${n < 0 ? '−' : '+'}${tenge(Math.abs(n))}`;
const WORDS = { done: 'засчитан', part: 'пока не хватает', empty: 'нет взносов', future: 'впереди' };
const lastDay = (month) => addDays(`${monthOf(addDays(`${month}-28`, 4))}-01`, -1);

// Что осталось сделать в этом месяце.
function nowText(goal, m) {
  if (m.state === 'done') return m.ideal ? 'Месяц засчитан, и это идеальная сумма' : goal.idealAmount ? `Месяц засчитан. До идеальной суммы ${tenge(goal.idealAmount - m.amount)}` : 'Месяц засчитан';
  const less = m.toPercent !== null && m.toPercent < m.toAmount;
  return `Чтобы засчитать месяц, осталось ${tenge(less ? m.toPercent : m.toAmount)}${less ? `: это ${goal.orIncomePercent}% твоего дохода` : ''}`;
}

export function monthsPart(ctx, goal, open) {
  const table = monthTable(goal, ctx.doc.log, ctx.today);
  const now = table.find((m) => m.current);
  const cell = (m) => {
    const name = monthName(m.month);
    const day = m.current ? ctx.today : lastDay(m.month);
    return h('button', {
      type: 'button', class: `month ${m.state} ${m.current ? 'current' : ''}`, id: `month-${m.month}`, disabled: m.state === 'future' || !open,
      'aria-label': `${name}: ${m.amount ? `${tenge(m.amount)}, ` : ''}${WORDS[m.state]}${m.ideal ? ', идеально' : ''}`,
      onclick: () => ctx.openForm(day, goal),
    }, h('span', {}, name), h('strong', {}, m.state === 'future' ? '' : m.amount ? number(m.amount) : '–'), h('span', { class: 'sign' }, m.ideal ? '★ идеал' : m.state === 'done' ? '✓ есть' : m.state === 'part' ? `ещё ${number(missing(m))}` : ''));
  };
  return h('section', { class: 'stamp stack' }, h('h2', {}, 'Год по месяцам'),
    now && h('div', {}, h('p', {}, h('strong', {}, monthName(now.month)), `: отложено ${tenge(now.amount)}`, now.income ? `, доход ${tenge(now.income)}` : ''), h('p', {}, nowText(goal, now))),
    goal.orIncomePercent && now && now.state !== 'done' && !now.income && h('p', { class: 'muted' }, `Если внести доход за месяц, посчитаю и вариант с ${goal.orIncomePercent}%.`),
    h('div', { class: 'months' }, table.map(cell)),
    open && h('p', { class: 'muted' }, 'Нажми на месяц, чтобы внести сумму.'));
}

function needByPart(ctx, goal) {
  const error = errorLine();
  const form = h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); const day = new FormData(e.target).get('day'); showError(error, ctx.change((d) => setNeedBy(d, goal.id, day), 'Дата сохранена')); } },
    h('label', {}, 'Когда понадобятся деньги', h('input', { type: 'date', name: 'day', required: true, min: ctx.today, max: goal.deadline, value: goal.needBy ?? '' })),
    error, h('button', { type: 'submit', class: 'choice' }, 'Сохранить дату'));
  return goal.needBy
    ? [h('p', {}, 'Деньги нужны к дате: ', h('strong', {}, fullDay(goal.needBy).toLowerCase())),
      h('div', { class: 'acts-row' }, confirmButton(ctx, { id: 'needby', label: 'Убрать дату', yes: 'Да, убрать', act: () => ctx.change((d) => setNeedBy(d, goal.id, ''), 'Дата убрана') })),
      h('details', {}, h('summary', { id: 'needby-change' }, 'Изменить дату'), form)]
    : h('details', {}, h('summary', { id: 'needby-add' }, 'Деньги нужны раньше конца года?'), form);
}

export function savingsPart(ctx, goal, state, open) {
  const rows = savingMonths(goal, ctx.doc.log, ctx.today).reverse();
  const max = Math.max(1, ...rows.map((r) => Math.abs(r.change)));
  const left = goal.target ? Math.max(0, goal.target - state.done) : null;
  const bar = (n) => { const i = h('i'); i.style.width = `${Math.round((Math.abs(n) / max) * 100)}%`; return h('span', { class: 'bar thin' }, i); };
  const days = daysBetween(ctx.today, dueDay(goal));
  return h('section', { class: 'stamp stack' }, h('h2', {}, 'Накопления'),
    h('p', {}, h('span', { class: 'num big' }, number(state.done)), ' ₸ накоплено'),
    left !== null && left > 0 && h('p', {}, `Осталось ${tenge(left)}`),
    open && left > 0 && state.saving?.perMonth && h('p', {}, h('strong', {}, `По ${tenge(state.saving.perMonth)} в месяц`), h('span', { class: 'muted' }, `, если копить ещё ${plural(state.saving.months, 'месяц', 'месяца', 'месяцев')}, считая этот`)),
    open && goal.needBy && days >= 0 && h('p', { class: 'muted' }, `До этой даты: ${inDays(days)}`),
    open && needByPart(ctx, goal),
    rows.length > 0 && [h('h3', {}, 'По месяцам'), h('ul', { class: 'rows' }, rows.map((r) => h('li', { class: 'saving-row' },
      h('span', {}, monthName(r.month), bar(r.change)), h('span', { class: 'when' }, h('strong', {}, signed(r.change)), h('span', { class: 'item' }, `всего ${number(r.total)}`)))))]);
}
