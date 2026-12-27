// Прогресс цели. Всегда считается из журнала записей и нигде не хранится.
import { addDays, daysBetween, monthOf, weekStart } from './dates.js';

// Цели, привязанные к календарю: считаются только дни, недели и месяцы от start до deadline.
export const PERIOD_TYPES = ['daily', 'weekly_minutes', 'weekly_check', 'monthly', 'monthly_money'];
// Цели, для которых формула темпа не имеет смысла (решение 5).
export const NO_PACE_TYPES = ['steps', 'score', 'labs'];
// Так в файле целей обозначено, что единица измерения ещё не выбрана.
export const UNIT_NOT_SET = 'как в бланке лаборатории';

const byDate = (a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : a.createdAt - b.createdAt);

// Записи этой цели, которые засчитываются на сегодня, по порядку времени.
function countedEntries(goal, log, today) {
  return log
    .filter((e) => e.goalId === goal.id && e.date <= today
      && (goal.earlyAllowed || e.date >= goal.start)
      && (!PERIOD_TYPES.includes(goal.type) || e.date <= goal.deadline))
    .sort(byDate);
}

// Засчитан ли месяц: от минимальной суммы или от нужного процента дохода.
export function monthCounts(goal, amount, income) {
  const byAmount = amount >= goal.minAmount;
  const byIncome = Boolean(goal.orIncomePercent) && income > 0
    && amount * 100 >= income * goal.orIncomePercent;
  return { counts: byAmount || byIncome, ideal: goal.idealAmount != null && amount >= goal.idealAmount };
}

const filled = (v) => v != null && String(v).trim() !== '';
// Одна и та же единица бывает записана по-русски и латиницей. Сами числа не пересчитываем.
const UNIT_NAMES = { 'ng/ml': 'нг/мл', 'ug/l': 'мкг/л', 'µg/l': 'мкг/л', 'μg/l': 'мкг/л', 'mcg/l': 'мкг/л', 'nmol/l': 'нмоль/л', 'pmol/l': 'пмоль/л' };
const plainUnit = (u) => { const s = String(u).toLowerCase().replace(/[\s.]/g, ''); return UNIT_NAMES[s] ?? s; };
export const sameUnit = (a, b) => plainUnit(a) === plainUnit(b);

function sumBy(entries, keyOf) {
  const sums = new Map();
  for (const e of entries) sums.set(keyOf(e), (sums.get(keyOf(e)) ?? 0) + e.value);
  return sums;
}

// Простой счёт: у каждого засчитанного события есть дата.
function counted(goal, dates) {
  const sorted = [...dates].sort();
  const hit = goal.target != null && sorted.length >= goal.target;
  return {
    done: sorted.length,
    fraction: goal.target ? sorted.length / goal.target : 0,
    isDone: hit,
    achievedOn: hit ? sorted[goal.target - 1] : null,
  };
}

