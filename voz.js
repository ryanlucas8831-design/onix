// Ônix: entende frases faladas ou digitadas. Tudo acontece no aparelho, sem inteligência artificial.
const Voz = (() => {
  const N = typeof Nucleo !== 'undefined' ? Nucleo : require('./nucleo.js');
  const limpa = s => [...String(s || '').normalize('NFC')].map(c => c.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase()).map((c, i, a) => c || ' ').join(''); // mantém o tamanho do texto
  const UN = { um: 1, uma: 1, dois: 2, duas: 2, tres: 3, quatro: 4, cinco: 5, seis: 6, sete: 7, oito: 8, nove: 9 }, DEZ = { dez: 10, onze: 11, doze: 12, treze: 13, quatorze: 14, catorze: 14, quinze: 15, dezesseis: 16, dezessete: 17, dezoito: 18, dezenove: 19 }, DE = { vinte: 20, trinta: 30, quarenta: 40, cinquenta: 50, sessenta: 60, setenta: 70, oitenta: 80, noventa: 90 }, CE = { cem: 100, cento: 100, duzentos: 200, duzentas: 200, trezentos: 300, trezentas: 300, quatrocentos: 400, quinhentos: 500, quinhentas: 500, seiscentos: 600, setecentos: 700, oitocentos: 800, novecentos: 900 };
  const valorDe = w => UN[w] ?? DEZ[w] ?? DE[w] ?? CE[w], nivel = w => w in UN ? 0 : w in DEZ ? 1 : w in DE ? 2 : w in CE ? 3 : -1;

  // "mil e duzentos" vira 1200; "2 mil" vira 2000. "Um" e "uma" só contam quando são quantidade.
  function numeros(t) {
    const ps = t.split(/(\s+|[.,;:!?](?=\s|$))/).filter(x => x !== ''), saida = [], w = i => limpa(ps[i] || ''), esp = i => /^\s+$/.test(ps[i] || '');
    const prox = i => esp(i + 1) ? i + 2 : -1;
    const grupo = i => { // até 999
      if (/^\d{1,3}$/.test(w(i))) return { v: +w(i), f: i, dig: true }; let n = nivel(w(i)); if (n < 0) return null; let v = valorDe(w(i)), f = i;
      while (n > 0 && n !== 1) { const e = prox(f), x = e > 0 && w(e) === 'e' ? prox(e) : -1; if (x < 0) break; const m = nivel(w(x)); if (m < 0 || m >= n || (n === 2 && m === 1)) break; v += valorDe(w(x)); f = x; n = m; } return { v, f };
    };
    for (let i = 0; i < ps.length; i++) {
      if (w(i) === 'mil' || (/^\d{1,3}(,\d{1,2})?$/.test(w(i)) || nivel(w(i)) >= 0)) {
        let g = w(i) === 'mil' ? null : /,/.test(w(i)) ? { v: +w(i).replace(',', '.'), f: i, dig: true } : grupo(i), v, f; const m = g ? prox(g.f) : i;
        if (m >= 0 && w(m) === 'mil') { v = Math.round((g ? g.v : 1) * 1000); f = m; const e = prox(m), x = e > 0 && w(e) === 'e' ? prox(e) : e, r = x > 0 && grupo(x); if (r && (!r.dig || w(e) === 'e')) { const d = prox(r.f); if (!(d > 0 && /^(vez|vezes|parcelas?|meses|mes|semanas|x)$/.test(w(d)))) { v += r.v; f = r.f; } } }
        else if (g) { if (g.dig || (g.f === i && /^(um|uma)$/.test(w(i)) && !/^(reais|real|vez|parcela|mes|semana|conto|centavos?)$/.test(w(prox(i))))) { saida.push(ps[i]); continue; } v = g.v; f = g.f; }
        saida.push(String(v)); i = f; continue;
      }
      saida.push(ps[i]);
    }
    return saida.join('');
  }

  const SEM = ['domingo', 'segunda', 'terca', 'quarta', 'quinta', 'sexta', 'sabado'], MES = ['janeiro', 'fevereiro', 'marco', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
  const p2 = n => String(n).padStart(2, '0'), NUM = '(\\d{1,3}(?:\\.\\d{3})+(?:,\\d{1,2})?|\\d+(?:[.,]\\d{1,2})?)', cent = s => { const m = /^(\d+)\.(\d{1,2})$/.exec(s); return m ? Math.round(+s * 100) : N.lerDinheiro(s); };
  // Lê a primeira data da frase. passado: true escolhe o dia que já foi (pagamentos).
  function data(t, hj, passado) {
    const [A, M, D] = hj.split('-').map(Number), sem = new Date(A, M - 1, D).getDay(); let m; const acha = (re, fn) => { m = re.exec(t); if (!m) return null; const d = fn(m); return d && N.dataOk(d) ? { d, i: m.index, f: m.index + m[0].length, rel: /ontem|hoje/.test(m[0]) } : null; };
    const comAno = (d, mm, a) => { if (a) return `${a.length === 2 ? '20' + a : a}-${p2(mm)}-${p2(d)}`; let x = `${A}-${p2(mm)}-${p2(d)}`; const dif = N.dataOk(x) ? N.dias(hj, x) : 0; if (passado && dif > 0) x = `${A - 1}${x.slice(4)}`; else if (!passado && dif < -60) x = `${A + 1}${x.slice(4)}`; return x; };
    return acha(/\bdepois de amanha\b/, () => N.somaDias(hj, 2)) || acha(/\bamanha\b/, () => N.somaDias(hj, 1)) || acha(/\banteontem\b/, () => N.somaDias(hj, -2)) || acha(/\bontem\b/, () => N.somaDias(hj, -1)) || acha(/\bhoje\b/, () => hj)
      || acha(/\b(?:dia )?(\d{1,2})[\/.-](\d{1,2})(?:[\/.-](\d{4}|\d{2}))?\b(?![.,]?\d)(?! ?(?:reais|real|mil))/, x => +x[2] >= 1 && +x[2] <= 12 ? comAno(x[1], x[2], x[3]) : null)
      || acha(new RegExp(`\\b(?:dia )?(\\d{1,2}|primeiro)[ºo°]? de (${MES.join('|')})(?: de (\\d{4}))?\\b`), x => comAno(x[1] === 'primeiro' ? 1 : x[1], MES.indexOf(x[2]) + 1, x[3]))
      || acha(/\bdia (\d{1,2}|primeiro)[ºo°]?\b(?: (?:do|de) (?:mes que vem|proximo mes))?/, x => { const d = x[1] === 'primeiro' ? 1 : +x[1]; if (d < 1 || d > 31) return null; const q = /mes/.test(x[0]) ? 1 : passado ? (d > D ? -1 : 0) : d < D ? 1 : 0, b = N.somaMeses(hj.slice(0, 8) + '01', q), ult = new Date(+b.slice(0, 4), +b.slice(5, 7), 0).getDate(); return b.slice(0, 8) + p2(Math.min(d, ult)); })
      || acha(/\b(?:daqui a|dentro de|em|com) (\d{1,3}) dias\b/, x => N.somaDias(hj, +x[1])) || acha(/\bdaqui a (?:1|um) mes\b/, () => N.somaMeses(hj, 1)) || acha(/\bdaqui a (\d{1,2}) meses\b/, x => N.somaMeses(hj, +x[1])) || acha(/\bdaqui a (?:1|uma) semana\b/, () => N.somaDias(hj, 7))
      || acha(/\bha (\d{1,3}) dias\b/, x => N.somaDias(hj, -x[1])) || acha(/\b(?:no )?(?:mes que vem|proximo mes)\b/, () => N.somaMeses(hj, 1)) || acha(/\b(?:na )?(?:semana que vem|proxima semana)\b/, () => N.somaDias(hj, 7))
      || acha(new RegExp(`\\b(?:n[ao] |proxim[ao] |ness[ae] |ultim[ao] )?(domingo|sexta|sabado|(?:segunda|terca|quarta|quinta)(?!s? (?:parcela|vez)))(?:[- ]feira)?\\b`), x => { const a = (SEM.indexOf(x[1]) - sem + 7) % 7 || 7; return N.somaDias(hj, passado ? a - 7 || -7 : a); });
  }

  const LIG = new Set(['de', 'da', 'do', 'dos', 'das']), PULA = new Set(['o', 'a', 'os', 'as', 'meu', 'minha', 'um', 'uma', 'cliente', 'pessoa', 'chamado', 'chamada', 'nome', 'e:', 'novo', 'nova', 'essa', 'esse', 'eh']);
  const PARA = new Set('e em no na nos nas com por para pra pro que ele ela eu me vai vou reais real conto contos pila dia hoje ontem anteontem amanha telefone whatsapp whats zap celular numero contato limite fone valor vez vezes parcela parcelas primeira primeiro vencimento vencendo vence pagar pagando pagou pagaram quitou devolveu deu mandou acertou transferiu depositou pegou pediu emprestado emprestada emprestei emprestar emprestimo pagamento pix dinheiro transferencia receber recebi recebo cadastrar cadastra cadastre anotar comecando toda todo cada semana semanal quinzenal mensal mes meses segunda terca quarta quinta sexta sabado domingo tudo mais so ja agora aqui atrasado atrasada deve devendo quanto quem falta se a-vista hoje. r$ obrigado juros nao foi fez esta tambem ainda depois antes ate sem sao caixa'.split(' '));
  const VERBOS = new Set('registra registrar registre lanca lancar lance coloca colocar bota botar adiciona adicionar oi ola onix entao ai olha'.split(' '));
  function nomeEm(orig, ini) { // nome a partir de uma posição do texto
    const ps = [...orig.slice(ini).matchAll(/[^\s,;:!?]+/g)].map(m => ({ o: m[0].replace(/\.$/, ''), n: limpa(m[0]).replace(/\.$/, ''), i: m.index, f: m.index + m[0].length })), r = []; let ant = 0;
    for (let k = 0; k < ps.length && r.length < 6; k++) {
      const p = ps[k]; if (r.length && /[,;:!?]/.test(orig.slice(ini).slice(ant, p.i))) break; if (!r.length && PULA.has(p.n)) { ant = p.f; continue; }
      if (PARA.has(p.n) || /[\d$%]/.test(p.n) || !/^\p{L}[\p{L}'’.-]*$/u.test(p.o)) break;
      if (LIG.has(p.n)) { const q = ps[k + 1]; if (!r.length || !q || PARA.has(q.n) || PULA.has(q.n) || /\d/.test(q.n)) break; r.push(p.n); } else r.push(p.o[0].toUpperCase() + p.o.slice(1));
      ant = p.f; if (/\.$/.test(orig.slice(ini + p.i, ini + p.f))) break;
    }
    return r.join(' ');
  }
  function nomeAntes(orig, fim) { // quem vem antes do verbo: "a Maria Souza pagou"
    const ps = orig.slice(0, fim).trim().split(/[\s,]+/).filter(Boolean), r = [];
    for (let k = ps.length - 1; k >= 0 && r.length < 6; k--) { const n = limpa(ps[k]); if (['me', 'ja', 'tambem', 'nao', 'so', 'acabou', 'que'].includes(n) && !r.length) continue; if (PARA.has(n) || VERBOS.has(n) || PULA.has(n) || !/^\p{L}[\p{L}'’.-]*$/u.test(ps[k])) break; r.unshift(LIG.has(n) ? n : ps[k][0].toUpperCase() + ps[k].slice(1)); }
    while (r.length && LIG.has(r[0])) r.shift(); return r.join(' ');
  }
  // Procura o nome falado entre os clientes. Devolve um, vários (nomes repetidos) ou nenhum.
  function acha(nome, clientes) {
    const q = limpa(nome).split(/\s+/).filter(x => x && !LIG.has(x)); if (!q.length) return [];
    const l = clientes.map(c => ({ c, p: limpa(c.nome).split(/\s+/).filter(x => x && !LIG.has(x)) })), igual = l.filter(x => x.p.join(' ') === q.join(' ')); if (igual.length) return igual.map(x => x.c);
    const TIT = /^(dona|seu|dr|dra|sr|sra|senhor|senhora)\.?$/, s = a => a.filter(x => !TIT.test(x)), qs = s(q); if (!qs.length) return [];
    return l.filter(x => { const p = s(x.p); return p[0] === qs[0] && qs.every(w => p.includes(w)); }).map(x => x.c);
  }
  function citado(t, clientes) { // sem posição clara, procura qualquer cliente na frase
    const ws = new Set(t.split(/[^\p{L}]+/u)); const l = clientes.filter(c => { const p = limpa(c.nome).split(/\s+/); return p.some((w, i) => w.length > 2 && !/^(dona|seu|dra|das|dos)$/.test(w) && ws.has(w) && (i === 0 || /^(dona|seu|dra?)$/.test(p[i - 1]))); });
    const m = l.map(c => ({ c, n: limpa(c.nome).split(/\s+/).filter(w => ws.has(w)).length })), mx = Math.max(0, ...m.map(x => x.n)); return m.filter(x => x.n === mx).map(x => x.c);
  }

  function entende(frase, { clientes = [], hoje = N.hoje() } = {}) {
    const dito = String(frase || '').normalize('NFC').replace(/\s+/g, ' ').trim().slice(0, 500); if (!dito) return { tipo: null, dito };
    const o = numeros(dito).replace(/(\d)\s*(?:reais|real) e (\d{1,2}) centavos?/gi, (m, a, b) => `${a},${p2(b)} reais`), t = limpa(o); let r = t; // r: texto com o que já foi lido apagado
    const tira = (i, f) => { r = r.slice(0, i) + '#'.repeat(f - i) + r.slice(f); }, le = (re, g = 1) => { const m = re.exec(r); if (!m) return null; tira(m.index, m.index + m[0].length); return m[g]; };
    const x = { tipo: null, dito, avisos: [] };
    const forma = /\bpix\b/.test(t) ? 'Pix' : /\b(em |no )?dinheiro( vivo)?\b|\bem especie\b/.test(t) ? 'Dinheiro' : /transfer|\bted\b|deposit/.test(t) ? 'Transferência' : '';
    const quem = nome => { let l = nome ? acha(nome, clientes) : []; if (!nome) { l = citado(t, clientes); if (l.length === 1) nome = l[0].nome; } x.nome = l.length === 1 ? l[0].nome : nome; x.cliente = l.length === 1 ? l[0].id : null; if (l.length > 1) { x.varios = l.map(c => c.id); x.avisos.push(`Há ${l.length} clientes com esse nome. Escolha qual é.`); } };
    const depois = re => { const m = re.exec(t); return m ? nomeEm(o, m.index + m[0].length) : ''; };
    const dinheiro = () => { const a = le(new RegExp(`r\\$ ?${NUM}`)) || le(new RegExp(`\\b${NUM} ?(?:reais|real|contos?|pilas?|paus?)\\b`)) || le(new RegExp(`(?:^|[^\\d#/])${NUM}(?![\\d/%#])`)); if (a && new RegExp(`r\\$ ?${NUM}|\\b${NUM} ?(?:reais|real|contos?)\\b`).test(r)) x.avisos.push('Ouvi mais de um valor. Confira, e lance um de cada vez.'); return a ? cent(a) : 0; };

    // anotação
    let m = /^(?:por favor,? )?(?:anota(?:r|cao)?|anote|nota|lembrete|lembrar|me lembr[ae]|lembra)\b(?: (?:ai|que|de|para|pra))*[:,]? ?/.exec(t);
    if (m) { const tx = o.slice(m.index + m[0].length).trim(); x.tipo = 'nota'; const v = new RegExp(`r\\$ ?${NUM}|\\b${NUM} ?reais`).exec(t); x.titulo = tx ? tx[0].toUpperCase() + tx.slice(1, 80) : ''; x.texto = tx.length > 80 ? tx : ''; { const l = citado(limpa(tx), clientes); if (l.length === 1) x.cliente = l[0].id; } x.numero = v ? (v[1] || v[2]) : ''; if (!tx) x.avisos.push('Faltou o texto da anotação.'); return x; }

    // cobrança e relatórios
    if (/\b(?:cobrar|cobranca|cobrancas|cobro)\b/.test(t) && !/\brelatorio\b/.test(t)) { x.tipo = 'cobrar'; quem(''); return x; }
    const an = /\banotacoes\b|\b(?:o que|tudo que|quais?)\b.*\banot(?:ei|ado|ada)/.test(t);
    if (an || /\b(?:relatorio|extrato|balanco)\b/.test(t)) {
      x.tipo = 'relatorio'; const M = new RegExp(`\\b(${MES.join('|')})\\b(?: (?:de |do ano de )?(\\d{4}))?`).exec(t), A = +hoje.slice(0, 4), h = hoje.slice(0, 7); let sem = t;
      if (/\bmes passado\b|\bultimo mes\b/.test(t)) x.mes = N.somaMeses(hoje.slice(0, 8) + '01', -1).slice(0, 7); else if (/\b(?:este|esse|deste|desse|neste|nesse|do) mes\b|\bmes atual\b/.test(t)) x.mes = h; else if (M) { const mm = p2(MES.indexOf(M[1]) + 1); x.mes = M[2] ? `${M[2]}-${mm}` : `${A}-${mm}` > h ? `${A - 1}-${mm}` : `${A}-${mm}`; sem = t.slice(0, M.index) + '#'.repeat(M[0].length) + t.slice(M.index + M[0].length); }
      quem(''); x.sobre = an ? 'notas' : /atras|devendo|vencid|nao pag/.test(t) ? 'atraso' : 'mov';
      if (!x.nome && !x.varios) for (const k of sem.matchAll(/\b(?:do|da|de|sobre o|sobre a|sobre)\b/g)) { const n = nomeEm(o.slice(0, k.index) + sem.slice(k.index).replace(/#/g, '0'), k.index + k[0].length); if (n && !/^(?:tudo|geral|completo|minhas?|meus?|emprestimos?|pagamentos?|clientes?|parcelas?|anotac|juros|ano|app|onix|#)/.test(limpa(n))) { x.avisos.push(`Não achei "${n}" nos seus clientes. Escolha na lista.`); break; } }
      return x;
    }

    // perguntas
    if (/\?\s*$/.test(t) || /^(?:e )?(?:me (?:diz|fala|mostra) )?(?:quem|quanto|quantos|quantas|qual|quais|o que|quando|como|tem alguem|por que)\b/.test(t)) {
      x.tipo = 'pergunta'; quem(''); const at = /atras|devendo|nao pagou|vencid/.test(t);
      x.sobre = /quem .*(paga|pagador).*(melhor|em dia|certo)|melhor pagador/.test(t) ? 'melhor' : x.nome || x.varios ? 'cliente' : at ? 'atraso' : /caixa|disponivel|sobr/.test(t) ? 'caixa' : /(recebi|entrou).*mes|recebido/.test(t) ? 'recebido' : /(recebo|receber|entra|vence|vencimento|paga).*(mes|semana|hoje|amanha|dias)|o que vence|quem vence|proxim|vencendo/.test(t) ? 'vence' : /receber|me devem|falta/.test(t) ? 'receber' : /emprest/.test(t) ? 'emprestado' : /(tenho|meu dinheiro|total)/.test(t) && /dinheiro|total|quanto (?:eu )?tenho/.test(t) ? 'total' : /quem .*dev/.test(t) ? 'devem' : /quantos? clientes/.test(t) ? 'clientes' : null;
      x.prazo = /hoje/.test(t) ? 0 : /amanha/.test(t) ? 1 : /semana/.test(t) ? 7 : 31; return x;
    }

    const empresta = /\bemprest(?:ei|a|ar|amos|ando|o)\b|\b(?:pegou|pediu|levou|quer)\b.*\bemprestad|\bemprestimo\b|\bdei\b.*\bemprestad/, paga = /\b(?:pagou|pagaram|quitou|quitaram|devolveu|acertou|transferiu|depositou)\b|\bme (?:deu|mandou|passou)\b|\b(?:eu )?recebi\b|\bpagamento\b/;
    const ehEmp = /\bemprest(?:ei|ar|amos)\b|\b(?:pegou|pediu|levou)\b.*\bemprestad|\bnovo emprestimo\b/.test(t) || (empresta.test(t) && !paga.test(t)), ehPg = !ehEmp && paga.test(t);

    if (!ehEmp && !ehPg) {
      // caixa
      const sai = /\b(?:tirei|retirei|retirada|saquei|gastei|tirar|retirar|saida)\b/.test(t), entra = /\b(?:coloquei|guardei|entrada|entrou|depositei|botei|adicionei|colocar|guardar)\b/.test(t);
      if ((sai || entra) && !/\b(?:cliente|pessoa|telefone|whatsapp)\b/.test(t)) { const d = data(r, hoje, true); if (d) tira(d.i, d.f); x.tipo = 'caixa'; x.mov = sai ? 'saida' : 'entrada'; x.data = d && d.d <= hoje ? d.d : hoje; x.valor = dinheiro(); const c = /\b(?:para|pra) (?:o |a |pagar )?([^,.]{3,60})$/.exec(t); x.desc = c && !/^(?:o )?caixa/.test(c[1]) ? o.slice(o.length - c[1].length).replace(/^./, k => k.toUpperCase()) : ''; if (!x.valor) x.avisos.push('Faltou o valor.'); return x; }
      // cliente
      if (/\b(?:cadastr\w*|(?:novo|nova|adicion\w*|registr\w*|criar|cria|bota|coloca)\b.*\b(?:cliente|pessoa|contato))\b|^cliente\b/.test(t) || /\b(?:telefone|whatsapp|celular|zap)\b/.test(t)) {
        x.tipo = 'cliente'; const f = /\b(?:telefone|whatsapp|whats|celular|zap|numero|contato|fone)\b[^\d+]{0,20}(\+?[\d][\d\s().-]{6,22}\d)/.exec(t) || /(?:^|\s)(\+?\(?\d{2}\)?[\s-]*9?[\d][\d\s-]{6,12}\d)/.exec(t);
        if (f) { const d = f[1].replace(/\D/g, ''); x.contato = f[1].startsWith('+') ? '+' + d : d.length === 11 ? `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}` : d.length === 10 ? `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}` : d; if (!f[1].startsWith('+') && d.length !== 10 && d.length !== 11) x.avisos.push('Confira o telefone. Parece faltar ou sobrar número.'); tira(f.index, f.index + f[0].length); }
        const l = new RegExp(`\\blimite (?:de |e )?(?:r\\$ ?)?${NUM}`).exec(r); if (l) x.limite = cent(l[1]);
        x.nome = depois(/\b(?:cliente|pessoa|contato)\b(?: (?:nov[oa]|chamad[oa]|com (?:o )?nome(?: de)?|o nome e))*[:,]?/) || depois(/\bcadastr\w*\b[:,]?/) || depois(/\b(?:adicion\w*|registr\w*|criar?|bota|coloca)\b/) || nomeEm(o, 0); const j = x.nome ? acha(x.nome, clientes).filter(c => limpa(c.nome) === limpa(x.nome)) : [];
        if (j.length) x.existe = j[0].id; if (!x.nome) x.avisos.push('Faltou o nome.'); return x;
      }
      return x;
    }

    if (ehPg) {
      x.tipo = 'pagamento'; x.forma = forma; x.quitou = /\bquit(?:ou|aram)\b|\bpag(?:ou|aram) tudo\b/.test(t);
      const d = data(r, hoje, true); if (d) tira(d.i, d.f); x.data = d && d.d <= hoje ? d.d : hoje; le(/\b(\d{1,2})[ªa°º]? parcelas?\b/); le(/\bparcelas? (\d{1,2})\b/);
      const v = /\b(?:pagou|pagaram|quitou|quitaram|devolveu|acertou|transferiu|depositou|me (?:deu|mandou|passou))\b/.exec(t), rec = /\brecebi\b|\bpagamento\b/.exec(t);
      let nome = v ? nomeAntes(o, v.index) : ''; if (!nome && rec) { for (const k of t.slice(rec.index).matchAll(/\b(?:do|da|de|dos|das)\b/g)) { nome = nomeEm(o, rec.index + k.index + k[0].length); if (nome) break; } } if (!nome && v) nome = nomeEm(o, v.index + v[0].length);
      quem(nome); x.valor = dinheiro(); if (!x.nome) x.avisos.push('Faltou dizer quem pagou.'); if (!x.valor && !x.quitou) x.avisos.push('Não ouvi o valor. Coloquei o da próxima parcela.'); return x;
    }

    // empréstimo
    x.tipo = 'emprestimo';
    const pc = le(/(\d+(?:,\d+)?) ?(?:%|por cento)/); if (pc) x.avisos.push('Juros em porcentagem não entram pela fala. Preencha "Quanto vou receber".');
    x.freq = /\bseman(?:a|as|al|ais|almente)\b(?! que vem)/.test(t) && !/\b(?:proxima|daqui a \d+) semana/.test(t) ? 'semanal' : /quinzen|15 em 15|cada 15 dias/.test(t) ? 'quinzenal' : 'mensal'; le(/(\b(?:de )?15 em 15 dias|\ba cada 15 dias)/); le(/\b((?:toda|todo|por|cada) (?:semana|mes))\b/);
    // datas: "ontem" e "hoje" são do empréstimo; as outras são do primeiro vencimento
    for (let k = 0; k < 2; k++) { const d = data(r, hoje, false); if (!d) break; tira(d.i, d.f); if (d.d < hoje || d.rel) x.data ||= d.d; else x.primeiro ||= d.d; }
    x.data ||= hoje; const passo = x.freq === 'semanal' ? s => N.somaDias(s, 7) : x.freq === 'quinzenal' ? s => N.somaDias(s, 15) : s => N.somaMeses(s, 1); if (!x.primeiro) { x.primeiro = passo(x.data); x.semData = true; }
    const pv = new RegExp(`\\b(\\d{1,3}) ?(?:x|vezes|vez|parcelas?|prestacoes|prestacao|pagamentos)(?: (?:de|iguais de)) (?:r\\$ ?)?${NUM}(?: ?reais)?`).exec(r); let cada = 0;
    if (pv) { x.n = +pv[1]; cada = cent(pv[2]); tira(pv.index, pv.index + pv[0].length); } else x.n = +(le(/\b(\d{1,3}) ?(?:x\b|vezes|vez|parcelas?|prestacoes|prestacao|mes(?:es)?\b|semanas?\b)/) || (/\ba vista\b|\bde 1a? vez\b|\bparcela unica\b/.test(t) ? 1 : 0));
    if (!x.n) { x.n = 1; x.semParcelas = true; }
    const vr = le(new RegExp(`\\b(?:receber|recebo|devolver|devolve|devolvendo|volta|voltar|pagar|paga|pagando|total de)\\b(?: (?:de volta|no total|ao todo|um total de|tudo|me))* (?:r\\$ ?)?${NUM}(?: ?reais)?`));
    x.valor = dinheiro(); x.receber = vr ? cent(vr) : cada ? cada * x.n : 0; if (x.receber && !x.valor) { x.valor = 0; } if (x.receber === x.valor) x.receber = 0;
    const sj = /\b(?:pegou|pediu|levou|quer)\b/.exec(t); let nome = sj ? nomeAntes(o, sj.index) : '';
    if (!nome) for (const k of t.matchAll(/\b(?:para|pra|pro|ao|a)\b/g)) { if (k[0] === 'a' && !/\bemprest\w* a $/.test(t.slice(0, k.index + 2)) && !/(?:reais|\d) a $/.test(t.slice(0, k.index + 2))) continue; nome = nomeEm(o, k.index + k[0].length); if (nome) break; }
    if (!nome) { const k = /\bemprestimo (?:novo )?(?:do|da|de)\b/.exec(t); if (k) nome = nomeEm(o, k.index + k[0].length); }
    quem(nome); if (!x.nome) x.avisos.push('Faltou dizer para quem.'); if (!x.valor) x.avisos.push('Não ouvi o valor.'); if (x.semParcelas) x.avisos.push('Não ouvi as parcelas. Coloquei 1.'); return x;
  }
  return { entende, numeros };
})();
if (typeof module !== 'undefined') module.exports = Voz;
