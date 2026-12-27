// Темп: успеваю ли я и сколько пропусков могу себе позволить. Формулы из ТЗ, раздел 5.
import { daysBetween, fillableDays, monthOf, monthsBetween, weekStart } from './dates.js';
import { NO_PACE_TYPES, progress } from './progress.js';

const WARM_UP_DAYS = 21;
const later = (a, b) => (b && b > a ? b : a);
const clamp = (n, min, max) => Math.min(max, Math.max(min, n));

// Решение 2: если число назвали позже начала, темп считается с того дня.
const paceStart = (goal) => later(goal.start, goal.targetSetOn);

// need: сколько уже должно быть сделано, чтобы это не считалось отставанием.
function chooseStatus({ done, target, need, sinceStart, skipsLeft, expired }) {
  if (done >= target) return 'done';
  if (expired) return 'replan';
  if (sinceStart < WARM_UP_DAYS) return 'warming_up';
  if (skipsLeft != null && skipsLeft < 0) return 'replan';
  if (need <= 0) return 'on_track';
  const ratio = done / need + 1e-9; // добавка гасит погрешность дробей ровно на границе
  return ratio >= 0.9 ? 'on_track' : ratio >= 0.7 ? 'slipping' : 'replan';
}

// Решение 1 для накоплений: учитываются только полностью прошедшие месяцы.
function savingsNeed(goal, start, today) {
  const partial = start.endsWith('-01') ? 0 : 1;
  const total = Math.max(1, monthsBetween(start, goal.deadline) + 1 - partial);
  return (goal.target * clamp(monthsBetween(start, today) - partial, 0, total)) / total;
}

// Темп в днях: привычки, счётчики, таблицы, накопления.
export function paceByDays(goal, { done, today, todayLogged, openDays = 0 }) {
  const start = paceStart(goal);
  const total = daysBetween(start, goal.deadline) + 1;
  const elapsed = clamp(daysBetween(start, today) + 1, 0, total);
  const pastDeadline = today > goal.deadline;
  const expected = (goal.target * elapsed) / total;
  const remaining = Math.max(0, goal.target - done);
  const daysLeft = pastDeadline ? openDays
    : today < start ? total
    : daysBetween(today, goal.deadline) + (todayLogged ? 0 : 1);
  const daily = goal.type === 'daily';
  const skipsLeft = daily ? daysLeft - remaining : undefined;
  const need = daily ? expected : goal.type === 'savings' ? savingsNeed(goal, start, today) : Math.floor(expected);
  return {
    total, elapsed, expected, remaining, daysLeft, pastDeadline,
    ratio: need > 0 ? done / need : 1,
    perWeek: daysLeft > 0 ? remaining / (daysLeft / 7) : null,
    ...(daily && { skipsLeft }),
    status: chooseStatus({
      done, target: goal.target, need, skipsLeft, sinceStart: daysBetween(start, today),
      expired: pastDeadline && !(daily && skipsLeft >= 0),
    }),
  };
}

// Темп в неделях или месяцах. Текущий период отставанием не считается (решение 1).
function paceByPeriods(goal, p, today) {
  const weekly = goal.type.startsWith('weekly');
  const passed = weekly ? Math.floor(daysBetween(goal.start, today) / 7) : monthsBetween(goal.start, today);
  const total = weekly ? Math.floor((daysBetween(goal.start, goal.deadline) + 1) / 7)
    : monthsBetween(goal.start, goal.deadline) + 1;
  const started = today >= goal.start;
  const pastDeadline = today > goal.deadline;
  const elapsed = started ? clamp(passed + 1, 0, total) : 0;
  const current = weekly ? weekStart(today) : monthOf(today);
  const remaining = Math.max(0, goal.target - p.done);
  const periodsLeft = pastDeadline ? 0 : !started ? total
    : total - passed - 1 + (p.closedPeriods.has(current) ? 0 : 1);
  const skipsLeft = periodsLeft - remaining;
  const need = (goal.target * clamp(passed, 0, total)) / total;
  return {
    ratio: need > 0 ? p.done / need : 1,
    total, elapsed, expected: (goal.target * elapsed) / total, remaining, periodsLeft, skipsLeft, pastDeadline,
    period: weekly ? 'week' : 'month',
    status: chooseStatus({
      done: p.done, target: goal.target, need,
      sinceStart: daysBetween(goal.start, today), skipsLeft, expired: pastDeadline,
    }),
  };
}

// Сколько откладывать в месяц, чтобы успеть. Округление вверх до тенге.
export function monthlySaving({ target, saved, today, deadline }) {
  const months = Math.max(0, monthsBetween(today, deadline) + 1);
  return { months, perMonth: months ? Math.ceil(Math.max(0, target - saved) / months) : null };
}

// К какому дню нужно успеть. Для накоплений можно назвать дату раньше общего срока.
export const dueDay = (goal) => goal.needBy ?? goal.deadline;

// Всё о цели на сегодня: прогресс, статус, темп, запас.
export function goalState(full, log, today) {
  const p = progress(full, log, today);
  const goal = { ...full, deadline: dueDay(full) };
  const base = {
    goalId: goal.id, ...p,
    late: p.isDone && p.achievedOn > full.deadline,
    daysToDeadline: daysBetween(today, goal.deadline),
  };
  if (goal.released) return { ...base, status: 'released' };
  if (NO_PACE_TYPES.includes(goal.type)) return { ...base, status: p.isDone ? 'done' : 'no_pace' };
  if (goal.target == null) return { ...base, status: 'needs_target' };

  let pace;
  if (p.closedPeriods) pace = paceByPeriods(goal, p, today);
  else {
    const daily = goal.type === 'daily';
    pace = paceByDays(goal, {
      done: p.done, today,
      todayLogged: daily ? p.markedDays.has(today) : p.hasEntryToday,
      openDays: daily ? fillableDays(goal, today).filter((d) => !p.markedDays.has(d)).length : 0,
    });
  }
  // Число набрано, но не выполнено дополнительное условие: гасить ещё рано.
  if (pace.status === 'done' && !p.isDone) pace.status = pace.pastDeadline ? 'replan' : 'on_track';
  const saving = goal.type === 'savings'
    ? { saving: monthlySaving({ target: goal.target, saved: p.done, today: later(today, goal.start), deadline: goal.deadline }) } : {};
  return { ...base, ...pace, ...saving };
}
