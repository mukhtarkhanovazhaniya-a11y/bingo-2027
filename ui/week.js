// Экран «Неделя» и обзор по шагам.
import { addDays, weekStart } from '../logic/dates.js';
import { goalState } from '../logic/pace.js';
import { setNote } from '../logic/doc.js';
import { goalName, isPreparation } from '../logic/today.js';
import * as W from '../logic/week.js';
import { art, cols, h } from './dom.js';
import { draftItems, focusCard, focusEditor } from './focus.js';
import { statusText } from './goal.js';
import { nextStepOf } from './note-form.js';
import { backupNotice } from './settings.js';
import { barFill } from './stamps.js';
import { dayMonth, fullDay, monthName, number, plural, weekRange } from './text.js';

const TITLES = { summary: 'Итоги недели', expenses: 'Расходы', attention: 'Кому нужно внимание', focus: 'Фокусы на неделю', month: 'Дела месяца', postcard: 'Открытка месяца', line: 'Одна строка' };
const nextWeek = (week) => addDays(week, 7);

function summaryBody(s) {
  const done = s.focus.filter((f) => f.done).length;
  const good = [
    ...s.stamped.map((g) => ['Погашена марка', goalName(g)]),
    ...s.moved.map((m) => [goalName(m.goal), m.money ? `${m.money > 0 ? '+' : '−'}${number(Math.abs(m.money))} ₸` : `+${m.count}`]),
    ...(s.focus.length ? [['Шаги из фокуса', `${done} из ${s.focus.length}`]] : []),
  ];
  const quiet = !good.length && !s.activity?.minutes && s.habits.every((x) => !x.yes);
  return [
    quiet && h('p', {}, 'Неделя была тихой. Так тоже бывает.'),
    good.length > 0 && h('ul', { class: 'rows' }, good.map(([a, b]) => h('li', {}, h('span', {}, a), h('strong', { class: 'when-strong' }, b)))),
    h('ul', { class: 'rows' }, s.habits.map((x) => h('li', {}, h('span', {}, goalName(x.goal)), h('span', { class: 'when' }, h('strong', {}, `да: ${x.yes}`), x.no > 0 && `, нет: ${x.no}`)))),
    s.activity && h('div', { class: 'stack' }, h('p', {}, h('span', { class: 'num big' }, number(s.activity.minutes)), ` из ${s.activity.goal.weeklyMinutes} минут активности`), barFill(s.activity.minutes / s.activity.goal.weeklyMinutes)),
  ];
}

export function weekScreen(ctx) {
  const { doc, today } = ctx;
  const week = weekStart(today);
  const target = W.reviewWeek(doc, today);
  const review = target && W.reviewOf(doc, target);
  const next = W.nextReviewDay(doc, target && !review?.finishedAt ? today : addDays(week, today === addDays(week, 6) ? 7 : 0));
  const open = () => ctx.openOver({ review: target }, 'open-review');
  return h('main', { class: 'page wide' },
    h('header', { class: 'step-head' }, h('h1', {}, 'Неделя'), h('p', {}, weekRange(week))),
    cols('half', [backupNotice(ctx),
    target && !review?.finishedAt && h('section', { class: 'stamp stack' }, h('h2', {}, 'Обзор недели'),
      h('p', {}, `За ${weekRange(target)}. Займёт до 10 минут, можно прервать и продолжить.`),
      h('button', { type: 'button', class: 'primary', id: 'open-review', onclick: open }, review ? 'Продолжить обзор' : 'Начать обзор')),
    target && review?.finishedAt && h('section', { class: 'stamp stack' }, h('h2', {}, `Обзор за ${weekRange(target)} готов`),
      review.line && h('blockquote', {}, review.line),
      h('button', { type: 'button', class: 'link', id: 'open-review', onclick: open }, 'Открыть и поправить'))], [
    focusCard(ctx),
    !isPreparation(doc, today) && (target !== week || review?.finishedAt) && h('section', { class: 'stamp stack' }, h('h2', {}, 'Эта неделя'), summaryBody(W.weekSummary(doc, week, today))),
    !(target && !review?.finishedAt) && next && h('p', { class: 'on-bg' }, `Следующий обзор: ${fullDay(next).toLowerCase()}`)]));
}

