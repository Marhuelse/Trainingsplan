// Weckt die App auf dem Handy per Web Push. Ohne Inhalt: Den Text baut die App selbst.
import { sign, createPrivateKey } from 'node:crypto';

const { PUSH, CRON } = process.env;
if (!PUSH) { console.log('Noch kein Secret PUSH hinterlegt. In der App unter Plan > Tägliche Erinnerung einrichten.'); process.exit(0); }

// GitHub rechnet in UTC. Zwei Startzeiten decken Sommer- und Winterzeit ab, nur die passende läuft durch.
if (CRON) {
  const h = +new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/Berlin', hour: '2-digit', hourCycle: 'h23' }).format(new Date());
  const versatz = (h - new Date().getUTCHours() + 24) % 24;
  if (+CRON.split(' ')[1] !== 16 - versatz) { console.log('Andere Jahreszeit, nichts zu tun.'); process.exit(0); }
  // Startet GitHub viel zu spät, lieber gar nicht als mitten in der Nacht.
  if (h < 15 || h > 21) { console.log(`Zu spät gestartet (${h} Uhr), heute keine Erinnerung.`); process.exit(0); }
}

let c;
try { c = JSON.parse(Buffer.from(PUSH.trim(), 'base64').toString()); } catch { console.error('Das Secret PUSH ist unvollständig. Bitte in der App neu einrichten.'); process.exit(1); }
const b64 = x => Buffer.from(x).toString('base64url');
const key = createPrivateKey({ key: { kty: 'EC', crv: 'P-256', d: c.d, x: c.x, y: c.y }, format: 'jwk' });
const kopf = b64(JSON.stringify({ typ: 'JWT', alg: 'ES256' })) + '.' + b64(JSON.stringify({
  aud: new URL(c.u).origin, exp: Math.floor(Date.now() / 1000) + 3600, sub: 'https://marhuelse.github.io/Trainingsplan/' }));
const jwt = kopf + '.' + sign('sha256', Buffer.from(kopf), { key, dsaEncoding: 'ieee-p1363' }).toString('base64url');
const pub = Buffer.concat([Buffer.from([4]), Buffer.from(c.x, 'base64url'), Buffer.from(c.y, 'base64url')]).toString('base64url');

const r = await fetch(c.u, { method: 'POST', headers: { Authorization: `vapid t=${jwt}, k=${pub}`, TTL: '14400', Urgency: 'high', 'Content-Length': '0' } });
if (r.ok) console.log('Erinnerung verschickt.');
else { console.error(r.status === 404 || r.status === 410 ? 'Die Anmeldung des Handys ist abgelaufen. Bitte in der App neu einrichten.' : `Versand fehlgeschlagen (Status ${r.status}).`); process.exit(1); }
