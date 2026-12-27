// Фокусы недели: карточка с отметкой «Сделано» и выбор до трёх целей.
import { weekStart } from '../logic/dates.js';
import { goalState } from '../logic/pace.js';
import { goalName } from '../logic/today.js';
import { focusChoices, focusOf, markFocus, MAX_FOCUS, setFocus } from '../logic/week.js';
import { art, h } from './dom.js';
import { nextStepOf } from './note-form.js';
import { capital, weekRange } from './text.js';

export function focusCard(ctx) {
  const week = weekStart(ctx.today);
  const items = focusOf(ctx.doc, week);
  const goals = new Map(ctx.doc.goals.map((g) => [g.id, g]));
  return h('section', { class: 'stamp stack' }, h('h2', {}, 'Фокусы недели'),
    items.length ? h('ul', { class: 'rows' }, items.map(({ goalId, step, done }) => h('li', { class: 'focus' },
      h('span', {}, h('span', { class: 'muted' }, goalName(goals.get(goalId))), h('strong', { class: `item ${done ? 'done' : ''}` }, step || 'Шаг пока не выбран')),
      h('button', { type: 'button', class: 'choice small', id: `focus-${goalId}`, 'aria-pressed': String(done), 'aria-label': `Сделано: ${step || goalName(goals.get(goalId))}`,
        onclick: () => ctx.change((d) => markFocus(d, week, goalId, !done), done ? 'Отметка снята' : 'Шаг сделан') }, 'Сделано'))))
      : h('p', { class: 'muted' }, 'До трёх целей, на которых сосредоточишься. Остальные спокойно ждут.'),
    h('button', { type: 'button', class: 'link', id: 'edit-focus', onclick: () => ctx.openOver({ focusWeek: week }, 'edit-focus') }, items.length ? 'Изменить фокусы' : 'Выбрать фокусы'));
}

// Выбранные цели вместе с тем, что уже набрано, но ещё не сохранено.
export const draftItems = (doc, week, drafts) => focusOf(doc, week).map((i) => ({ ...i, step: drafts.focus?.[i.goalId] ?? i.step }));

export function focusEditor(ctx, week) {
  const { doc, today, drafts } = ctx;
  const items = draftItems(doc, week, drafts);
  const goals = new Map(doc.goals.map((g) => [g.id, g]));
  const put = (list, message) => { if (!ctx.change((d) => setFocus(d, week, list), message)) ctx.keep({ drafts: { ...drafts, focus: {} } }); };
  const rest = focusChoices(doc, week, today).filter(({ goal }) => !items.some((i) => i.goalId === goal.id));
  const pick = (list) => h('div', { class: 'pick' }, list.map(({ goal }) => h('button', { type: 'button', id: `take-${goal.id}`,
    onclick: () => put([...draftItems(doc, week, ctx.live().drafts), { goalId: goal.id, step: nextStepOf(doc, goal, goalState(goal, doc.log, today)) }], 'Добавлено в фокус') }, art(goal), h('span', {}, goalName(goal)))));
  const now = rest.filter((r) => r.now);
  const other = rest.filter((r) => !r.now);
  return [
    items.map((i) => h('section', { class: 'stamp stack' },
      h('div', { class: 'goal-line' }, art(goals.get(i.goalId)), h('h3', {}, goalName(goals.get(i.goalId)))),
      h('label', {}, 'Один шаг на эту неделю', h('textarea', { id: `step-${i.goalId}`, maxlength: 300, value: i.step,
        oninput: (e) => ctx.keep({ drafts: { ...ctx.live().drafts, focus: { ...ctx.live().drafts.focus, [i.goalId]: e.target.value } } }) })),
      h('button', { type: 'button', class: 'link', id: `drop-${i.goalId}`, onclick: () => put(draftItems(doc, week, ctx.live().drafts).filter((x) => x.goalId !== i.goalId), 'Убрано из фокуса') }, 'Убрать из фокуса'))),
    items.length >= MAX_FOCUS
      ? h('p', { class: 'on-bg' }, 'Три фокуса уже выбраны. Чтобы взять другую цель, убери одну из них.')
      : h('section', { class: 'stamp stack' }, h('h2', {}, items.length ? 'Добавить ещё' : 'Выбери до трёх целей'),
        items.length === 0 && h('p', { class: 'muted' }, 'Можно взять одну или ни одной.'),
        now.length > 0 && [h('h3', {}, 'Лучше в этом квартале'), pick(now)],
        other.length > 0 && h('details', { open: now.length === 0 }, h('summary', { id: 'other-goals' }, 'Остальные цели'), pick(other))),
  ];
}

export const focusScreen = (ctx) => h('main', { class: 'page wide step-focus' },
  h('header', { class: 'step-head' }, h('h1', { id: 'over-title', tabindex: -1 }, 'Фокусы недели'), h('p', {}, capital(weekRange(ctx.focusWeek)))),
  h('div', { class: 'step-body' }, focusEditor(ctx, ctx.focusWeek)),
  h('button', { type: 'button', class: 'primary steps-nav', id: 'focus-ready', onclick: ctx.closeOver }, 'Готово'));
