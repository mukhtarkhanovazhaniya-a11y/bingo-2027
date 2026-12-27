// Что показать на экране «Сегодня». Чистые расчёты, без экрана.
import { addDays, daysBetween, fillableDays, isDay, monthOf, weekStart } from './dates.js';
import { dueDay, goalState } from './pace.js';

const SOON_DAYS = 14;
const MONTHLY_DAY = '20';
const isOpen = (doc, goal) => !goal.released && !doc.stamped.some((s) => s.goalId === goal.id);

export const goalName = (goal) => goal.title ?? goal.id;
export const yearStart = (doc) => doc.goals.reduce((min, g) => (g.start < min ? g.start : min), doc.goals[0].start);
export const yearEnd = (doc) => doc.goals.reduce((max, g) => (g.deadline > max ? g.deadline : max), doc.goals[0].deadline);
export const isPreparation = (doc, today) => today < yearStart(doc);

// Ежедневные привычки для выбранного дня. Сон относится к вечеру накануне.
export function habits(doc, day, today) {
  return doc.goals.filter((g) => g.type === 'daily' && isOpen(doc, g))
    .sort((a, b) => Boolean(b.logNextMorning) - Boolean(a.logNextMorning)) // утренняя отметка первой
    .flatMap((goal) => {
    const date = goal.logNextMorning ? addDays(day, -1) : day;
    if (!fillableDays(goal, today).includes(date)) return [];
    const mark = doc.log.findLast((e) => e.goalId === goal.id && e.date === date)?.value ?? null;
    return [{ goal, date, mark, state: goalState(goal, doc.log, today) }];
  });
}

export const allMarked = (list) => list.length > 0 && list.every((h) => h.mark !== null);

// Ближайший прошлый день из последних семи, где есть место для отметки.
export function unmarkedDay(doc, today) {
  for (let back = 1; back <= 7; back++) {
    const day = addDays(today, -back);
    if (habits(doc, day, today).some((h) => h.mark === null)) return day;
  }
  return null;
}

// Активность за неделю, в которую входит день.
export function activity(doc, day, today) {
  const goal = doc.goals.find((g) => g.type === 'weekly_minutes' && isOpen(doc, g));
  if (!goal) return null;
  const week = weekStart(day);
  return {
    goal, week, counts: day >= goal.start && day <= goal.deadline,
    minutes: goalState(goal, doc.log, today).minutes.get(week) ?? 0,
    kinds: [...new Set(doc.log.filter((e) => e.goalId === goal.id && e.fields?.activity).map((e) => e.fields.activity))],
  };
}

// Одна фраза под датой.
export function headline(doc, today) {
  const first = yearStart(doc);
  const last = yearEnd(doc);
  if (today < first) return { kind: 'before', days: daysBetween(today, first) };
  if (today > last) return { kind: 'after' };
  const next = doc.goals
    .filter((g) => isOpen(doc, g) && dueDay(g) >= today && daysBetween(today, dueDay(g)) <= 30 && daysBetween(dueDay(g), last) > 7
      && goalState(g, doc.log, today).status !== 'done')
    .sort((a, b) => dueDay(a).localeCompare(dueDay(b)))[0];
  if (next) return { kind: 'deadline', goal: next, days: daysBetween(today, dueDay(next)) };
  if (daysBetween(today, last) <= 30) return { kind: 'year_end', days: daysBetween(today, last) };
  return { kind: 'day', number: daysBetween(first, today) + 1, total: daysBetween(first, last) + 1 };
}

// Ближайшие 14 дней, не больше трёх строк. События одного вида в один день собраны в строку.
export function soon(doc, today) {
  const items = [];
  const push = (kind, date, value) => {
    const days = daysBetween(today, date);
    if (days < 0 || days > SOON_DAYS) return;
    const same = kind === 'step' ? null : items.find((i) => i.kind === kind && i.date === date);
    if (same) same.list.push(value); else items.push({ kind, date, days, list: [value] });
  };
  for (const goal of doc.goals) {
    if (!isOpen(doc, goal)) continue;
    const state = goalState(goal, doc.log, today);
    if (state.status !== 'done') push('deadline', dueDay(goal), goalName(goal));
    if (goal.openQuestion?.decideBy && goal.target == null) push('decide', goal.openQuestion.decideBy, goalName(goal));
    if (['monthly', 'monthly_money'].includes(goal.type) && state.status !== 'done')
      // После 20-го числа напоминаем о конце месяца, а если месяц закрыт, то о следующем.
      for (const month of [monthOf(today), monthOf(addDays(`${monthOf(today)}-28`, 4))]) {
        if (state.closedPeriods.has(month)) continue;
        const end = addDays(`${monthOf(addDays(`${month}-28`, 4))}-01`, -1);
        const date = `${month}-${MONTHLY_DAY}` >= today ? `${month}-${MONTHLY_DAY}` : end;
        if (date >= goal.start && date <= goal.deadline) push('monthly', date, goalName(goal));
        break;
      }
    if (doc.notes[goal.id]?.examDay && state.status !== 'done') push('exam', doc.notes[goal.id].examDay, goalName(goal));
    if (goal.type === 'table')
      for (const e of doc.log) if (e.goalId === goal.id && isDay(e.fields?.['дедлайн'])) push('program', e.fields['дедлайн'], [e.fields['вуз'], e.fields['программа']].filter(Boolean).join(', '));
    if (goal.type === 'pipeline')
      for (const e of doc.log) {
        const date = e.goalId === goal.id && e.fields?.['дата следующего шага'];
        if (isDay(date) && e.fields['статус'] !== 'отказ') push('step', date, [e.fields['компания'], e.fields['следующий шаг']].filter(Boolean).join(': '));
      }
  }
  return items.sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
}

// Остальные записи выбранного дня: их можно посмотреть и удалить.
export function dayEntries(doc, day) {
  const goals = new Map(doc.goals.map((g) => [g.id, g]));
  return doc.log
    .filter((e) => e.date === day && goals.get(e.goalId).type !== 'daily')
    .map((entry) => ({ entry, goal: goals.get(entry.goalId) }));
}

// Цели, для которых сейчас можно добавить запись через общую форму.
const FORM_TYPES = ['counter', 'weekly_minutes', 'weekly_check', 'monthly', 'monthly_money', 'savings', 'pipeline', 'table', 'steps', 'score', 'labs'];
// Старые результаты полезны как точка отсчёта, поэтому их можно внести и до старта. В прогресс они не идут.
export const canStartEarly = (goal) => goal.earlyAllowed || ['score', 'labs'].includes(goal.type);
export const formGoals = (doc, day) => doc.goals.filter((g) => FORM_TYPES.includes(g.type) && isOpen(doc, g)
  && (canStartEarly(g) || g.start <= day));