const CHOICES = [['focus', 'Взять в фокус'], ['small', 'Уменьшить шаг'], ['later', 'Перенести'], ['keep', 'Оставить как есть']];

function attentionCard(ctx, week, id) {
  const { doc, today } = ctx;
  const goal = doc.goals.find((g) => g.id === id);
  const review = W.reviewOf(doc, week);
  const chosen = review.choices[id];
  const state = goalState(goal, doc.log, today);
  const why = doc.notes[id]?.why;
  const target = nextWeek(week);
  const choose = (key) => ctx.change((d) => {
    let next = W.saveReview(d, week, { choices: { ...W.reviewOf(d, week).choices, [id]: key } });
    const items = draftItems(next, target, {});
    const inFocus = items.some((i) => i.goalId === id);
    if (key === 'focus' && !inFocus) next = W.setFocus(next, target, [...items, { goalId: id, step: nextStepOf(d, goal, state) }]);
    if (key !== 'focus' && chosen === 'focus' && inFocus) next = W.setFocus(next, target, items.filter((i) => i.goalId !== id));
    if (key === 'later') next = W.postpone(next, id, addDays(today, 14));
    else if (chosen === 'later') next = W.postpone(next, id, null);
    return next;
  }, 'Выбрано');
  const later = doc.notes[id]?.later;
  const period = (n, label) => h('button', { type: 'button', class: 'choice small', id: `later${n}-${id}`, 'aria-pressed': String(later === addDays(today, n)), onclick: () => ctx.change((d) => W.postpone(d, id, addDays(today, n)), 'Перенесено') }, label);
  return h('section', { class: 'stamp stack' },
    h('div', { class: 'goal-line' }, art(goal), h('div', {}, h('h3', {}, goalName(goal)), h('p', { class: 'muted' }, state.status === 'replan' ? 'Сильно отстаёт. План можно пересобрать в карточке марки' : statusText(goal, state)))),
    why && h('blockquote', {}, why),
    h('div', { class: 'options', role: 'group', 'aria-label': `Что делать: ${goalName(goal)}` }, CHOICES.map(([key, label]) => h('button', { type: 'button', class: 'choice small', id: `${key}-${id}`, 'aria-pressed': String(chosen === key), onclick: () => chosen !== key && choose(key) }, label))),
    chosen === 'focus' && h('p', { class: 'muted' }, `Шаг: ${W.focusOf(doc, target).find((i) => i.goalId === id)?.step || 'выберешь дальше'}`),
    chosen === 'small' && h('form', { class: 'stack', onsubmit: (e) => { e.preventDefault(); const step = new FormData(e.target).get('step'); ctx.change((d) => setNote(d, id, { nextStep: step }), 'Шаг сохранён'); } },
      h('label', {}, 'Какой шаг займёт 10–15 минут?', h('textarea', { name: 'step', maxlength: 300, required: true, value: nextStepOf(doc, goal, state) })), h('button', { type: 'submit', class: 'choice' }, 'Сохранить шаг')),
    chosen === 'later' && h('div', { class: 'stack' }, h('p', {}, `Не напомню о ней в обзоре до ${dayMonth(later ?? today)}.`), h('div', { class: 'options' }, period(14, 'На 2 недели'), period(28, 'На 4 недели'))));
}

