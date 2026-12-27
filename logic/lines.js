// Линии бинго. Линия собрана, когда погашены все пять её марок.

export const completedLines = (lines, stamped) =>
  lines.filter((l) => l.goals.every((id) => stamped.includes(id))).map((l) => l.id);

// Ближайшая линия: меньше всего непогашенных марок, при равенстве выше средний прогресс.
// Линии с отпущенной целью не предлагаются (решение 6).
export function nearestLine(lines, { stamped = [], released = [], fractions = {} }) {
  const open = lines
    .filter((l) => !l.goals.some((id) => released.includes(id)))
    .map((l) => ({
      id: l.id,
      left: l.goals.filter((id) => !stamped.includes(id)).length,
      average: l.goals.reduce((sum, id) => sum + (stamped.includes(id) ? 1 : fractions[id] ?? 0), 0) / l.goals.length,
    }))
    .filter((l) => l.left > 0)
    .sort((a, b) => a.left - b.left || b.average - a.average);
  return open[0] ?? null;
}
