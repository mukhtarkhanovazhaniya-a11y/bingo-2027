// Проверка данных: записи журнала и целого документа.
import { isDay } from './dates.js';
import { isBand, overallScore } from './results.js';

const isObject = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const isAmount = (v) => Number.isFinite(v) && v > 0;
const isText = (v) => typeof v === 'string' && v.trim() !== '';

// Какие записи бывают у каждого типа цели и какое значение в них допустимо.
const flag = (v) => typeof v === 'boolean';
const none = (v) => v == null;
const KINDS = {
  daily: { mark: flag },
  weekly_minutes: { minutes: (v) => isAmount(v) && v <= 1440 },
  weekly_check: { week: flag },
  counter: { item: none },
  monthly: { item: none, prerequisite: (v) => v === true },
  monthly_money: { deposit: isAmount, income: isAmount },
  savings: { deposit: isAmount, withdrawal: isAmount },
  pipeline: { item: none },
  table: { item: none },
  steps: { step: (v, goal) => goal.steps.includes(v) },
  score: { exam: isBand },
  labs: { lab: none },
};

// Возвращает текст ошибки или null.
export function entryError(goal, e) {
  if (!goal) return 'Такой цели нет';
  if (!isDay(e.date)) return 'Проверь дату';
  const check = Object.hasOwn(KINDS[goal.type], e.kind) ? KINDS[goal.type][e.kind] : null;
  if (!check) return 'Такая запись не подходит этой цели';
  if (e.kind === 'income' && !goal.orIncomePercent) return 'Для этой цели доход не нужен';
  if (!check(e.value, goal)) return 'Проверь значение';
  if (e.fields != null && !isObject(e.fields)) return 'Проверь поля записи';
  if (goal.type === 'score') {
    const parts = (goal.parts ?? []).map((p) => e.fields?.[p]).filter((v) => v != null);
    if (!parts.every(isBand)) return 'Проверь баллы по частям';
    const total = parts.length === goal.parts?.length ? overallScore(parts) : null;
    if (total !== null && total !== e.value) return `По четырём частям получается ${total.toFixed(1)}. Проверь баллы`;
  }
  if (goal.type === 'labs') {
    const got = goal.metrics.map((m) => e.fields?.[m.id]).filter((v) => v != null);
    if (!got.length || !got.every((v) => isObject(v) && Number.isFinite(v.value) && v.value >= 0)) return 'Впиши хотя бы один показатель числом';
  }
  return null;
}

function goalError(g) {
  if (!isObject(g) || !isText(g.id)) return 'цель без названия';
  if (!Object.hasOwn(KINDS, g.type)) return `${g.id}: неизвестный тип`;
  if (!isDay(g.start) || !isDay(g.deadline) || g.deadline < g.start) return `${g.id}: проверь даты`;
  if (g.needBy != null && !isDay(g.needBy)) return `${g.id}: проверь дату накоплений`;
  if (g.target != null && !isAmount(g.target)) return `${g.id}: проверь число`;
  if (g.type === 'steps' && !(Array.isArray(g.steps) && g.steps.length && g.steps.every(isText))) return `${g.id}: нет шагов`;
  if (g.type === 'table' && !Array.isArray(g.fields)) return `${g.id}: нет полей`;
  if (g.type === 'labs' && !(Array.isArray(g.metrics) && g.metrics.length && g.metrics.every((m) => isObject(m) && isText(m.id) && Number.isFinite(m.min)))) return `${g.id}: нет показателей`;
  if (g.type === 'weekly_minutes' && !isAmount(g.weeklyMinutes)) return `${g.id}: нет минут`;
  if (g.type === 'monthly_money' && !isAmount(g.minAmount)) return `${g.id}: нет суммы`;
  const mustHaveTarget = !['counter', 'savings', 'steps', 'labs'].includes(g.type);
  if (mustHaveTarget && g.target == null) return `${g.id}: нет числа`;
  return null;
}

// Цели и линии. Возвращает список ошибок, пустой список значит «всё хорошо».
export function goalsErrors(d) {
  if (!isObject(d)) return ['Это не файл трекера'];
  if (!Number.isInteger(d.schemaVersion) || d.schemaVersion < 1) return ['В файле нет версии данных'];
  if (!Array.isArray(d.goals) || !d.goals.length) return ['В файле нет целей'];
  const errors = d.goals.map(goalError).filter(Boolean);
  if (errors.length) return errors;
  const ids = new Set(d.goals.map((g) => g.id));
  if (ids.size !== d.goals.length) errors.push('Цели повторяются');
  if (!Array.isArray(d.lines) || !d.lines.every((l) => isObject(l) && isText(l.id)
    && Array.isArray(l.goals) && l.goals.length && l.goals.every((id) => ids.has(id)))) errors.push('Проверь линии');
  return errors;
}

export function docErrors(d) {
  const errors = goalsErrors(d);
  if (errors.length) return errors;
  const goals = new Map(d.goals.map((g) => [g.id, g]));
  for (const key of ['log', 'focus', 'reviews', 'stamped', 'months'])
    if (!Array.isArray(d[key]) || !d[key].every(isObject)) errors.push(`Повреждён раздел ${key}`);
  for (const key of ['answers', 'settings', 'notes']) if (!isObject(d[key])) errors.push(`Повреждён раздел ${key}`);
  if (errors.length) return errors;
  const seen = new Set();
  for (const e of d.log) {
    const problem = !isText(e.id) || seen.has(e.id) ? 'запись без номера или повторяется' : entryError(goals.get(e.goalId), e);
    if (problem) errors.push(`Журнал: ${problem}`);
    seen.add(e.id);
  }
  if (!d.focus.every((f) => isDay(f.weekStart) && Array.isArray(f.items) && f.items.length <= 3 && f.items.every((i) => isObject(i) && goals.has(i.goalId)))) errors.push('Проверь фокусы недели');
  if (!d.reviews.every((r) => isDay(r.weekStart))) errors.push('Проверь обзоры недели');
  if (!d.months.every((m) => /^\d{4}-\d{2}$/.test(m.month))) errors.push('Проверь открытки месяца');
  if (!d.lines.every((l) => l.rewardedOn == null || isDay(l.rewardedOn))) errors.push('Проверь награды');
  if (!d.stamped.every((s) => goals.has(s.goalId) && isDay(s.date))) errors.push('Проверь погашенные марки');
  return errors;
}
