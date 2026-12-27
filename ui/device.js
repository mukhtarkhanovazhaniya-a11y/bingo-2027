// Всё, что зависит от телефона: установка, сохранение файла, работа без интернета, обновления.
export const isInstalled = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
export const isApple = () => /iPhone|iPad|iPod/.test(navigator.userAgent) || (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);

// На iPhone открывается «Поделиться», где есть «Сохранить в Файлы». В остальных браузерах файл скачивается.
// false, если окно закрыли, ничего не сохранив.
export async function saveFile(name, text, type = 'application/json') {
  const file = new File([text], name, { type });
  if (matchMedia('(pointer: coarse)').matches && navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file] }); return true; } catch (e) { if (e.name === 'AbortError') return false; }
  }
  const link = document.createElement('a');
  link.href = URL.createObjectURL(file);
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(link.href), 60000);
  return true;
}

// Просим браузер не очищать данные при нехватке места.
export async function keepData() {
  try { return await navigator.storage.persist(); } catch { return false; }
}

export async function appInfo() {
  let version = null;
  let kept = false;
  try { version = (await caches.keys()).find((k) => k.startsWith('bingo-app-'))?.slice(10) ?? null; } catch { /* без копии приложения */ }
  try { kept = await navigator.storage.persisted(); } catch { /* браузер не сообщает */ }
  return { version, kept };
}

// Кнопка установки в Chrome. На iPhone такой кнопки нет, там нужна инструкция.
let installEvent = null;
export function watchInstall(onChange) {
  addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); installEvent = e; onChange(); });
  addEventListener('appinstalled', () => { installEvent = null; onChange(); });
}
export const canInstall = () => installEvent !== null;
export async function install() {
  const event = installEvent;
  installEvent = null;
  await event?.prompt();
}

// Включает работу без интернета. onReady получает функцию, которая включает новую версию.
export async function startOffline(onReady) {
  let workers;
  try { workers = navigator.serviceWorker; } catch { return; } // внутри чужой страницы запрещено
  if (!workers || !location.protocol.startsWith('http')) return;
  let asked = false;
  workers.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  try {
    const reg = await workers.register('sw.js', { updateViaCache: 'none' });
    const offer = () => { if (reg.waiting && workers.controller) onReady(() => { asked = true; reg.waiting?.postMessage('update'); }); };
    offer();
    reg.addEventListener('updatefound', () => reg.installing?.addEventListener('statechange', offer));
    // После работы без интернета браузер откладывает поиск обновлений, поэтому спрашиваем сами.
    reg.update().catch(() => {});
    // Приложение на телефоне может не закрываться неделями, поэтому проверяем при возвращении.
    let checked = Date.now();
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || Date.now() - checked < 3600000) return;
      checked = Date.now();
      reg.update().catch(() => {});
    });
  } catch { /* без интернета приложение не откроется, но остальное работает */ }
}
