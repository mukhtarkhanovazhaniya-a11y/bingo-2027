// Резервная копия: когда пора сделать новую и чем файл отличается от данных на устройстве.
import { daysBetween, logicalDay } from './dates.js';

const BACKUP_DAYS = 14;

// Сколько дней нет копии. null, если записей ещё нет и терять нечего.
export function daysWithoutBackup(doc, today) {
  const last = doc.settings.lastBackupAt;
  if (last) return Math.max(0, daysBetween(last, today));
  if (!doc.log.length) return null;
  return Math.max(0, daysBetween(logicalDay(new Date(Math.min(...doc.log.map((e) => e.createdAt)))), today));
}

export const backupDue = (doc, today) => (daysWithoutBackup(doc, today) ?? 0) > BACKUP_DAYS;

export const backupName = (today) => `bingo-${today}.backup.json`;

const byKey = (list, key) => new Map(list.map((x) => [x[key], JSON.stringify(x)]));
function compare(mine, theirs) {
  const count = (map, test) => [...map].filter(test).length;
  return {
    added: count(theirs, ([k]) => !mine.has(k)),
    changed: count(theirs, ([k, v]) => mine.has(k) && mine.get(k) !== v),
    removed: count(mine, ([k]) => !theirs.has(k)),
  };
}
const notesOf = (doc) => new Map(Object.entries({ ...doc.notes, ...Object.fromEntries(Object.entries(doc.answers).map(([k, v]) => [`?${k}`, v])) }).map(([k, v]) => [k, JSON.stringify(v)]));
const summary = (doc) => ({
  entries: doc.log.length, stamped: doc.stamped.length,
  last: doc.log.reduce((max, e) => (e.date > max ? e.date : max), '') || null,
});

// Что изменится, если заменить current на next. current может быть null.
export function compareDocs(current, next) {
  const mine = current ?? { log: [], stamped: [], goals: [], lines: [], notes: {}, answers: {}, focus: [], reviews: [] };
  const list = {
    log: compare(byKey(mine.log, 'id'), byKey(next.log, 'id')),
    stamped: compare(byKey(mine.stamped, 'goalId'), byKey(next.stamped, 'goalId')),
    goals: compare(byKey([...mine.goals, ...mine.lines], 'id'), byKey([...next.goals, ...next.lines], 'id')),
    notes: compare(notesOf(mine), notesOf(next)),
    weeks: compare(byKey([...mine.focus.map((x) => ({ ...x, k: `f${x.weekStart}` })), ...mine.reviews.map((x) => ({ ...x, k: `r${x.weekStart}` }))], 'k'),
      byKey([...next.focus.map((x) => ({ ...x, k: `f${x.weekStart}` })), ...next.reviews.map((x) => ({ ...x, k: `r${x.weekStart}` }))], 'k')),
  };
  return { ...list, now: current && summary(current), file: summary(next), same: Object.values(list).every((c) => !c.added && !c.changed && !c.removed) };
}
