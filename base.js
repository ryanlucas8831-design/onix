// Fora do Claude: guarda tudo neste aparelho (IndexedDB) e usa os recursos do celular quando for o app Android.
(() => {
  const cap = window.Capacitor, nativo = !!cap?.isNativePlatform?.(), P = n => cap.registerPlugin(n);
  const id = () => (crypto.randomUUID?.() || Date.now() + '-' + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 32);
  let bd; const abre = () => bd ||= new Promise((ok, no) => { const r = indexedDB.open('onix', 1); r.onupgradeneeded = () => { r.result.createObjectStore('docs'); r.result.createObjectStore('arquivos'); }; r.onsuccess = () => ok(r.result); r.onerror = () => { bd = null; no(r.error); }; });
  const faz = async (loja, modo, fn) => { const b = await abre(); return new Promise((ok, no) => { const t = b.transaction(loja, modo), r = fn(t.objectStore(loja)); t.oncomplete = () => ok(r?.result); t.onerror = t.onabort = () => no(t.error?.name === 'QuotaExceededError' ? { code: 'quota_exceeded' } : t.error || Error('banco')); }); };
  const tudo = async loja => { const b = await abre(); return new Promise((ok, no) => { const t = b.transaction(loja), k = t.objectStore(loja).getAllKeys(), v = t.objectStore(loja).getAll(); t.oncomplete = () => ok(k.result.map((x, i) => [x, v.result[i]])); t.onerror = () => no(t.error); }); };
  const urls = new Map(), ouvintes = new Set(), canal = 'BroadcastChannel' in window ? new BroadcastChannel('onix') : null;
  const conta = async () => { const l = await tudo('docs'), s = { docs: l.map(([i, d]) => ({ id: i, exists: true, data: () => d })), metadata: { fromCache: false } }; ouvintes.forEach(f => f(s)); };
  canal && (canal.onmessage = () => conta().catch(() => {}));
  const mudou = async () => { await conta(); canal?.postMessage(1); };
  const db = { collection: () => ({
    doc: i => ({ set: async d => { await faz('docs', 'readwrite', s => s.put(JSON.parse(JSON.stringify(d)), i)); await mudou(); }, delete: async () => { await faz('docs', 'readwrite', s => s.delete(i)); await mudou(); } }),
    onSnapshot: (f, erro) => { ouvintes.add(f); (async () => { for (const [i, b] of await tudo('arquivos')) if (!urls.has(i)) urls.set(i, URL.createObjectURL(b)); await conta(); })().catch(erro); return () => ouvintes.delete(f); }
  }) };
  const assets = {
    upload: async b => { if (b.size > 32 * 1048576) throw { code: 'too_large' }; const i = id(); await faz('arquivos', 'readwrite', s => s.put(b, i)); urls.set(i, URL.createObjectURL(b)); return { id: i }; },
    delete: async i => { await faz('arquivos', 'readwrite', s => s.delete(i)); const u = urls.get(i); if (u) URL.revokeObjectURL(u); urls.delete(i); return { deleted: true }; }
  };
  const b64 = b => new Promise((ok, no) => { const l = new FileReader(); l.onload = () => ok(l.result.split(',')[1]); l.onerror = no; l.readAsDataURL(b); });
  const downloads = { save: async ({ filename, data }) => {
    const b = data instanceof Blob ? data : new Blob([data]);
    if (nativo) { // no Android abre a folha de compartilhar: salvar, Drive, WhatsApp
      const { uri } = await P('Filesystem').writeFile({ path: filename, data: await b64(b), directory: 'CACHE' });
      try { await P('Share').share({ title: filename, files: [uri] }); } catch (e) { if (/cancel/i.test(e?.message || '')) throw { code: 'declined' }; throw e; }
    } else { const a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = filename; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000); }
    return { status: 'saved' };
  } };
  let avisos = null;
  if (nativo) {
    const N = P('LocalNotifications'), chave = 'onix-avisos'; let fila = Promise.resolve();
    const limpa = async () => { const { notifications: l } = await N.getPending(); if (l.length) await N.cancel({ notifications: l.map(x => ({ id: x.id })) }); };
    avisos = {
      ligado: () => localStorage.getItem(chave) === '1',
      liga: async () => { const r = await N.requestPermissions(); if (r.display !== 'granted') return false; localStorage.setItem(chave, '1'); return true; },
      desliga: async () => { localStorage.setItem(chave, '0'); await limpa(); },
      agenda: l => { if (!avisos.ligado()) return; fila = fila.then(async () => { await limpa(); const n = l.map(x => ({ n: x.n, at: new Date(x.data + 'T09:00:00') })).filter(x => x.at > new Date()).slice(0, 50).map((x, i) => ({ id: i + 1, title: 'Ônix', body: x.n > 1 ? `${x.n} parcelas vencem hoje.` : '1 parcela vence hoje.', schedule: { at: x.at, allowWhileIdle: true } })); if (n.length) await N.schedule({ notifications: n }); }).catch(() => {}); }
    };
    P('App').addListener('backButton', ({ canGoBack }) => canGoBack ? history.back() : P('App').minimizeApp());
  } else if ('serviceWorker' in navigator) addEventListener('load', () => navigator.serviceWorker.register('sw.js').catch(() => {}));
  navigator.storage?.persist?.().catch(() => {});
  const zera = async () => { await faz('docs', 'readwrite', s => s.clear()); await faz('arquivos', 'readwrite', s => s.clear()); await avisos?.desliga?.().catch(() => {}); canal?.postMessage(1); };
  window.onixBase = { nativo, avisos, zera, loja: { faz, tudo, urls, id }, url: i => urls.get(i) || '', use: async n => ({ db, assets, downloads, user: { id: async () => 'aparelho' } })[n] || null };
})();
