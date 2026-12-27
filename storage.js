// Единственное место, которое читает и пишет память устройства.
import { compareDocs } from './logic/backup.js';
import { createDoc } from './logic/doc.js';
import { migrate, SCHEMA_VERSION } from './logic/migrate.js';
import { docErrors, goalsErrors } from './logic/validate.js';

const keysFor = (name) => ({ main: `${name}:doc`, previous: `${name}:previous`, broken: `${name}:broken` });
export const KEYS = keysFor('bingo');

// Текст → проверенный документ. При любой проблеме бросает ошибку и ничего не меняет.
function parseDoc(text) {
  let data;
  try { data = JSON.parse(text); } catch { throw new Error('Файл повреждён или это не файл трекера'); }
  const isGoalsFile = data != null && typeof data === 'object' && !('log' in data);
  const early = isGoalsFile ? goalsErrors(data) : [];
  if (early.length) throw new Error(early[0]);
  if (isGoalsFile && data.schemaVersion > SCHEMA_VERSION) throw new Error('Этот файл новее приложения. Обнови приложение');
  const doc = migrate(isGoalsFile ? createDoc(data) : data);
  const errors = docErrors(doc);
  if (errors.length) throw new Error(errors[0]);
  return { doc, isGoalsFile };
}

// name отделяет пробный режим от настоящих данных.
export function createStorage(backend = globalThis.localStorage, name = 'bingo') {
  const KEYS = keysFor(name);
  let undoable = null; // текст нашей последней записи: отменить можно только её

  function load() {
    const main = backend.getItem(KEYS.main);
    const previous = backend.getItem(KEYS.previous);
    if (main === null && previous === null) return { status: 'empty', doc: null };
    let error;
    if (main !== null) {
      try { return { status: 'ok', doc: parseDoc(main).doc }; } catch (e) { error = e; }
      // Данные от более новой версии целы, просто это приложение их не понимает.
      if (/новее/.test(error.message)) return { status: 'error', doc: null, message: error.message };
    }
    try {
      const { doc } = parseDoc(previous);
      return { status: 'recovered', doc };
    } catch (e) {
      return { status: 'error', doc: null, message: (error ?? e).message };
    }
  }

  function write(doc, status) {
    const errors = docErrors(doc);
    if (errors.length) throw new Error(errors[0]);
    const text = JSON.stringify(doc);
    const main = backend.getItem(KEYS.main);
    // Повреждённую версию в запасные не кладём, иначе потеряем хорошую. Откладываем её отдельно.
    if (status === 'ok') backend.setItem(KEYS.previous, main);
    else if (main !== null) backend.setItem(KEYS.broken, main);
    backend.setItem(KEYS.main, text);
    undoable = { text, before: status === 'recovered' ? backend.getItem(KEYS.previous) : main };
    return doc;
  }

  // change получает свежий документ и возвращает новый.
  function update(change) {
    const { status, doc, message } = load();
    if (!doc) throw new Error(message ?? 'Сначала загрузи цели');
    return write(change(doc), status);
  }

  // Отмена последнего действия. false, если отменять нечего или данные уже изменены в другом окне.
  function undo() {
    if (!undoable || backend.getItem(KEYS.main) !== undoable.text) return false;
    if (undoable.before === null) backend.removeItem(KEYS.main);
    else backend.setItem(KEYS.main, undoable.before);
    undoable = null;
    return true;
  }

  function readImport(text) {
    const { doc, isGoalsFile } = parseDoc(text);
    const current = load();
    if (isGoalsFile && current.status !== 'empty') throw new Error('Цели уже загружены. Для переноса данных нужна резервная копия');
    if (/новее/.test(current.message ?? '')) throw new Error(current.message);
    return { doc, current };
  }

  // Что изменится, если загрузить файл. Ничего не записывает.
  function previewImport(text) {
    try {
      const { doc, current } = readImport(text);
      return { ok: true, ...compareDocs(current.doc, doc) };
    } catch (e) {
      return { ok: false, message: e.message };
    }
  }

  function importText(text) {
    const { doc, current } = readImport(text);
    return write(doc, current.status);
  }

  function exportText() {
    const { doc, message } = load();
    if (!doc) throw new Error(message ?? 'Сохранять пока нечего');
    return JSON.stringify(doc, null, 2);
  }

  return { load, update, undo, previewImport, importText, exportText };
}
