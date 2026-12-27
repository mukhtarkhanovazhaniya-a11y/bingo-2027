// Миграции: перевод старых данных в новый вид без потерь.

export const SCHEMA_VERSION = 6;

// Ключ: с какой версии переводим.
const STEPS = {
  // 1 → 2: появились личные заметки к целям («Зачем мне это» и следующий шаг).
  1: (doc) => ({ ...doc, notes: doc.notes ?? {} }),
  // 2 → 3: появились открытки месяца. В обзорах недели теперь помнится шаг, на котором остановились.
  2: (doc) => ({ ...doc, months: doc.months ?? [] }),
  // 3 → 4: в заметках может быть дата экзамена, у анализов единицы и вопросы врачу. Старое не меняется.
  3: (doc) => doc,
  // 4 → 5: у накоплений может быть своя дата, например день поездки. Старое не меняется.
  4: (doc) => doc,
  // 5 → 6: у линии может быть день, когда получена награда, в настройках время напоминаний. Старое не меняется.
  5: (doc) => doc,
};

export function migrate(doc, { steps = STEPS, target = SCHEMA_VERSION } = {}) {
  if (!Number.isInteger(doc?.schemaVersion)) throw new Error('В данных нет версии');
  if (doc.schemaVersion > target) throw new Error('Эти данные новее приложения. Обнови приложение');
  let next = doc;
  while (next.schemaVersion < target) {
    const from = next.schemaVersion;
    if (!steps[from]) throw new Error(`Нет перехода с версии ${from}`);
    next = { ...steps[from](structuredClone(next)), schemaVersion: from + 1 };
  }
  for (const key of ['log', 'stamped', 'reviews', 'focus', 'months'])
    if ((next[key]?.length ?? 0) < (doc[key]?.length ?? 0)) throw new Error(`Переход потерял записи: ${key}`);
  return next;
}
