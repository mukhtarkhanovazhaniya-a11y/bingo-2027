// Личная часть цели: зачем, следующий шаг, «если… то…», ответ на вопрос и число.
import { setAnswer, setNote, setTarget } from '../logic/doc.js';
import { h } from './dom.js';
import { parseNumber } from './text.js';

export const nextStepOf = (doc, goal, state) => doc.notes[goal.id]?.nextStep || state?.nextStep || goal.suggested?.firstStep || '';
export const ifThenOf = (doc, goal) => doc.notes[goal.id]?.ifThen || goal.suggested?.ifThen || '';
export const needsNumber = (goal) => goal.target == null && ['counter', 'savings'].includes(goal.type);

export const errorLine = () => h('p', { class: 'error', role: 'alert', hidden: true });
export function showError(line, text) { line.textContent = text ?? ''; line.hidden = !text; }

export const numberField = (goal) => h('label', {}, goal.type === 'savings' ? 'Сумма, ₸, когда узнаешь' : 'Число, когда узнаешь',
  h('input', { name: 'target', type: 'text', inputmode: 'numeric', autocomplete: 'off', maxlength: 15 }));

export function noteForm(ctx, goal, { state, withNumber = false, onSaved } = {}) {
  const { doc, today } = ctx;
  const error = errorLine();
  const area = (name, label, value, max = 300) => h('label', {}, label, h('textarea', { name, maxlength: max, value }));
  const save = (event) => {
    event.preventDefault();
    const d = new FormData(event.target);
    const problem = ctx.change((next) => {
      next = setNote(next, goal.id, { why: d.get('why'), nextStep: d.get('step'), ifThen: d.get('ifThen') });
      const answer = d.get('answer')?.trim();
      if (answer && answer !== String(doc.answers[goal.id] ?? '')) next = setAnswer(next, goal.id, answer);
      if (d.get('target')?.trim()) next = setTarget(next, goal.id, parseNumber(d.get('target')), today);
      return next;
    }, 'Сохранено');
    showError(error, problem);
    if (!problem) onSaved?.();
  };
  return h('form', { class: 'stack', onsubmit: save },
    area('why', 'Зачем мне это', doc.notes[goal.id]?.why ?? ''),
    area('step', 'Следующий шаг', nextStepOf(doc, goal, state)),
    area('ifThen', 'План «если… то…»', ifThenOf(doc, goal)),
    goal.openQuestion && typeof doc.answers[goal.id] !== 'number' && area('answer', goal.openQuestion.ask, doc.answers[goal.id] ?? '', 500),
    withNumber && needsNumber(goal) && numberField(goal),
    error, h('button', { type: 'submit', class: 'primary' }, 'Сохранить'));
}
