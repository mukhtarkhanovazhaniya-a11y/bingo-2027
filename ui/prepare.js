// Подготовка до 1 января: зачем мне это, первые шаги и ответы на вопросы.
import { formGoals, goalName } from '../logic/today.js';
import { art, h } from './dom.js';
import { noteForm } from './note-form.js';
import { pageHead } from './today.js';
import { capital } from './text.js';

const goalNote = (ctx, goal) => h('details', { class: 'stamp goal-note', open: ctx.openNote === goal.id, ontoggle: (e) => e.target.open && ctx.keep({ openNote: goal.id }) },
  h('summary', { id: `note-${goal.id}` }, art(goal), h('span', {}, capital(goalName(goal))), h('span', { class: 'muted' }, ctx.doc.notes[goal.id]?.why ? '✓ есть' : 'открыть')),
  noteForm(ctx, goal, { withNumber: true }));

export function prepareScreen(ctx) {
  const { doc, today } = ctx;
  const ready = doc.goals.filter((g) => doc.notes[g.id]?.why).length;
  return h('main', { class: 'page' },
    pageHead(doc, today),
    h('section', { class: 'stamp stack' }, h('h2', {}, 'Подготовка'),
      h('p', {}, 'Отмечать дни начнёшь 1 января. Пока можно записать, зачем тебе каждая цель и какой шаг будет первым. Всё сразу заполнять не нужно.'),
      h('p', { class: 'muted' }, `Заполнено ${ready} из ${doc.goals.length}`),
      formGoals(doc, today).length > 0 && h('button', { type: 'button', class: 'link', id: 'add-entry', onclick: () => ctx.openForm(today) }, 'Записать то, что уже есть: заявку, пробный экзамен или анализы')),
    h('div', { class: 'habits notes' }, doc.goals.map((g) => goalNote(ctx, g))));
}