const rules = {
  daily(goal, entries, today) {
    const marks = new Map(entries.map((e) => [e.date, e.value]));
    const yes = [...marks].filter(([, v]) => v === true).map(([d]) => d);
    // Для сна сегодняшний вечер ещё не наступил, поэтому считаем дни до вчера.
    let last = goal.logNextMorning ? addDays(today, -1) : today;
    if (last > goal.deadline) last = goal.deadline;
    const passed = Math.max(0, daysBetween(goal.start, last) + 1);
    const marked = [...marks.keys()].filter((d) => d <= last).length;
    return {
      ...counted(goal, yes),
      days: { yes: yes.length, no: marks.size - yes.length, unmarked: passed - marked },
      markedDays: marks,
    };
  },

  weekly_minutes(goal, entries) {
    const minutes = sumBy(entries, (e) => weekStart(e.date));
    const good = [...minutes].filter(([, m]) => m >= goal.weeklyMinutes).map(([w]) => w);
    return { ...counted(goal, good), minutes, closedPeriods: new Set(good) };
  },

  weekly_check(goal, entries) {
    const weeks = new Map(entries.map((e) => [weekStart(e.date), e.value]));
    const good = [...weeks].filter(([, v]) => v === true).map(([w]) => w);
    return { ...counted(goal, good), weeks, closedPeriods: new Set(weeks.keys()) };
  },

  counter: (goal, entries) => counted(goal, entries.map((e) => e.date)),
  pipeline: (goal, entries) => counted(goal, entries.map((e) => e.date)),

  table(goal, entries) {
    const full = entries.filter((e) => goal.fields.every((f) => filled(e.fields?.[f])));
    return { ...counted(goal, full.map((e) => e.date)), incomplete: entries.length - full.length };
  },

  monthly(goal, entries) {
    const first = new Map();
    for (const e of entries) if (e.kind === 'item' && !first.has(monthOf(e.date))) first.set(monthOf(e.date), e.date);
    const c = counted(goal, first.values());
    const ready = goal.prerequisite ? entries.find((e) => e.kind === 'prerequisite') : null;
    const prerequisiteDone = !goal.prerequisite || Boolean(ready);
    const isDone = c.isDone && prerequisiteDone;
    return {
      ...c, isDone, prerequisiteDone,
      achievedOn: isDone ? [c.achievedOn, ready?.date ?? ''].sort()[1] : null,
      closedPeriods: new Set(first.keys()),
    };
  },

  monthly_money(goal, entries) {
    const deposits = sumBy(entries.filter((e) => e.kind === 'deposit'), (e) => monthOf(e.date));
    const income = new Map(entries.filter((e) => e.kind === 'income').map((e) => [monthOf(e.date), e.value]));
    const months = new Map();
    for (const [m, amount] of deposits) months.set(m, { amount, income: income.get(m), ...monthCounts(goal, amount, income.get(m)) });
    const good = [...months].filter(([, r]) => r.counts).map(([m]) => m);
    return { ...counted(goal, good), months, closedPeriods: new Set(good) };
  },

  savings(goal, entries) {
    let saved = 0;
    let achievedOn = null;
    for (const e of entries) {
      saved += e.kind === 'withdrawal' ? -e.value : e.value;
      if (goal.target == null || saved < goal.target) achievedOn = null;
      else achievedOn ??= e.date;
    }
    return { done: saved, fraction: goal.target ? saved / goal.target : 0, isDone: achievedOn != null, achievedOn };
  },

  steps(goal, entries) {
    const when = new Map(entries.map((e) => [e.value, e.date]));
    const done = goal.steps.filter((s) => when.has(s)).length;
    const last = when.get(goal.steps.at(-1)) ?? null;
    return {
      done, fraction: last ? 1 : done / goal.steps.length, isDone: last != null, achievedOn: last,
      nextStep: last ? null : goal.steps.find((s) => !when.has(s)),
    };
  },

  score(goal, entries) {
    const official = entries.filter((e) => e.fields?.official === true);
    const good = official.find((e) => e.value >= goal.target);
    return {
      done: official.length ? Math.max(...official.map((e) => e.value)) : 0,
      fraction: good ? 1 : 0, isDone: Boolean(good), achievedOn: good?.date ?? null,
      last: entries.at(-1) ?? null,
    };
  },

  // Только сравнение чисел с целью. Никаких выводов о здоровье и пересчёта единиц.
  labs(goal, entries) {
    const metrics = {};
    const dates = [];
    for (const m of goal.metrics) {
      const e = entries.filter((x) => x.fields?.[m.id]).at(-1);
      const got = e?.fields[m.id];
      if (!got) metrics[m.id] = 'missing';
      else if (!filled(m.unit) || m.unit === UNIT_NOT_SET) metrics[m.id] = 'goal_unit_unknown';
      else if (!filled(got.unit) || !sameUnit(got.unit, m.unit)) metrics[m.id] = 'unit_mismatch';
      else metrics[m.id] = got.value >= m.min ? 'ok' : 'below';
      if (e) dates.push(e.date);
    }
    const ok = Object.values(metrics).filter((s) => s === 'ok').length;
    const isDone = ok === goal.metrics.length;
    return { done: ok, fraction: ok / goal.metrics.length, isDone, achievedOn: isDone ? dates.sort().at(-1) : null, metrics };
  },
};

export function progress(goal, log, today) {
  const entries = countedEntries(goal, log, today);
  const r = rules[goal.type](goal, entries, today);
  return { ...r, fraction: Math.min(1, Math.max(0, r.fraction)), hasEntryToday: entries.some((e) => e.date === today) };
}
