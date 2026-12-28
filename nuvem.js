// Conta e sincronização (Firebase). Sem configuração, não faz nada e o app segue só no aparelho.
(() => {
  const cfg = window.ONIX_FIREBASE, B = window.onixBase; if (!cfg?.apiKey) return;
  const { faz, tudo, urls, id } = B.loja, usaLocal = B.use, urlLocal = B.url, MAX = 900 * 1024;
  let app, auth, fs, usuario = null, pendente = false, foraDoAr = false;
  const carrega = window.FB ? Promise.resolve() : new Promise((ok, no) => { const s = document.createElement('script'); s.src = 'libs/firebase.js'; s.onload = ok; s.onerror = no; document.head.append(s); });
  const abreFs = () => { try { return FB.initializeFirestore(app, { localCache: FB.persistentLocalCache({ tabManager: FB.persistentMultipleTabManager() }) }); } catch { return FB.initializeFirestore(app, {}); } };
  const pronto = carrega.then(() => {
    app = FB.initializeApp(cfg); auth = FB.initializeAuth(app, { persistence: [FB.indexedDBLocalPersistence, FB.browserLocalPersistence], popupRedirectResolver: B.nativo ? undefined : FB.browserPopupRedirectResolver }); auth.languageCode = 'pt-BR';
    if (ia?.recaptcha) FB.initializeAppCheck(app, { provider: new FB.ReCaptchaEnterpriseProvider(ia.recaptcha), isTokenAutoRefreshEnabled: false });
    return new Promise(ok => { const para = FB.onAuthStateChanged(auth, u => { para(); usuario = u; ok(); }); });
  });
  const ia = !B.nativo && window.ONIX_IA?.modelo ? window.ONIX_IA : null; let cerebro;
  async function responde(p) { // recebe um texto ou a conversa e devolve { text }
    cerebro ||= FB.getGenerativeModel(FB.getAI(app, { backend: new FB.GoogleAIBackend() }), { model: ia.modelo });
    const contents = (typeof p === 'string' ? [{ role: 'user', content: p }] : p).map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.content }] }));
    try { const text = (await cerebro.generateContent({ contents })).response.text(); if (!text.trim()) throw { code: 'vazio' }; return { text }; } catch (e) { throw { code: e?.customErrorData?.status === 429 ? 'rate_limited' : e?.code || 'erro' }; }
  }
  responde.geral = true; // o plano grátis do Gemini não pode receber dado pessoal: só dúvidas gerais
  const base = () => { if (!fs) { fs = abreFs(); } return fs; };
  const cDocs = () => FB.collection(base(), 'usuarios', usuario.uid, 'docs'), cArq = () => FB.collection(base(), 'usuarios', usuario.uid, 'arquivos');
  const estavel = v => Array.isArray(v) ? '[' + v.map(estavel).join() + ']' : v && typeof v === 'object' ? '{' + Object.keys(v).sort().map(k => JSON.stringify(k) + ':' + estavel(v[k])).join() + '}' : JSON.stringify(v);
  const texto = () => pendente ? 'Esperando internet para enviar' : foraDoAr ? 'Sem internet, usando o que está salvo aqui' : 'Tudo sincronizado', avisaEstado = () => B.aoEstado?.(texto());
  const solta = p => { p.catch(e => { if (e?.code !== 'not-found') B.aoErro?.(e?.code === 'resource-exhausted' ? { code: 'resource_exhausted' } : e); }); return Promise.resolve(); }; // sem internet, o envio fica na fila

  const ult = new Map(), LISTAS = ['pagamentos', 'anexos', 'itens', 'acordos'];
  function grava(i, d) {
    d = JSON.parse(JSON.stringify(d)); const a = ult.get(i), ref = FB.doc(cDocs(), i);
    if (!a || a.k !== d.k || !['emprestimo', 'log'].includes(d.k)) return solta(FB.setDoc(ref, d));
    const m = {}; // só o que mudou, para dois aparelhos não apagarem o pagamento um do outro
    for (const k of new Set([...Object.keys(a), ...Object.keys(d)])) {
      if (!(k in d)) { m[k] = FB.deleteField(); continue; } if (k in a && estavel(a[k]) === estavel(d[k])) continue;
      if (LISTAS.includes(k) && Array.isArray(d[k])) { const x = a[k] || [], sx = new Set(x.map(estavel)), sd = new Set(d[k].map(estavel)), mais = d[k].filter(v => !sx.has(estavel(v))), menos = x.filter(v => !sd.has(estavel(v))); m[k] = mais.length && !menos.length ? FB.arrayUnion(...mais) : menos.length && !mais.length ? FB.arrayRemove(...menos) : d[k]; }
      else m[k] = d[k];
    }
    return Object.keys(m).length ? solta(FB.updateDoc(ref, m)) : Promise.resolve();
  }
  const db = { collection: () => ({
    doc: i => ({ set: d => grava(i, d), delete: () => solta(FB.deleteDoc(FB.doc(cDocs(), i))) }),
    onSnapshot: (f, erro) => { let cache = null; return FB.onSnapshot(cDocs(), { includeMetadataChanges: true }, s => {
      pendente = s.metadata.hasPendingWrites; foraDoAr = s.metadata.fromCache; avisaEstado();
      const mud = s.docChanges().length; ult.clear(); s.docs.forEach(x => ult.set(x.id, x.data())); if (cache !== null && !mud && cache === foraDoAr) return; cache = foraDoAr;
      f({ docs: s.docs.map(x => ({ id: x.id, exists: true, data: () => ult.get(x.id) })), metadata: { fromCache: foraDoAr } });
    }, erro); }
  }) };

  async function encolhe(b) { // cada arquivo precisa caber em um documento
    if (b.size <= MAX) return b; if (!b.type.startsWith('image/')) throw { code: 'too_large' };
    const u = URL.createObjectURL(b), im = new Image(); im.src = u; await im.decode(); let l = Math.min(1600, Math.max(im.naturalWidth, im.naturalHeight)), r = b;
    for (let q = .78; r.size > MAX && l > 300; q = Math.max(.5, q - .08), l *= .85) { const k = l / Math.max(im.naturalWidth, im.naturalHeight), c = document.createElement('canvas'); c.width = im.naturalWidth * k; c.height = im.naturalHeight * k; c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); r = await new Promise(o => c.toBlob(o, 'image/jpeg', q)); }
    URL.revokeObjectURL(u); if (r.size > MAX) throw { code: 'too_large' }; return r;
  }
  const guarda = async (i, b) => { await faz('arquivos', 'readwrite', s => s.put(b, i)); if (!urls.has(i)) urls.set(i, URL.createObjectURL(b)); };
  const sobe = async (i, b) => FB.setDoc(FB.doc(cArq(), i), { t: b.type, b: FB.Bytes.fromUint8Array(new Uint8Array(await b.arrayBuffer())) });
  const assets = {
    upload: async b => { b = await encolhe(b); const i = id(); await guarda(i, b); solta(sobe(i, b)); return { id: i }; },
    delete: async i => { solta(FB.deleteDoc(FB.doc(cArq(), i))); await faz('arquivos', 'readwrite', s => s.delete(i)); const u = urls.get(i); if (u) URL.revokeObjectURL(u); urls.delete(i); return { deleted: true }; }
  };
  const vindo = new Map();
  const TIPOS = /^(image\/(png|jpeg|gif|webp)|application\/pdf)$/;
  function garante(i) { // busca na conta a imagem que ainda não está neste aparelho
    if (!usuario || urls.has(i)) return Promise.resolve(); if (vindo.has(i)) return vindo.get(i);
    const p = (async () => { let b = await faz('arquivos', 'readonly', s => s.get(i)); if (!b) { const s = await FB.getDoc(FB.doc(cArq(), i)); if (!s.exists()) return; const d = s.data(); if (!TIPOS.test(d.t)) return; b = new Blob([d.b.toUint8Array()], { type: d.t }); } await guarda(i, b); B.aoImagem?.(); })().catch(() => { setTimeout(() => vindo.delete(i), 15000); });
    vindo.set(i, p); return p;
  }

  const imgs = d => [...(d.anexos || []), ...(d.pagamentos || []).flatMap(p => p.anexos || []), ...(d.k === 'lixo' && d.doc ? imgs(d.doc) : [])];
  const locais = async () => (await tudo('docs')).filter(([i, d]) => i !== 'config' && d.k !== 'log' && d.k !== 'lixo');
  async function leva() { // manda o que está no aparelho; nunca escreve por cima do que já existe na conta
    const tem = new Set((await FB.getDocsFromServer(cDocs())).docs.map(d => d.id)), l = (await tudo('docs')).filter(([i]) => !tem.has(i)); let ficou = 0;
    const usados = new Set(l.flatMap(([, d]) => imgs(d)).map(a => a.id));
    for (const [i, b] of await tudo('arquivos')) if (usados.has(i)) try { await sobe(i, await encolhe(b)); } catch (e) { if (e?.code === 'too_large') ficou++; else throw e; }
    for (let k = 0; k < l.length; k += 100) { const w = FB.writeBatch(base()); for (const [i, d] of l.slice(k, k + 100)) w.set(FB.doc(cDocs(), i), JSON.parse(JSON.stringify(d))); await w.commit(); }
    await faz('docs', 'readwrite', s => s.clear()); return ficou;
  }
  async function limpaCache() { // ao sair, tira deste aparelho o que é da conta
    const meus = new Set((await tudo('docs')).flatMap(([, d]) => imgs(d)).map(a => a.id));
    for (const [i] of await tudo('arquivos')) if (!meus.has(i)) await faz('arquivos', 'readwrite', s => s.delete(i));
    if (fs) { await FB.terminate(fs); await FB.clearIndexedDbPersistence(fs).catch(() => {}); } await B.avisos?.desliga?.().catch(() => {});
  }
  const google = !B.nativo && !!window.ONIX_GOOGLE;
  const ERR = { 'auth/invalid-credential': 'E-mail ou senha não conferem.', 'auth/wrong-password': 'Senha errada.', 'auth/user-not-found': 'E-mail ou senha não conferem.', 'auth/invalid-email': 'Confira o e-mail.', 'auth/email-already-in-use': 'Já existe conta com esse e-mail. Toque em Entrar.', 'auth/weak-password': 'Use uma senha de pelo menos 8 caracteres.', 'auth/password-does-not-meet-requirements': 'Use uma senha mais forte.', 'auth/too-many-requests': 'Muitas tentativas. Espere alguns minutos.', 'auth/network-request-failed': 'Sem internet. Conecte e tente de novo.', 'auth/popup-blocked': 'O navegador bloqueou a janela do Google. Libere e tente de novo.', 'auth/unauthorized-domain': 'Este endereço ainda não foi liberado no Firebase.', 'auth/operation-not-allowed': 'Esta forma de entrar ainda não foi ligada no Firebase.', 'permission-denied': 'A conta não deu permissão. Confira as regras no Firebase.', unavailable: 'Sem internet. Conecte e tente de novo.' };
  B.conta = {
    google, usuario: () => usuario && { nome: usuario.displayName || '', email: usuario.email || '', google: !usuario.providerData.some(p => p.providerId === 'password') },
    estado: texto, locais: async () => (await locais()).length, leva,
    entraGoogle: async () => { await pronto; usuario = (await FB.signInWithPopup(auth, new FB.GoogleAuthProvider())).user; },
    entraEmail: async (e, s, nova) => { await pronto; if (nova && s.length < 8) throw { code: 'auth/weak-password' }; usuario = (await (nova ? FB.createUserWithEmailAndPassword : FB.signInWithEmailAndPassword)(auth, e, s)).user; },
    perdi: async e => { await pronto; try { await FB.sendPasswordResetEmail(auth, e); } catch (x) { if (x?.code !== 'auth/user-not-found') throw x; } },
    sai: async () => { const ok = await Promise.race([FB.waitForPendingWrites(base()).then(() => true), new Promise(r => setTimeout(r, 6000))]); if (!ok) throw 'pendente'; await limpaCache(); await FB.signOut(auth); },
    apaga: async senha => {
      if (B.conta.usuario().google) await FB.reauthenticateWithPopup(usuario, new FB.GoogleAuthProvider()); else await FB.reauthenticateWithCredential(usuario, FB.EmailAuthProvider.credential(usuario.email, senha || ''));
      for (const c of [cArq(), cDocs()]) { const l = (await FB.getDocsFromServer(c)).docs; for (let k = 0; k < l.length; k += 200) { const w = FB.writeBatch(base()); l.slice(k, k + 200).forEach(d => w.delete(d.ref)); await w.commit(); } }
      await limpaCache(); await FB.deleteUser(usuario);
    },
    erro: e => e?.code === 'auth/popup-closed-by-user' || e?.code === 'auth/cancelled-popup-request' ? '' : ERR[e?.code] || 'Não deu certo. Tente de novo.'
  };
  B.garante = garante;
  B.url = i => { const u = urlLocal(i); if (!u && usuario) garante(i); return u; };
  B.use = async n => { await pronto.catch(() => {}); if (!usuario) return usaLocal(n); return n === 'db' ? db : n === 'assets' ? assets : n === 'user' ? { id: async () => usuario.uid } : n === 'sample' ? (ia ? responde : null) : usaLocal(n); };
})();
