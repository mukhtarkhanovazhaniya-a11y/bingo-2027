// Доска марок: состояние каждой марки, линии и маленькие праздники.
import { completedLines, nearestLine } from './lines.js';
import { goalState } from './pace.js';

// stamped: погашена, released: отпущена, ready: готова к гашению, going: в пути, idle: не начата.
export function stampOf(doc, goal, today) {
  const state = goalState(goal, doc.log, today);
  const stamp = doc.stamped.find((s) => s.goalId === goal.id) ?? null;
  const started = doc.log.some((e) => e.goalId === goal.id && e.date <= today && (goal.earlyAllowed || e.date >= goal.start));
  const look = stamp ? 'stamped' : state.status === 'released' ? 'released' : state.status === 'done' ? 'ready' : started ? 'going' : 'idle';
  return { goal, state, stamp, look };
}

export function board(doc, today) {
  const stamps = doc.goals.map((g) => stampOf(doc, g, today)).sort((a, b) => a.goal.row - b.goal.row || a.goal.col - b.goal.col);
  const stamped = doc.stamped.map((s) => s.goalId);
  const complete = completedLines(doc.lines, stamped);
  const nearest = nearestLine(doc.lines, {
    stamped,
    released: doc.goals.filter((g) => g.released).map((g) => g.id),
    fractions: Object.fromEntries(stamps.map((s) => [s.goal.id, s.state.fraction])),
  });
  return {
    stamps, nearest: nearest && { ...nearest, line: doc.lines.find((l) => l.id === nearest.id) },
    lines: doc.lines.map((line) => ({
      line, complete: complete.includes(line.id), left: line.goals.filter((id) => !stamped.includes(id)),
      blocked: line.goals.some((id) => doc.goals.find((g) => g.id === id).released),
    })),
  };
}

// Линии, которые собрались именно этим гашением.
export function newLines(before, after) {
  const ids = (doc) => completedLines(doc.lines, doc.stamped.map((s) => s.goalId));
  const old = ids(before);
  return after.lines.filter((l) => ids(after).includes(l.id) && !old.includes(l.id));
}

const band = (state) => (state.isDone ? 100 : state.fraction >= 0.75 ? 75 : state.fraction >= 0.5 ? 50 : state.fraction >= 0.25 ? 25 : 0);

// Какой рубеж цель прошла этой записью: 25, 50, 75, 100 или null.
export function milestone(before, after, today) {
  const old = new Map(before.log.map((e) => [e.id, e]));
  const touched = new Set(after.log.filter((e) => JSON.stringify(e) !== JSON.stringify(old.get(e.id))).map((e) => e.goalId));
  for (const id of touched) {
    if (after.stamped.some((s) => s.goalId === id)) continue;
    const at = (doc) => band(goalState(doc.goals.find((g) => g.id === id), doc.log, today));
    if (at(after) > at(before)) return at(after);
  }
  return null;
}

// Наибольшее число, которое ещё достижимо. Только для целей, привязанных к календарю.
export const reachable = (state) => {
  const left = state.skipsLeft === undefined ? null : state.periodsLeft ?? state.daysLeft;
  return left === null ? null : state.done + left;
};
