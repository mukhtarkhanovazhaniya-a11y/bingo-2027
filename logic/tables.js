// Таблицы: заявки на работу и программы магистратуры. Строка таблицы это запись журнала с полями.
import { daysBetween, isDay } from './dates.js';

const CLOSED = 'отказ';
const text = (v) => (v == null ? '' : String(v).trim());
const byDay = (a, b) => (a && b ? a.localeCompare(b) : a ? -1 : b ? 1 : 0);
const rowsOf = (goal, log) => log.filter((e) => e.goalId === goal.id && e.kind === 'item');
const dayOf = (v) => (isDay(v) ? v : null);

// Заявки: сначала те, где ближе следующий шаг, потом без даты. Отказы отдельно.
export function applications(goal, log, today) {
  const rows = rowsOf(goal, log).map((entry) => {
    const next = dayOf(entry.fields?.['дата следующего шага']);
    return { entry, status: text(entry.fields?.['статус']) || goal.statuses[0], next, late: next !== null && next < today };
  });
  const open = rows.filter((r) => r.status !== CLOSED).sort((a, b) => byDay(a.next, b.next) || b.entry.date.localeCompare(a.entry.date) || b.entry.createdAt - a.entry.createdAt);
  return {
    open, closed: rows.filter((r) => r.status === CLOSED).sort((a, b) => b.entry.date.localeCompare(a.entry.date)),
    counts: goal.statuses.map((s) => [s, rows.filter((r) => r.status === s).length]).filter(([, n]) => n > 0),
  };
}

// Программы: сначала ближайший дедлайн, потом без дедлайна, прошедшие в конце.
export function programs(goal, log, today) {
  return rowsOf(goal, log).map((entry) => {
    const deadline = dayOf(entry.fields?.['дедлайн']);
    return {
      entry, deadline, missing: goal.fields.filter((f) => !text(entry.fields?.[f])),
      daysLeft: deadline ? daysBetween(today, deadline) : null,
    };
  }).sort((a, b) => ((a.daysLeft ?? 0) < 0) - ((b.daysLeft ?? 0) < 0) || byDay(a.deadline, b.deadline) || a.entry.createdAt - b.entry.createdAt);
}

// Ссылка, которую безопасно открыть. Адрес без https:// дополняем, всё подозрительное отбрасываем.
export function safeLink(value) {
  const raw = text(value);
  if (!raw || /\s/.test(raw)) return null;
  try {
    const url = new URL(/^[a-z][a-z\d+.-]*:/i.test(raw) ? raw : `https://${raw}`);
    return ['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.') ? url.href : null;
  } catch { return null; }
}
