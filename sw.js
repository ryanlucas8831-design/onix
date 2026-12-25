// Deixa o app abrir sem internet. Cada versão nova troca o pacote inteiro.
const V = 'onix-6a9468c6f6';
const A = ['./', 'app.js', 'nucleo.js', 'voz.js', 'base.js', 'nuvem.js', 'firebase-config.js', 'privacidade.html', 'termos.html', 'manifest.webmanifest', 'libs/capacitor.js', 'libs/fonte.woff2', 'libs/jspdf.umd.min.js', 'libs/exceljs.min.js', 'libs/qrcode.js', 'libs/firebase.js', 'icones/icone.svg', 'icones/icone-192.png', 'icones/icone-512.png'];
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(A.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(k => Promise.all(k.filter(x => x.startsWith('onix-') && x !== V).map(x => caches.delete(x)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => { const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return; e.respondWith(caches.open(V).then(async c => (await c.match(e.request.mode === 'navigate' && !/(privacidade|termos)\.html$/.test(u.pathname) ? './' : e.request, { ignoreSearch: true })) || fetch(e.request))); });
