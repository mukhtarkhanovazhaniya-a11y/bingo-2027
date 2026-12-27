// Деньги по месяцам. Только учёт: советов, куда и сколько вкладывать, здесь нет.
import { monthOf } from './dates.js';
import { monthCounts } from './progress.js';

const entriesOf = (goal, log, today) => log.filter((e) => e.goalId === goal.id && e.date <= today);
const signed = (e) => (e.kind === 'deposit' ? e.value : e.kind === 'withdrawal' ? -e.value : 0);

function monthsFrom(start, end) {
  const list = [];
  for (let [y, m] = start.split('-').map(Number); ;) {
    const month = `${y}-${String(m).padStart(2, '0')}`;
    if (month > end) return list;
    list.push(month);
    if (++m > 12) { m = 1; y++; }
  }
}

// Таблица месяцев для ежемесячных взносов.
// state: done засчитан, part отложено, но не хватает, empty ничего нет, future ещё не наступил.
export function monthTable(goal, log, today) {
  const now = monthOf(today);
  const list = entriesOf(goal, log, today).filter((e) => e.date >= goal.start && e.date <= goal.deadline);
  return monthsFrom(monthOf(goal.start), monthOf(goal.deadline)).map((month) => {
    const mine = list.filter((e) => monthOf(e.date) === month);
    const amount = mine.reduce((sum, e) => sum + signed(e), 0);
    const income = mine.findLast((e) => e.kind === 'income')?.value ?? null;
    const { counts, ideal } = monthCounts(goal, amount, income);
    // Сколько ещё отложить: до минимума и, если известен доход, до процента.
    const toAmount = Math.max(0, goal.minAmount - amount);
    const toPercent = goal.orIncomePercent && income ? Math.max(0, Math.ceil((income * goal.orIncomePercent) / 100) - amount) : null;
    return {
      month, amount, income, ideal, current: month === now, toAmount, toPercent,
      state: counts ? 'done' : month > now ? 'future' : amount > 0 ? 'part' : 'empty',
    };
  });
}

// Накопления: сколько прибавилось за каждый месяц, где были записи, и сколько всего стало.
export function savingMonths(goal, log, today) {
  const sums = new Map();
  for (const e of entriesOf(goal, log, today)) if (e.date >= goal.start || goal.earlyAllowed) sums.set(monthOf(e.date), (sums.get(monthOf(e.date)) ?? 0) + signed(e));
  let total = 0;
  return [...sums].sort((a, b) => a[0].localeCompare(b[0])).map(([month, change]) => ({ month, change, total: (total += change) }));
}

export const savedNow = (goal, log) => log.filter((e) => e.goalId === goal.id).reduce((sum, e) => sum + signed(e), 0);
