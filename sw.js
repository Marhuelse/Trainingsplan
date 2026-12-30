const V = 'trainingsplan-3';
const FILES = ['./', 'manifest.webmanifest', 'logo-192.png', 'logo-512.png', 'logo-maskable.png', 'badge.png'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim()));
});

// Seite: erst Netz (damit Updates ankommen), sonst Kopie. Alles andere: erst Kopie, sonst Netz.
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  if (e.request.mode === 'navigate') {
    e.respondWith(fetch(e.request).then(r => {
      if (r.ok) { const c = r.clone(); caches.open(V).then(x => x.put('./', c)); }
      return r;
    }).catch(() => caches.match('./')));
    return;
  }
  if (e.request.url.endsWith('.webmanifest')) {
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).catch(() => caches.match(e.request)));
    return;
  }
  e.respondWith(caches.match(e.request).then(m => m || fetch(e.request).then(r => {
    if (r.ok || r.type === 'opaque') { const c = r.clone(); caches.open(V).then(x => x.put(e.request, c)); }
    return r;
  })));
});

// ---------- Erinnerung: Der Text entsteht hier auf dem Handy, GitHub schickt nur ein Wecksignal ----------
const lesen = () => new Promise(res => {
  try {
    const q = indexedDB.open('tp', 1);
    q.onupgradeneeded = () => q.result.createObjectStore('kv');
    q.onerror = () => res(null);
    q.onsuccess = () => {
      const g = q.result.transaction('kv').objectStore('kv').get('state');
      g.onsuccess = () => res(g.result || null);
      g.onerror = () => res(null);
    };
  } catch { res(null); }
});
const p2 = n => String(n).padStart(2, '0');
const iso = d => `${d.getFullYear()}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
const NAMEN = { S: 'Studio', A: 'Home A', B: 'Home B', C: 'Home C', D: 'Home D' };
const typ = x => x[0] === 'S' ? 'S' : x;

function nachricht(s, d = new Date()) {
  const allgemein = { titel: 'Zeit für dein Training', text: 'Schau rein und such dir aus, was heute passt.' };
  if (!s || !s.goal || !s.done) return allgemein;
  const heute = iso(d), offen = { ...s.goal }, tag = (d.getDay() + 6) % 7;
  for (let i = 0; i < 7; i++) {
    const x = s.done[iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - tag + i))];
    if (x && offen[typ(x)] > 0) offen[typ(x)]--;
  }
  if (s.done[heute]) return { titel: 'Für heute geschafft', text: 'Stark, dein Training ist abgehakt.', leise: true };
  if (s.pick && s.pick.k === heute && s.pick.s === 'R') return { titel: 'Heute ist Pause', text: 'Erhol dich gut, morgen geht es weiter.', leise: true };
  const l = Object.keys(NAMEN).filter(k => offen[k] > 0).map(k => (offen[k] > 1 ? offen[k] + '× ' : '') + NAMEN[k]);
  if (!l.length) return { titel: 'Wochenziel geschafft', text: 'Alles erledigt. Ab jetzt ist jede Einheit extra.', leise: true };
  const gestern = s.done[iso(new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1))];
  const tipp = gestern && typ(gestern) === 'S' ? 'Gestern war Studio, heute passt etwas für zu Hause.' : offen.C > 0 ? 'Wenig Zeit? Home C dauert nur 15–20 Minuten.' : 'Was passt heute?';
  return { titel: 'Heute steht noch was an', text: `Diese Woche offen: ${l.join(', ')}. ${tipp}` };
}
const zeigen = async () => {
  const n = nachricht(await lesen());
  return self.registration.showNotification(n.titel, { body: n.text, icon: 'logo-192.png', badge: 'badge.png', tag: 'training', silent: !!n.leise, lang: 'de' });
};
self.addEventListener('push', e => e.waitUntil(zeigen()));
self.addEventListener('message', e => { if (e.data === 'test') e.waitUntil(zeigen()); });
self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(l => l.length ? l[0].focus() : self.clients.openWindow('./')));
});
