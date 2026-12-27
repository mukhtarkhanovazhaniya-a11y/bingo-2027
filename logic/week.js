// Обзор недели и фокусы. Расчёты и изменения данных, без экрана.
import { addDays, daysBetween, monthOf, weekStart } from './dates.js';
import { goalState } from './pace.js';
import { setNote } from './doc.js';
import { yearEnd, yearStart } from './today.js';

export const MAX_FOCUS = 3;
const DEADLINE_DAYS = 30;
const fail = (message) => { throw new Error(message); };
const isSunday = (day) => weekStart(day) === addDays(day, -6);
const inWeek = (day, week) => day >= week && day <= addDays(week, 6);
const isOpen = (doc, goal) => !goal.released && !doc.stamped.some((s) => s.goalId === goal.id);

// Неделя, которую пора обсудить: в воскресенье текущая, в остальные дни прошедшая.
// Считаются только полные недели года. null, если обсуждать нечего.
export function reviewWeek(doc, today) {
  const week = isSunday(today) ? weekStart(today) : addDays(weekStart(today), -7);
  return week >= yearStart(doc) && addDays(week, 6) <= yearEnd(doc) ? week : null;
}

export const nextReviewDay = (doc, today) => {
  let day = addDays(weekStart(today), 6);
  while (!reviewWeek(doc, day) && day < yearEnd(doc)) day = addDays(day, 7);
  return reviewWeek(doc, day) ? day : null;
};

export const reviewOf = (doc, week) => doc.reviews.find((r) => r.weekStart === week) ?? null;
export const isReviewDue = (doc, today) => { const w = reviewWeek(doc, today); return w !== null && !reviewOf(doc, w)?.finishedAt; };

// Последнее воскресенье месяца: добавляется обзор месяца.
export function reviewMonth(week) {
  const sunday = addDays(week, 6);
  return monthOf(sunday) !== monthOf(addDays(sunday, 7)) ? monthOf(sunday) : null;
}

export const reviewSteps = (week) => ['summary', 'expenses', 'attention', 'focus', ...(reviewMonth(week) ? ['month', 'postcard'] : []), 'line'];

// Итоги недели. Хорошее первым: погашенные марки, продвижение, потом привычки от лучшей к остальным.
export function weekSummary(doc, week, today) {
  const log = doc.log.filter((e) => inWeek(e.date, week) && e.date <= today);
  const of = (goal) => log.filter((e) => e.goalId === goal.id);
  const habits = doc.goals.filter((g) => g.type === 'daily').map((goal) => {
    const marks = new Map(of(goal).map((e) => [e.date, e.value]));
    const yes = [...marks.values()].filter(Boolean).length;
    return { goal, yes, no: marks.size - yes };
  }).sort((a, b) => b.yes - a.yes);
  const moved = doc.goals.filter((g) => !['daily', 'weekly_minutes', 'weekly_check'].includes(g.type)).map((goal) => {
    const list = of(goal).filter((e) => e.kind !== 'income');
    const money = list.filter((e) => ['deposit', 'withdrawal'].includes(e.kind)).reduce((sum, e) => sum + (e.kind === 'deposit' ? e.value : -e.value), 0);
    return { goal, count: list.length, money };
  }).filter((m) => m.count > 0);
  const active = doc.goals.find((g) => g.type === 'weekly_minutes');
  return {
    stamped: doc.stamped.filter((s) => inWeek(s.date, week)).map((s) => doc.goals.find((g) => g.id === s.goalId)),
    moved, habits,
    activity: active && { goal: active, minutes: of(active).reduce((sum, e) => sum + e.value, 0) },
    focus: focusOf(doc, week),
  };
}

// До трёх целей с худшим темпом. Если место осталось, цели без темпа, у которых близко срок.
export function attention(doc, today) {
  const all = doc.goals.filter((g) => isOpen(doc, g) && !(doc.notes[g.id]?.later > today)).map((goal) => ({ goal, state: goalState(goal, doc.log, today) }));
  const slow = all.filter(({ state }) => ['slipping', 'replan'].includes(state.status) && !state.pastDeadline).sort((a, b) => a.state.ratio - b.state.ratio);
  const near = all.filter(({ state }) => state.status === 'no_pace' && state.daysToDeadline >= 0 && state.daysToDeadline <= DEADLINE_DAYS).sort((a, b) => a.state.daysToDeadline - b.state.daysToDeadline);
  return [...slow, ...near].slice(0, 3);
}