const BODIES = {
  summary: (ctx, week) => h('section', { class: 'stamp stack' }, summaryBody(W.weekSummary(ctx.doc, week, ctx.today))),

  expenses(ctx, week) {
    const goals = ctx.doc.goals.filter((g) => g.type === 'weekly_check' && !g.released);
    return goals.map((goal) => {
      const mark = ctx.doc.log.findLast((e) => e.goalId === goal.id && e.date === week)?.value ?? null;
      const state = goalState(goal, ctx.doc.log, ctx.today);
      const button = (value, label) => h('button', { type: 'button', class: 'choice', id: `week-${value}`, 'aria-pressed': String(mark === value), onclick: () => mark !== value && ctx.add([{ goalId: goal.id, date: week, kind: 'week', value }], `Неделя: ${label.toLowerCase()}`) }, label);
      return h('section', { class: 'stamp stack' }, h('div', { class: 'goal-line' }, art(goal), h('h3', {}, 'Записаны все расходы за неделю?')),
        h('div', { class: 'yesno' }, button(true, 'Да'), button(false, 'Нет')),
        h('p', { class: 'muted' }, `Сделано ${state.done} из ${goal.target}.`, state.skipsLeft >= 0 && state.status !== 'done' && ` Можно пропустить ещё ${plural(state.skipsLeft, 'неделю', 'недели', 'недель')}.`));
    });
  },

  attention(ctx, week) {
    const ids = (W.reviewOf(ctx.doc, week)?.shown ?? []).filter((id) => ctx.doc.goals.some((g) => g.id === id));
    return ids.length ? [h('p', { class: 'on-bg' }, 'Выбери, что делать с каждой. Любой ответ подходит.'), ids.map((id) => attentionCard(ctx, week, id))]
      : h('section', { class: 'stamp' }, h('p', {}, 'Сейчас ни одна цель сильно не отстаёт. Можно идти дальше.'));
  },

  focus: (ctx, week) => [h('p', { class: 'on-bg' }, `На ${weekRange(nextWeek(week))}`), focusEditor(ctx, nextWeek(week))],

  month(ctx, week) {
    const m = W.monthSummary(ctx.doc, W.reviewMonth(week), ctx.today);
    const day = ctx.today < m.end ? ctx.today : m.end;
    const row = (goal, text, done) => h('li', {}, h('span', {}, goalName(goal), h('span', { class: 'item muted' }, text)),
      done ? h('strong', { class: 'when-strong' }, '✓ есть') : h('button', { type: 'button', class: 'choice small', id: `log-${goal.id}`, 'aria-label': `Записать: ${goalName(goal)}`, onclick: () => ctx.openForm(day, goal) }, 'Записать'));
    return h('section', { class: 'stamp stack' }, h('ul', { class: 'rows' },
      m.monthly.map(({ goal, done }) => row(goal, done ? 'Месяц засчитан' : 'В этом месяце пока нет', done)),
      m.savings.map(({ goal, state, added }) => row(goal, [added ? `За месяц ${added < 0 ? '−' : '+'}${number(Math.abs(added))} ₸` : 'За месяц записей нет', goal.target ? `всего ${number(state.done)} из ${number(goal.target)}` : `всего ${number(state.done)}`, state.saving?.perMonth ? `чтобы успеть, нужно по ${number(state.saving.perMonth)} в месяц` : ''].filter(Boolean).join(', '), false))));
  },

  postcard(ctx, week) {
    const month = W.reviewMonth(week);
    const m = W.monthSummary(ctx.doc, month, ctx.today);
    const saved = W.monthCard(ctx.doc, month);
    const best = ctx.drafts.best ?? saved?.best ?? null;
    const draft = (patch) => ctx.keep({ drafts: { ...ctx.live().drafts, ...patch } });
    return h('section', { class: 'stamp stack' }, h('h2', {}, monthName(month)),
      h('p', {}, `Отмечено ${plural(m.daysMarked, 'день', 'дня', 'дней')} из ${m.daysTotal}.`, m.stamped.length > 0 && ` Погашено: ${m.stamped.map(goalName).join('; ')}.`),
      m.lines.length > 0 && h('fieldset', {}, h('legend', {}, 'Лучшая строка месяца'), h('div', { class: 'radios lines-pick' }, m.lines.map((l) => h('label', {}, h('input', { type: 'radio', name: 'best', value: l.week, checked: best === l.week, onchange: () => draft({ best: l.week }) }), l.line)))),
      h('label', {}, 'Что хочу запомнить об этом месяце', h('textarea', { id: 'month-text', class: 'tall', maxlength: 1000, value: ctx.drafts.month ?? saved?.text ?? '', oninput: (e) => draft({ month: e.target.value }) })));
  },

  line: (ctx, week) => h('section', { class: 'stamp stack' },
    h('label', {}, 'Какой была эта неделя?', h('textarea', { id: 'week-line', maxlength: 200, value: ctx.drafts.line ?? W.reviewOf(ctx.doc, week)?.line ?? '', oninput: (e) => ctx.keep({ drafts: { ...ctx.live().drafts, line: e.target.value } }) })),
    h('p', { class: 'muted' }, 'Эта строка попадёт в альбом. Можно оставить пустой.')),
};

