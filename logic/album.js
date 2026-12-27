// Альбом года: открытки месяцев, погашенные марки и награды за линии.
import { monthOf } from './dates.js';
import { completedLines } from './lines.js';
import { yearEnd, yearStart } from './today.js';
import { monthCard, monthSummary } from './week.js';

const fail = (message) => { throw new Error(message); };

function monthsOf(doc, today) {
  const list = [];
  let [y, m] = yearStart(doc).split('-').map(Number);
  const last = monthOf(today < yearEnd(doc) ? today : yearEnd(doc));
  for (let month; (month = `${y}-${String(m).padStart(2, '0')}`) <= last; m === 12 ? (y++, m = 1) : m++) list.push(month);
  return list;
}

// Всё по порядку времени. Открытка месяца стоит после марок этого месяца.
// Прошедший месяц собирается сам, если в нём была хоть одна отметка. Текущий появляется, только если его подписали.
export function albumItems(doc, today) {
  const goals = new Map(doc.goals.map((g) => [g.id, g]));
  const months = monthsOf(doc, today).map((month) => ({ kind: 'month', key: `${month}-99`, month, card: monthCard(doc, month), summary: monthSummary(doc, month, today) }))
    .filter((i) => i.card || (i.month < monthOf(today) && i.summary.daysMarked > 0));
  const stamps = doc.stamped.map((s) => ({ kind: 'stamp', key: s.date, stamp: s, goal: goals.get(s.goalId) }));
  return [...months, ...stamps].sort((a, b) => a.key.localeCompare(b.key));
}

// Линии с наградами: open не собрана, ready собрана, taken награда получена.
export function rewards(doc) {
  const done = completedLines(doc.lines, doc.stamped.map((s) => s.goalId));
  return doc.lines.map((line) => ({
    line, left: line.goals.filter((id) => !doc.stamped.some((s) => s.goalId === id)).length,
    state: !done.includes(line.id) ? 'open' : line.rewardedOn ? 'taken' : 'ready',
  }));
}

export function setRewards(doc, texts) {
  return { ...doc, lines: doc.lines.map((l) => (typeof texts[l.id] === 'string' ? { ...l, reward: texts[l.id].trim() } : l)) };
}

export function takeReward(doc, lineId, day) {
  const item = rewards(doc).find((r) => r.line.id === lineId) ?? fail('Такой линии нет');
  if (day && item.state === 'open') fail('Линия ещё не собрана');
  return { ...doc, lines: doc.lines.map((l) => {
    if (l.id !== lineId) return l;
    const { rewardedOn, ...rest } = l;
    return day ? { ...rest, rewardedOn: day } : rest;
  }) };
}
