// Результаты: экзамен с баллами по частям и анализы.
// Только хранение и сравнение чисел. Никаких выводов о здоровье и пересчёта единиц.
import { sameUnit, UNIT_NOT_SET } from './progress.js';

const byNewest = (a, b) => b.date.localeCompare(a.date) || b.createdAt - a.createdAt;
export const isBand = (n) => Number.isFinite(n) && n >= 0 && n <= 9 && Number.isInteger(n * 2);

// Общий балл: среднее четырёх частей, округлённое до половины. Четверть и три четверти округляются вверх.
export function overallScore(parts) {
  if (!parts.length || !parts.every(isBand)) return null;
  return Math.floor((parts.reduce((a, b) => a + b, 0) / parts.length) * 2 + 0.5) / 2;
}

export const attempts = (goal, log) => log.filter((e) => e.goalId === goal.id && e.kind === 'exam').sort(byNewest);

// Самые низкие части попытки. Пусто, если части не внесены или все равны.
export function weakest(goal, entry) {
  const known = goal.parts.filter((p) => isBand(entry.fields?.[p]));
  if (known.length < 2) return [];
  const low = Math.min(...known.map((p) => entry.fields[p]));
  const list = known.filter((p) => entry.fields[p] === low);
  return list.length === known.length ? [] : list;
}

// Самый высокий балл, который просят программы из таблицы магистратур.
export function askedScore(doc) {
  const goal = doc.goals.find((g) => g.type === 'table');
  const field = goal?.fields.find((f) => f.startsWith('балл'));
  if (!field) return null;
  const list = doc.log.filter((e) => e.goalId === goal.id).map((e) => Number(String(e.fields?.[field] ?? '').trim().replace(',', '.'))).filter((n) => n > 0 && isBand(n));
  return list.length ? Math.max(...list) : null;
}

const hasUnit = (u) => typeof u === 'string' && u.trim() !== '' && u !== UNIT_NOT_SET;

// По каждому показателю: единица цели, последний результат, прошлые результаты.
export function labView(goal, log) {
  const rows = log.filter((e) => e.goalId === goal.id && e.kind === 'lab').sort(byNewest);
  return goal.metrics.map((m) => {
    const values = rows.filter((e) => e.fields?.[m.id]).map((e) => ({ date: e.date, ...e.fields[m.id] }));
    return { metric: m, unit: hasUnit(m.unit) ? m.unit : null, last: values[0] ?? null, before: values.slice(1) };
  });
}

// Единица, которую удобно подставить в форму: из прошлого бланка или из цели.
export const usualUnit = (view) => view.last?.unit || view.unit || '';

export function setUnits(doc, goalId, units) {
  return {
    ...doc, goals: doc.goals.map((g) => (g.id !== goalId ? g : {
      ...g, metrics: g.metrics.map((m) => (typeof units[m.id] === 'string' ? { ...m, unit: units[m.id].trim() || UNIT_NOT_SET } : m)),
    })),
  };
}

export { sameUnit };
