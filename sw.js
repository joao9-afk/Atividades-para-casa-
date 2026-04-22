// ── Service Worker: Atividades para Casa ──
const CACHE_NAME = 'atividades-v1';
const ASSETS = ['./index.html', './manifest.json'];

// ── Install ──
self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME).then(c => c.addAll(ASSETS)).then(() => self.skipWaiting())
  );
});

// ── Activate ──
self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys().then(keys =>
      Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
    ).then(() => self.clients.claim())
  );
});

// ── Fetch (cache-first) ──
self.addEventListener('fetch', e => {
  e.respondWith(
    caches.match(e.request).then(r => r || fetch(e.request).catch(() => caches.match('./index.html')))
  );
});

// ── Notification click ──
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
      for (const c of list) {
        if (c.url.includes('index.html') || c.url.endsWith('/')) {
          return c.focus();
        }
      }
      return clients.openWindow('./index.html');
    })
  );
});

// ── Periodic background check (via message from page) ──
self.addEventListener('message', e => {
  if (e.data && e.data.type === 'SCHEDULE_NOTIFICATION') {
    const { tasks, alarmTime } = e.data;
    scheduleNotification(tasks, alarmTime);
  }
  if (e.data && e.data.type === 'SHOW_NOW') {
    const { tasks } = e.data;
    fireNotification(tasks);
  }
});

function fireNotification(tasks) {
  const pending = (tasks || []).filter(t => !t.done);
  const now = new Date(); now.setHours(0,0,0,0);
  const urgent = pending.filter(t => {
    const d = new Date(t.date + 'T00:00:00');
    return Math.round((d - now) / 864e5) <= 1;
  });

  let body, tag;
  if (pending.length === 0) {
    body = 'Nenhuma atividade pendente hoje. Ótimo! 🎉';
    tag  = 'all-done';
  } else {
    const names = pending.slice(0,3).map(t => `• ${t.title}`).join('\n');
    const extra = pending.length > 3 ? `\n…e mais ${pending.length - 3}` : '';
    body = (urgent.length ? `⚡ ${urgent.length} urgente(s)!\n` : '') + names + extra;
    tag  = 'daily-summary';
  }

  self.registration.showNotification('📚 Atividades para Casa', {
    body,
    tag,
    icon: './icon-192.png',
    badge: './icon-192.png',
    vibrate: [200, 100, 200],
    actions: [
      { action: 'open', title: '📖 Abrir app' },
      { action: 'dismiss', title: 'Fechar' }
    ],
    data: { url: './index.html' }
  });
}

// Alarm scheduling via setTimeout inside SW (persists while SW alive)
let _alarmTimeout = null;

function scheduleNotification(tasks, alarmTime) {
  if (_alarmTimeout) clearTimeout(_alarmTimeout);
  if (!alarmTime) return;

  const [h, m] = alarmTime.split(':').map(Number);
  const now    = new Date();
  const target = new Date();
  target.setHours(h, m, 0, 0);
  if (target <= now) target.setDate(target.getDate() + 1);

  const ms = target - now;
  _alarmTimeout = setTimeout(() => {
    fireNotification(tasks);
    scheduleNotification(tasks, alarmTime); // reschedule
  }, ms);
}