// Сохраняет набранное, но ещё не отправленное: при переходе, выходе и сворачивании приложения.
export function saveDrafts({ review, focusWeek, drafts }, quiet) {
  const week = focusWeek ?? (review && nextWeek(review));
  if (week && Object.keys(drafts.focus ?? {}).length) quiet((d) => W.setFocus(d, week, draftItems(d, week, drafts)));
  if (review && drafts.line !== undefined) quiet((d) => W.saveReview(d, review, { line: drafts.line }));
  if (review && (drafts.month !== undefined || drafts.best !== undefined)) quiet((d) => {
    const month = W.reviewMonth(review);
    const old = W.monthCard(d, month);
    return W.saveMonth(d, month, { text: drafts.month ?? old?.text ?? '', best: drafts.best ?? old?.best });
  });
}

export function reviewScreen(ctx) {
  const { doc, review: week } = ctx;
  const steps = W.reviewSteps(week);
  const at = Math.min(W.reviewOf(doc, week)?.step ?? 0, steps.length - 1);
  const go = (to) => ctx.flow((d) => {
    const old = W.reviewOf(d, week);
    // Список целей запоминаем один раз, чтобы он не менялся, пока на него отвечают.
    const shown = steps[to] === 'attention' && !old?.shown ? { shown: W.attention(d, ctx.today).map((x) => x.goal.id) } : {};
    return W.saveReview(d, week, { step: to, ...shown });
  });
  const finish = () => {
    const line = ctx.live().drafts.line ?? W.reviewOf(doc, week)?.line ?? '';
    ctx.keep({ drafts: {} });
    if (!ctx.change((d) => W.finishReview(d, week, line, Date.now()), 'Обзор готов')) ctx.closeOver();
  };
  return h('main', { class: `page wide step-${steps[at]}` },
    h('button', { type: 'button', class: 'ghost on-bg back', id: 'back', onclick: ctx.closeOver }, 'Закончить позже'),
    h('header', { class: 'step-head' }, h('h1', { id: 'over-title', tabindex: -1 }, TITLES[steps[at]]), h('p', {}, `${weekRange(week)}, шаг ${at + 1} из ${steps.length}`)),
    h('div', { class: 'step-body' }, BODIES[steps[at]](ctx, week)),
    h('div', { class: 'yesno steps-nav' },
      at > 0 ? h('button', { type: 'button', class: 'ghost on-bg', id: 'step-back', onclick: () => go(at - 1) }, 'Назад') : h('span'),
      at < steps.length - 1 ? h('button', { type: 'button', class: 'primary', id: 'step-next', onclick: () => go(at + 1) }, 'Дальше') : h('button', { type: 'button', class: 'primary', id: 'step-done', onclick: finish }, 'Готово')));
}