// Цели для выбора фокуса: сначала те, для которых важен именно этот квартал.
// Цели на весь год туда не входят, иначе список получается слишком длинным.
export function focusChoices(doc, week, today) {
  const quarter = Math.ceil(Number(week.slice(5, 7)) / 3);
  return doc.goals.filter((g) => isOpen(doc, g) && goalState(g, doc.log, today).status !== 'done')
    .map((goal) => ({ goal, now: Boolean(goal.suggested?.quarters?.includes(quarter) && goal.suggested.quarters.length < 4) }))
    .sort((a, b) => b.now - a.now);
}

export const focusOf = (doc, week) => doc.focus.find((f) => f.weekStart === week)?.items ?? [];

// Фокусы недели целиком. Шаг запоминается и в карточке цели.
export function setFocus(doc, week, items) {
  if (items.length > MAX_FOCUS) fail('Не больше трёх фокусов на неделю');
  if (new Set(items.map((i) => i.goalId)).size !== items.length) fail('Эта цель уже в фокусе');
  const old = new Map(focusOf(doc, week).map((i) => [i.goalId, i]));
  const list = items.map(({ goalId, step }) => {
    if (!doc.goals.some((g) => g.id === goalId)) fail('Такой цели нет');
    const text = String(step ?? '').trim();
    return { goalId, step: text, done: old.get(goalId)?.step === text ? old.get(goalId).done : false };
  });
  const next = list.reduce((d, i) => (i.step ? setNote(d, i.goalId, { nextStep: i.step }) : d), doc);
  return { ...next, focus: [...doc.focus.filter((f) => f.weekStart !== week), ...(list.length ? [{ weekStart: week, items: list }] : [])] };
}

export function markFocus(doc, week, goalId, done) {
  if (!focusOf(doc, week).some((i) => i.goalId === goalId)) fail('Этой цели нет в фокусе');
  return { ...doc, focus: doc.focus.map((f) => (f.weekStart !== week ? f : { ...f, items: f.items.map((i) => (i.goalId === goalId ? { ...i, done } : i)) })) };
}

// Черновик обзора: можно прервать на любом шаге и продолжить.
export function saveReview(doc, week, patch) {
  const review = { weekStart: week, line: '', step: 0, choices: {}, finishedAt: null, ...reviewOf(doc, week), ...patch };
  return { ...doc, reviews: [...doc.reviews.filter((r) => r.weekStart !== week), review] };
}
export const finishReview = (doc, week, line, now) => saveReview(doc, week, { line: line.trim(), step: 0, finishedAt: now });

// «Перенести»: до этого дня цель не предлагается в обзоре.
export function postpone(doc, goalId, until) {
  return { ...doc, notes: { ...doc.notes, [goalId]: { why: '', nextStep: '', ifThen: '', ...doc.notes[goalId], later: until } } };
}

// Месяц: какие ежемесячные дела засчитаны и сколько накоплено.
export function monthSummary(doc, month, today) {
  const inMonth = (e) => monthOf(e.date) === month && e.date <= today;
  const start = `${month}-01`;
  const end = addDays(`${monthOf(addDays(`${month}-28`, 4))}-01`, -1);
  const last = end < today ? end : today;
  const days = new Set(doc.log.filter((e) => inMonth(e) && doc.goals.find((g) => g.id === e.goalId).type === 'daily').map((e) => e.date));
  return {
    end, daysMarked: days.size, daysTotal: Math.max(0, daysBetween(start, last) + 1),
    monthly: doc.goals.filter((g) => ['monthly', 'monthly_money'].includes(g.type) && !g.released)
      .map((goal) => ({ goal, done: goalState(goal, doc.log, today).closedPeriods.has(month) })),
    savings: doc.goals.filter((g) => g.type === 'savings' && !g.released).map((goal) => ({
      goal, state: goalState(goal, doc.log, today),
      added: doc.log.filter((e) => e.goalId === goal.id && inMonth(e)).reduce((sum, e) => sum + (e.kind === 'withdrawal' ? -e.value : e.value), 0),
    })),
    stamped: doc.stamped.filter((s) => monthOf(s.date) === month).map((s) => doc.goals.find((g) => g.id === s.goalId)),
    lines: doc.reviews.filter((r) => r.line && monthOf(addDays(r.weekStart, 6)) === month).sort((a, b) => a.weekStart.localeCompare(b.weekStart)).map((r) => ({ week: r.weekStart, line: r.line })),
  };
}

export const monthCard = (doc, month) => doc.months.find((m) => m.month === month) ?? null;
export const saveMonth = (doc, month, { text, best }) => ({
  ...doc, months: [...doc.months.filter((m) => m.month !== month), { month, text: text.trim(), best: best ?? null }],
});
