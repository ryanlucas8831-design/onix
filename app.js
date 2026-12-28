{
const N = Nucleo, { pct, hoje, dataBR } = N;
const local = { le: k => { try { return localStorage.getItem(k); } catch { return null; } }, poe: (k, v) => { try { localStorage.setItem(k, v); } catch {} } };
let oculto = local.le('onix-oculto') === '1', pintando = false; // valores só são escondidos nas telas, nunca em recibo, PDF ou planilha
const real = c => oculto && pintando ? 'R$ ••••' : N.real(c), tapa = t => oculto ? String(t).replace(/-?R\$\s?[\d.,]*\d/g, 'R$ ••••') : t;
const poeTema = t => { t ? document.documentElement.dataset.tema = t : delete document.documentElement.dataset.tema; }; poeTema(local.le('onix-tema'));
const $ = s => document.querySelector(s), esc = s => String(s ?? '').replace(/[&<>"']/g, c => '&#' + c.charCodeAt(0) + ';');
const novoId = () => (crypto.randomUUID?.() || Date.now().toString(36) + Math.random().toString(36).slice(2)).replace(/-/g, '').slice(0, 20);
const main = $('#main'), dlg = $('#dlg');

// ---------- dados ----------
let col = null, assets = null, downloads = null, sample = null, textoIA = '', pensando = false, papo = [], perg = '', demo = true, motivo = '';
let real_ = new Map(), falso = new Map(), config = {};
const base = () => demo ? falso : real_;
const lista = k => [...base().values()].filter(d => d.k === k);
const clientes = () => lista('cliente').sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
const emps = () => lista('emprestimo'), caixa = () => lista('caixa');
const pega = id => base().get(id);
const nomeDe = e => pega(e.cliente)?.nome || 'Cliente removido';

async function grava(id, d) {
  if (desf?.ids.has(id) && !desfazendo) conclui();
  d = JSON.parse(JSON.stringify(d));
  if (demo) { falso.set(id, { ...d, id }); return desenha(); }
  delete d.id; await col.doc(id).set(d); real_.set(id, { ...d, id }); desenha();
}
let fila = Promise.resolve();
function reg(x) { // histórico: um documento por mês
  fila = fila.then(async () => { const id = 'log-' + hoje().slice(0, 7), d = new Date(), t = hoje() + ' ' + String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0'); await grava(id, { k: 'log', itens: [...(pega(id)?.itens || []), { t, x: String(x).slice(0, 300) }].slice(-500) }); }).catch(() => {});
}
async function joga(t, doc, emp) { const id = 'lixo-' + novoId(); await grava(id, { k: 'lixo', em: hoje(), t: t.slice(0, 160), doc, ...(emp ? { emp } : {}) }); return id; } // lixeira
const anexosLixo = x => x.emp ? x.doc.anexos || [] : anexosDe(x.doc);
async function some(x) { // apaga de vez, com as imagens que ninguém mais usa
  const usa = new Set([...base().values()].flatMap(d => d.k === 'lixo' ? d.id === x.id ? [] : anexosLixo(d) : anexosDe(d)).map(a => a.id)), l = anexosLixo(x).filter(a => !usa.has(a.id)); await apaga(x.id); if (!demo) for (const a of l) await assets?.delete(a.id).catch(() => {});
}
async function vencida() { if (demo || !col) return; const lim = N.somaDias(hoje(), -30); for (const x of lista('lixo').filter(x => x.em < lim)) try { await some(x); } catch { return; } }
async function devolve(x) {
  const d = x.doc;
  if (x.emp) { const e = pega(x.emp); if (!e) throw 'O empréstimo deste pagamento também foi apagado. Devolva ele primeiro.'; if (e.pagamentos?.some(p => p.id === d.id)) return void await apaga(x.id); const s = N.situacao(e); if (d.valor + (d.desconto || 0) > s.resta) throw `Não cabe mais neste empréstimo. Falta só ${N.real(s.resta)}.`; await grava(x.emp, { ...e, pagamentos: [...(e.pagamentos || []), d] }); }
  else { if (!pega(d.id)) await grava(d.id, d); const c = d.k === 'emprestimo' && !pega(d.cliente) && lista('lixo').find(y => y.doc.id === d.cliente); if (c) await devolve(c); }
  await apaga(x.id); reg('Devolveu da lixeira: ' + x.t);
}
async function apaga(id) { if (demo) { falso.delete(id); return desenha(); } await col.doc(id).delete(); real_.delete(id); desenha(); }
const erroTxt = e => ({ quota_exceeded: 'O espaço do app encheu. Apague algo antigo e tente de novo.', resource_exhausted: 'Muitas ações seguidas. Espere alguns segundos.', revoked: 'O app perdeu o acesso aos dados. Recarregue a página.' })[e?.code] || 'Não deu para salvar. Confira a internet e tente de novo.';

function exemplos() {
  falso = new Map(); const h = hoje(), M = n => N.somaMeses(h, n), D = n => N.somaDias(h, n);
  const put = (id, d) => falso.set(id, { ...d, id });
  put('c1', { k: 'cliente', nome: 'Marina Alves', contato: '(11) 5555-0101', obs: 'Paga sempre antes do vencimento.' });
  put('c2', { k: 'cliente', nome: 'Rogério Pires', contato: '(11) 5555-0102', obs: 'Demora para pagar. Combinar por escrito.', limite: 200000 });
  put('c3', { k: 'cliente', nome: 'Dona Célia', contato: '(11) 5555-0103', obs: '' });
  put('c4', { k: 'cliente', nome: 'Téo Martins', contato: '(11) 5555-0104', obs: 'Prefere pagar por Pix.' });
  put('x1', { k: 'caixa', tipo: 'entrada', valor: 800000, data: M(-4), desc: 'Dinheiro inicial' });
  put('x2', { k: 'caixa', tipo: 'saida', valor: 35000, data: D(-12), desc: 'Retirada pessoal' });
  const emp = (id, cliente, valor, taxa, n, data, primeiro, pagos) => {
    const o = { valor, taxa, modo: 'total', n, freq: 'mensal', data, primeiro }, c = N.calcular(o);
    put(id, { k: 'emprestimo', cliente, ...o, juros: c.juros, parcelas: c.parcelas, obs: '', anexos: [], pagamentos: pagos.map(([v, dt], i) => ({ id: id + 'p' + i, valor: v ?? c.parcelas[i].valor, data: dt, forma: 'Pix', anexos: [] })) });
  };
  emp('e1', 'c1', 210000, 0, 6, M(-3), M(-2), [[null, M(-2)], [null, M(-1)]]);
  emp('e2', 'c2', 150000, 0, 5, N.somaDias(M(-2), -9), N.somaDias(M(-1), -9), [[20000, D(-20)]]);
  emp('e3', 'c3', 60000, 0, 3, N.somaDias(M(-1), 4), D(4), []);
  emp('e4', 'c4', 90000, 0, 2, M(-3), M(-2), [[null, N.somaDias(M(-2), 6)], [null, N.somaDias(M(-1), 9)]]);
}

// ---------- telas ----------
const MES = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];
const av = n => { const p = String(n).trim().split(/\s+/), l = x => [...(x || '')].find(c => /[\p{L}\d]/u.test(c)) || ''; return `<span class="av" aria-hidden="true">${esc((l(p[0]) + (p.length > 1 ? l(p.at(-1)) : '')).toUpperCase() || '?')}</span>`; };
const dia = (d, mau) => `<span class="av dia ${mau ? 'ruim' : ''}" aria-hidden="true"><b>${d.slice(8)}</b>${MES[d.slice(5, 7) - 1]}</span>`;
let tela = 'inicio', alvo = null, busca = '', filtro = 'todos', sim = null;
const ic = { inicio: 'M3 11l9-7 9 7v9H3zM9 20v-6h6v6', clientes: 'M9 11a4 4 0 100-8 4 4 0 000 8zM2 21c0-4 3-6 7-6s7 2 7 6M16 4a4 4 0 010 7M18 15c3 .7 4 3 4 6', novo: 'M12 5v14M5 12h14', vencimentos: 'M4 6h16v14H4zM4 10h16M8 3v4M16 3v4', emprestimos: 'M3 7h18v11H3zM12 15a2.5 2.5 0 100-5 2.5 2.5 0 000 5M6 12.5h.01M18 12.5h.01', caixa: 'M4 7h16v13H4zM4 7l3-3h10l3 3M9 12h6', simulador: 'M5 3h14v18H5zM8 7h8M8 12h.01M12 12h.01M16 12h.01M8 16h.01M12 16h.01M16 16h.01', ajustes: 'M10.2 5.5L10.4 2.9L13.6 2.9L13.8 5.5L15.3 6.2L17.3 4.5L19.5 6.7L17.8 8.7L18.5 10.2L21.1 10.4L21.1 13.6L18.5 13.8L17.8 15.3L19.5 17.3L17.3 19.5L15.3 17.8L13.8 18.5L13.6 21.1L10.4 21.1L10.2 18.5L8.7 17.8L6.7 19.5L4.5 17.3L6.2 15.3L5.5 13.8L2.9 13.6L2.9 10.4L5.5 10.2L6.2 8.7L4.5 6.7L6.7 4.5L8.7 6.2zM12 14.8a2.8 2.8 0 100-5.6 2.8 2.8 0 000 5.6', relatorio: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3', notas: 'M5 3h14v18H5zM9 8h6M9 12h6M9 16h3', historico: 'M4 12a8 8 0 108-8 8 8 0 00-7 4M4 4v4h4M12 8v5l3 2', mais: 'M5 12h.01M12 12h.01M19 12h.01', voz: 'M12 3a3 3 0 013 3v5a3 3 0 01-6 0V6a3 3 0 013-3zM5.500 11a6.500 6.500 0 0013 0M12 17.500V21', pix: 'M12 3l9 9-9 9-9-9zM8 12h8', quitar: 'M5 12.500l4.500 4.500L19 7.500', cobrar: 'M4 20l1.3-4A8 8 0 118.5 19zM12 8v4.5M12 15.2h.01', ajuda: 'M12 21a9 9 0 100-18 9 9 0 000 18M9.6 9.5a2.5 2.5 0 114 2c-1 .7-1.600 1.200-1.600 2.200M12 16.800h.01', lixeira: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', pedido: 'M6 3h9l4 4v14H6zM9 12h7M9 16h7M9 8h3', renegociar: 'M4 9a8 8 0 0114-3l2 2M20 4v4h-4M20 15a8 8 0 01-14 3l-2-2M4 20v-4h4' };
const sv = k => `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ic[k] || k}"/></svg>`;
const menu = [['inicio', 'Início'], ['clientes', 'Clientes'], ['novo', 'Lançar', 'novo'], ['vencimentos', 'Vencimentos'], ['emprestimos', 'Empréstimos', 'so'], ['relatorio', 'Relatório', 'so'], ['caixa', 'Caixa', 'so'], ['simulador', 'Simulador', 'so'], ['notas', 'Anotações', 'so'], ['historico', 'Alterações', 'so'], ['ajustes', 'Configurações', 'so'], ['ajuda', 'Ajuda', 'so'], ['mais', 'Mais', 'mais']];
$('#nav').innerHTML = '<span id="ind" aria-hidden="true"></span>' + menu.map(([k, t, c]) => `<button class="${c || ''}" data-a="${k === 'novo' || k === 'mais' ? k : 'ir'}" data-v="${k}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ic[k]}"/></svg>${t}</button>`).join('');

// Número com DDD vira link do WhatsApp. Com "+" na frente, vale o código do país digitado.
function zap(t) { t = String(t || '').trim(); if (/[a-z@]/i.test(t)) return ''; let d = t.replace(/\D/g, ''); if (t.startsWith('+')) return d.length >= 8 && d.length <= 15 ? d : ''; d = d.replace(/^0+/, ''); return d.length === 10 || d.length === 11 ? '55' + d : (d.length === 12 || d.length === 13) && d.startsWith('55') ? d : ''; }
const balao = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 20l1.300-4A8 8 0 118.500 19zM9 10.500h6M9 13.500h4"/></svg>';
const btZap = (c, txt) => { const z = zap(c?.contato); if (!z) return ''; const cl = txt ? 'btn wa' : 'wa ic', lb = `aria-label="Chamar ${esc(c.nome)} no WhatsApp"`; return demo ? `<button class="${cl}" data-a="zapDemo" ${lb}>${balao}${txt || ''}</button>` : `<a class="${cl}" href="https://wa.me/${z}" target="_blank" rel="noopener" ${lb}>${balao}${txt || ''}</a>`; };
const quando = p => p.dias < 0 ? `atrasada há ${-p.dias} ${p.dias === -1 ? 'dia' : 'dias'}` : p.dias === 0 ? 'vence hoje' : p.dias === 1 ? 'vence amanhã' : `vence em ${p.dias} dias`;
const ETQ = { emdia: ['Paga em dia', 'ok'], costuma: ['Costuma atrasar', 'am'], atraso: ['Em atraso', 'mau'], nova: ['Sem histórico', ''] };
const etq = es => { const [t, c] = ETQ[N.etiqueta(es)]; return `<em class="etq ${c}">${t}</em>`; };
const liParc = ({ e, p }) => `<div class="li"><button class="in" data-a="emp" data-v="${esc(e.id)}">${dia(p.venc, p.dias < 0)}<span><b>${esc(nomeDe(e))}</b><small class="${p.dias < 0 ? 'mau' : ''}">Parcela ${p.i + 1} de ${e.parcelas.length}, ${quando(p)}</small></span><span class="d"><b>${real(p.falta)}</b></span></button>${btZap(pega(e.cliente))}</div>`;
const liNota = (n, comNome = true) => { const c = comNome && n.cliente && pega(n.cliente); return `<button class="li" data-a="nota" data-v="${esc(n.id)}"><span><b>${esc(n.titulo)}</b><small style="overflow-wrap:anywhere">${c ? esc(c.nome) + (n.texto ? ', ' : '') : ''}${esc(n.texto || (c ? '' : dataBR(n.data)))}</small></span><b class="d" style="font-size:20px">${esc(n.numero)}</b></button>`; };
const notasDe = id => lista('nota').filter(n => n.cliente === id).sort((a, b) => b.data.localeCompare(a.data));
const abertas = () => emps().flatMap(e => N.situacao(e).parcelas.filter(p => p.falta > 0).map(p => ({ e, p }))).sort((a, b) => a.p.dias - b.p.dias);
const liEmp = (e, comNome = true) => { const s = N.situacao(e); return `<button class="li" data-a="emp" data-v="${esc(e.id)}">${comNome ? av(nomeDe(e)) : ''}<span><b>${comNome ? esc(nomeDe(e)) : real(e.valor) + ' em ' + dataBR(e.data)}</b><small class="${s.estado === 'atrasado' ? 'mau' : s.estado === 'quitado' ? 'ok' : ''}">${comNome ? real(e.valor) + ', ' : ''}${s.estado === 'atrasado' ? 'em atraso' : s.estado}</small><i class="fio"><i style="width:${s.total ? (s.total - s.resta) / s.total * 100 : 0}%"></i></i></span><span class="d"><b>${real(s.resta)}</b><small>${s.resta ? 'falta receber' : 'recebido ' + real(s.pago)}</small></span></button>`; };
const fichaCli = c => { const es = emps().filter(e => e.cliente === c.id), ss = es.map(e => N.situacao(e)); return { es, deve: ss.reduce((a, s) => a + s.resta, 0), pago: ss.reduce((a, s) => a + s.pago, 0), atraso: ss.reduce((a, s) => a + s.atraso, 0) }; };
const usado = (id, menos) => emps().filter(e => e.cliente === id && e.id !== menos).reduce((a, e) => a + N.situacao(e).principal, 0);
const semAcento = s => String(s || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const filtros = (extra) => `<input id="busca" type="search" placeholder="Buscar por nome ou contato" aria-label="Buscar" value="${esc(busca)}"><div class="chips">${[['todos', 'Todos'], ['em dia', 'Em dia'], ['atrasado', 'Atrasados'], ['quitado', extra]].map(([k, t]) => `<button class="chip" data-a="filtro" data-v="${k}" aria-pressed="${filtro === k}">${t}</button>`).join('')}</div><div id="lista"></div>`;

function pintaLista() { pintando = true; try { pintaLista_(); } finally { pintando = false; } }
function pintaLista_() {
  const el = $('#lista'); if (!el) return; const q = semAcento(busca);
  let h = '';
  if (tela === 'clientes') {
    const cs = clientes().filter(c => semAcento(c.nome + ' ' + c.contato).includes(q)).map(c => ({ c, f: fichaCli(c) })).filter(({ f }) => filtro === 'todos' || filtro === (f.atraso ? 'atrasado' : f.deve ? 'em dia' : 'quitado'));
    h = cs.map(({ c, f }) => `<div class="li"><button class="in" data-a="cli" data-v="${esc(c.id)}">${av(c.nome)}<span><b>${esc(c.nome)}</b> ${etq(f.es)}<small>${esc(c.contato || 'Sem contato')}</small></span><span class="d"><b>${real(f.deve)}</b><small class="${f.atraso ? 'mau' : f.deve ? '' : 'ok'}">${f.atraso ? real(f.atraso) + ' em atraso' : f.deve ? 'em dia' : 'não deve nada'}</small></span></button>${btZap(c)}</div>`).join('');
  } else {
    h = emps().filter(e => { const c = pega(e.cliente); return semAcento(nomeDe(e) + ' ' + (c?.contato || '')).includes(q) && (filtro === 'todos' || N.situacao(e).estado === filtro); }).sort((a, b) => b.data.localeCompare(a.data)).map(e => liEmp(e)).join('');
  }
  const nada = tela === 'clientes' ? !clientes().length : !emps().length;
  el.innerHTML = h || `<div class="vazio">${nada ? (tela === 'clientes' ? 'Nenhum cliente ainda. Cadastre a primeira pessoa para poder lançar um empréstimo.' : 'Nenhum empréstimo ainda.') : 'Nada encontrado com essa busca e esse filtro.'}${nada ? `<button class="btn" data-a="${tela === 'clientes' ? 'novoCli' : 'novoEmp'}">${tela === 'clientes' ? 'Cadastrar cliente' : 'Lançar empréstimo'}</button>` : ''}</div>`;
}

// A pedra do cartão: camadas de ônix polido. O veio do meio é o dinheiro de verdade, na proporção de cada parte.
const onda = (x, y, k) => x + Math.sin(y / 30 + k) * 15 + Math.sin(y / 15 + k * 2.3) * 2;
const linha = (x, k, de = 0, ate = 100) => { let d = ''; for (let y = de; y <= ate; y += 4) d += (d ? 'L' : 'M') + onda(x, y, k).toFixed(1) + ' ' + y; return d; };
function pedra() {
  const cs = [[0, .5, 0], [16, .16, 0], [27, .1, 1], [58, .34, 0], [66, .12, 1], [98, .2, 0], [124, .08, 1], [131, .42, 0], [160, .12, 0], [178, .1, 1], [214, .26, 0], [223, .1, 0], [262, .14, 1], [300, .08, 0]], c = (x, i) => { let d = ''; for (let a = 0; a <= 100; a += 2) { const t = a / 100 * Math.PI, R = 70 + x + Math.sin(t * 3 + i * .22) * 11 + Math.sin(t * 7 + i * .5) * 3; d += (d ? 'L' : 'M') + (430 - Math.sin(t) * R * 1.05).toFixed(1) + ' ' + (62 - Math.cos(t) * R * .92).toFixed(1); } return d; };
  return `<svg class="pd" viewBox="0 0 400 220" preserveAspectRatio="xMaxYMin slice" aria-hidden="true"><defs><linearGradient id="pdl" x1="0" x2="1"><stop offset=".28" stop-color="#fff" stop-opacity="0"/><stop offset=".8" stop-color="#fff"/></linearGradient><mask id="pdm"><rect width="400" height="220" fill="url(#pdl)"/></mask></defs><g mask="url(#pdm)">${[...cs].reverse().map(([x, o, f], i) => `<path d="${c(x, cs.length - i)}" fill="${f ? '#232327' : '#0f0f12'}" stroke="#f4f3ef" stroke-opacity="${o}" stroke-width="${o > .3 ? 1.3 : .8}"/>`).join('')}</g></svg>`;
}
function veia(f) {
  const t = f.reduce((a, x) => a + x[1], 0); if (!t) return '<div class="vei vaz" aria-hidden="true"></div>'; let x = 0; const W = 1000, ps = f.map(([cor, v, risco]) => { const p = { cor, risco, i: x, f: x += Math.max(.035, v / t) * W }; return p; }), k = W / x; ps.forEach(p => { p.i *= k; p.f *= k; });
  return `<svg class="vei" viewBox="0 0 1000 100" preserveAspectRatio="none" aria-hidden="true">${ps.map((p, n) => { const de = n ? linha(p.i, n) : 'M-40 0L-40 100', ate = n < ps.length - 1 ? linha(p.f, n + 1) : 'M1040 0L1040 100', volta = ate.slice(1).split('L').reverse().join('L'); let l = ''; for (let q = 0, a = p.i + 24; a < p.f - 20 && q < 40; q++) { const m = (a - p.i) / (p.f - p.i); l += `<path d="${linha(a, n * (1 - m) + (n + 1) * m)}" fill="none" stroke="${p.risco}" stroke-opacity="${[1, .45, .7, .35, .6][q % 5]}" stroke-width="${[2, 1, 1, 5, 1][q % 5]}" vector-effect="non-scaling-stroke"/>`; a += [16, 62, 13, 88, 30, 120, 18, 74][q % 8]; } return `<path d="${de}L${volta}Z" fill="${p.cor}"/>${l}${n ? `<path d="${linha(p.i, n)}" fill="none" stroke="#0c0c0e" stroke-width="2.5" vector-effect="non-scaling-stroke"/>` : ''}`; }).join('')}</svg>`;
}

// ---------- cobrar ----------
function aCobrar() { const m = new Map(); for (const x of abertas()) if (x.p.dias <= 0 && pega(x.e.cliente)) { const g = m.get(x.e.cliente) || { c: pega(x.e.cliente), l: [], v: 0, at: 0 }; g.l.push(x); g.v += x.p.falta; if (x.p.dias < 0) g.at += x.p.falta; m.set(x.e.cliente, g); } return [...m.values()].sort((a, b) => a.l[0].p.dias - b.l[0].p.dias); }
const chama = n => { const p = n.trim().split(/\s+/); return /^(dona|seu|dr|dra|sr|sra)\.?$/i.test(p[0]) ? p.slice(0, 2).join(' ') : p[0]; };
function msgCobra(g, pix) {
  const l = g.l, R = N.real, d = p => dataBR(p.venc).slice(0, 5); let t = `Oi, ${chama(g.c.nome)}! Tudo bem? `;
  t += !g.at ? `Passando para lembrar que ${l.length > 1 ? `suas parcelas, no total de ${R(g.v)}, vencem` : `sua parcela de ${R(g.v)} vence`} hoje.` : l.length > 1 ? `Ficaram em aberto ${R(g.v)}: ${l.slice(0, 6).map(({ p }) => `${R(p.falta)} ${p.dias < 0 ? 'de ' + d(p) : 'de hoje'}`).join(', ')}${l.length > 6 ? ' e outras' : ''}. Consegue acertar ou prefere combinar uma data?` : `A parcela de ${R(g.v)}, de ${d(l[0].p)}, ainda está em aberto. Consegue acertar ou prefere combinar uma data?`;
  return pix && config.pix ? t + `\n\nPix copia e cola:\n${N.pix({ ...config.pix, valor: g.v })}` : t;
}
function textoCobra(novo) { const t = $('#cb-t'), g = aCobrar().find(x => x.c.id === t?.dataset.c); if (!g) return; if (novo) t.value = msgCobra(g, $('#cb-pix')?.checked); const a = $('#cb-ir'); if (a?.href) a.href = `https://wa.me/${zap(g.c.contato)}?text=${encodeURIComponent(t.value)}`; }
document.addEventListener('input', ev => { if (ev.target.id === 'cb-t') textoCobra(); });
// ---------- relatório por pedido ----------
let ped = { sobre: 'mov', cliente: '', mes: '' };
const MESES = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'], nomeMes = m => `${MESES[m.slice(5) - 1]} de ${m.slice(0, 4)}`;
function mesesCom() { const s = new Set([hoje().slice(0, 7)]); for (const d of [...emps(), ...caixa(), ...lista('nota')]) { s.add(d.data.slice(0, 7)); (d.pagamentos || []).forEach(p => s.add(p.data.slice(0, 7))); (d.parcelas || []).forEach(p => s.add(p.venc.slice(0, 7))); } if (ped.mes) s.add(ped.mes); return [...s].sort().reverse(); }
// Uma descrição só serve para a tela e para o PDF. l: linhas da tela [título, detalhe, valor, classe]; v: colunas do PDF.
function montaRel({ sobre, cliente, mes }) {
  const R = real, c = cliente && pega(cliente), no = d => !mes || d.slice(0, 7) === mes, es = emps().filter(e => !c || e.cliente === c.id), quem = c ? ` de ${c.nome}` : '', per = mes ? `, ${nomeMes(mes)}` : '', D = (t, x, w, a) => ({ t, x, w, a });
  if (sobre === 'notas') { const l = lista('nota').filter(n => (!c || n.cliente === c.id) && no(n.data)).sort((a, b) => b.data.localeCompare(a.data)); return { t: `Anotações${c ? ' sobre ' + c.nome : ''}${per}`, n: [], s: [{ notas: l, vazio: 'Nenhuma anotação aqui.' }] }; }
  const ab = abertas().filter(x => !c || x.e.cliente === c.id);
  if (sobre === 'atraso') {
    const l = ab.filter(x => x.p.dias < 0), tot = l.reduce((a, x) => a + x.p.falta, 0), qs = new Set(l.map(x => x.e.cliente)).size;
    return { t: `Atrasados${quem}`, n: [['Total em atraso', R(tot), tot ? 'mau' : ''], ['Clientes', String(qs)], ['Parcelas', String(l.length)], ['Mais antiga', l.length ? `${-l[0].p.dias} ${l[0].p.dias === -1 ? 'dia' : 'dias'}` : 'nenhuma']], s: [{ t: 'Parcelas atrasadas', cols: [D('Cliente', 14, 66), D('Venceu em', 84, 26), D('Parcela', 114, 24), D('Atraso', 142, 24), D('Falta', 196, 30, 'right')], vazio: 'Ninguém em atraso.', l: l.map(({ e, p }) => ({ a: ['emp', e.id], l: [nomeDe(e), `Parcela ${p.i + 1} de ${e.parcelas.length}, venceu em ${dataBR(p.venc)}`, R(p.falta), 'mau'], v: [nomeDe(e), dataBR(p.venc), `${p.i + 1} de ${e.parcelas.length}`, `${-p.dias} d`, R(p.falta)], mau: 4 })) }] };
  }
  const pg = es.flatMap(e => (e.pagamentos || []).filter(p => no(p.data)).map(p => ({ e, p }))).sort((a, b) => b.p.data.localeCompare(a.p.data)), ne = es.filter(e => no(e.data)).sort((a, b) => b.data.localeCompare(a.data)), pa = ab.filter(x => no(x.p.venc)), cx = c ? [] : caixa().filter(x => no(x.data)).sort((a, b) => b.data.localeCompare(a.data)), soma = (l, f) => l.reduce((a, x) => a + f(x), 0), f = c && fichaCli(c);
  return { t: c ? `Relatório de ${c.nome}${per}` : mes ? `Relatório de ${nomeMes(mes)}` : 'Relatório de todo o período', n: [['Emprestado', R(soma(ne, e => e.valor))], ['Recebido', R(soma(pg, x => x.p.valor)), 'ok'], ...(c ? [['Deve hoje', R(f.deve)], ['Em atraso hoje', R(f.atraso), f.atraso ? 'mau' : '']] : [['Colocado no caixa', R(soma(cx.filter(x => x.tipo === 'entrada'), x => x.valor))], ['Retirado do caixa', R(soma(cx.filter(x => x.tipo !== 'entrada'), x => x.valor))]])], s: [
    { t: 'Pagamentos recebidos', cols: [D('Data', 14, 24), D('Cliente', 42, 80), D('Forma', 128, 34), D('Valor', 196, 32, 'right')], vazio: 'Nenhum pagamento.', l: pg.map(({ e, p }) => ({ a: ['emp', e.id], l: [c ? dataBR(p.data) : nomeDe(e), c ? p.forma || '' : `${dataBR(p.data)}, ${p.forma || ''}`, R(p.valor), 'ok'], v: [dataBR(p.data), nomeDe(e), p.forma || '', R(p.valor)] })) },
    { t: 'Empréstimos feitos', cols: [D('Data', 14, 24), D('Cliente', 42, 58), D('Emprestado', 136, 32, 'right'), D('A receber', 166, 28, 'right'), D('Falta hoje', 196, 28, 'right')], vazio: 'Nenhum empréstimo.', l: ne.map(e => { const s = N.situacao(e); return { a: ['emp', e.id], l: [c ? dataBR(e.data) : nomeDe(e), `${c ? '' : dataBR(e.data) + ', '}${s.resta ? 'falta ' + R(s.resta) : 'quitado'}`, R(e.valor), ''], v: [dataBR(e.data), nomeDe(e), R(e.valor), R(s.total), R(s.resta)] }; }) },
    { t: mes ? 'Parcelas do mês ainda em aberto' : 'Parcelas em aberto', cols: [D('Vencimento', 14, 24), D('Cliente', 42, 64), D('Parcela', 110, 22), D('Situação', 134, 32), D('Falta', 196, 28, 'right')], vazio: 'Nenhuma parcela em aberto.', l: pa.map(({ e, p }) => ({ a: ['emp', e.id], l: [c ? dataBR(p.venc) : nomeDe(e), `${c ? '' : dataBR(p.venc) + ', '}parcela ${p.i + 1} de ${e.parcelas.length}`, R(p.falta), p.dias < 0 ? 'mau' : ''], v: [dataBR(p.venc), nomeDe(e), `${p.i + 1} de ${e.parcelas.length}`, p.dias < 0 ? `atrasada, ${-p.dias} d` : p.dias ? 'a vencer' : 'vence hoje', R(p.falta)], mau: p.dias < 0 ? 3 : 0 })) },
    ...(c ? [] : [{ t: 'Caixa', cols: [D('Data', 14, 24), D('Descrição', 42, 100), D('Valor', 196, 34, 'right')], vazio: 'Nenhuma entrada ou retirada.', l: cx.map(x => { const e = x.tipo === 'entrada', v = (e ? '+' : '-') + R(x.valor); return { a: ['verCaixa', x.id], l: [x.desc || (e ? 'Entrada' : 'Retirada'), dataBR(x.data), v, e ? 'ok' : ''], v: [dataBR(x.data), x.desc || (e ? 'Entrada' : 'Retirada'), v] }; }) }])] };
}
const DUVIDAS = [
  ['Por onde eu começo?', 'Coloque quanto dinheiro você tem em caixa. Depois toque em Emprestar, escolha ou cadastre a pessoa e diga o valor e as parcelas. O app calcula as datas.'],
  ['A pessoa pagou só uma parte. E agora?', 'Toque em Recebi um pagamento e coloque o valor que entrou. Ele abate primeiro a parcela mais antiga, e o resto continua em aberto.'],
  ['O app sabe quando o Pix cai?', 'Não. Ele monta o QR Code com a sua chave, e o dinheiro vai direto para a sua conta. Confira no seu banco e registre o pagamento aqui.'],
  ['Lancei errado. Dá para voltar?', 'Logo depois de lançar, toque em Desfazer. O que você apagar fica 30 dias na Lixeira, em Configurações.'],
  ['Por que não consigo cobrar o valor que eu quero?', 'Entre pessoas físicas, a lei limita os juros. O app mostra até quanto dá para receber naquele prazo e não salva acima disso.'],
  ['A pessoa não vai conseguir pagar na data.', 'Abra o empréstimo e toque em Renegociar. Você muda as datas e o número de parcelas, e o que já foi pago continua valendo.'],
  ['Como eu falo com o app?', 'Toque no microfone e diga o que aconteceu, como “a Maria pagou 100 reais no Pix”. Você confere antes de salvar. Também dá para pedir “relatório da Maria em dezembro”.'],
  ['Se eu trocar de celular, perco tudo?', window.onixBase ? 'Se você entrou com uma conta, é só entrar de novo no aparelho novo. Sem conta, os dados ficam só neste aparelho: baixe o backup em Configurações e restaure no outro.' : 'Não. Os dados ficam na sua conta do Claude. Mesmo assim, baixe um backup de vez em quando em Configurações.'],
  ['Esqueci o PIN.', 'Na tela do PIN, toque em Esqueci o PIN e responda com a palavra que você cadastrou.'],
  ['Alguém mais vê os meus dados?', 'Não. Só entra quem tem a sua conta ou o seu aparelho destravado. Para proteger mais, ligue o PIN em Configurações.']
];

const telas = {
  cobrar() {
    const l = aCobrar(), tot = l.reduce((a, g) => a + g.v, 0);
    return `<button class="volta" data-a="ir" data-v="vencimentos">Voltar para vencimentos</button><div class="cab"><h1>Cobrar hoje</h1><p class="soft">${l.length ? `${l.length === 1 ? '1 pessoa' : l.length + ' pessoas'}, ${real(tot)} no total. Quem vence hoje e quem atrasou.` : 'Ninguém para cobrar hoje.'}</p></div>${l.map(g => `<div class="cb"><div class="row"><div><h2>${esc(g.c.nome)}</h2><p class="soft sm">${g.l.length === 1 ? '1 parcela' : g.l.length + ' parcelas'}, ${g.at ? 'desde ' + dataBR(g.l[0].p.venc) : g.l.length === 1 ? 'vence hoje' : 'vencem hoje'}</p>${g.c.cobrado === hoje() ? '<p class="sm ok">Mensagem aberta hoje</p>' : ''}</div><b class="d ${g.at ? 'mau' : ''}">${real(g.v)}</b></div><div class="chips"><button class="btn wa" data-a="cobra" data-v="${esc(g.c.id)}">${balao}Mandar mensagem</button><button class="btn sec" data-a="pagar" data-e="${esc(g.l[0].e.id)}">Recebi</button></div></div>`).join('') || '<div class="vazio">Quando alguma parcela vencer, a pessoa aparece aqui com a mensagem pronta.</div>'}`;
  },
  pedido() {
    if (ped.cliente && !pega(ped.cliente)) ped.cliente = ''; const r = montaRel(ped);
    return `<button class="volta" data-a="ir" data-v="relatorio">Voltar para o relatório</button><div class="cab row"><h1>${esc(r.t)}</h1>${downloads ? '<button class="btn" data-a="pedPdf">Baixar em PDF</button>' : ''}</div>
    <div class="chips">${[['mov', 'Tudo'], ['atraso', 'Atrasados'], ['notas', 'Anotações']].map(([k, t]) => `<button class="chip" data-a="pedSobre" data-v="${k}" aria-pressed="${ped.sobre === k}">${t}</button>`).join('')}</div>
    <div class="g2"><label class="f">Cliente<select id="pd-cli">${opts([['', 'Todos'], ...clientes().map(c => [c.id, c.nome])], ped.cliente)}</select></label>${ped.sobre === 'atraso' ? '' : `<label class="f">Mês<select id="pd-mes">${opts([['', 'Todo o período'], ...mesesCom().map(m => [m, nomeMes(m)])], ped.mes)}</select></label>`}</div>
    ${r.n.length ? `<div class="nums q">${r.n.map(([t, v, c]) => `<div><span class="soft sm">${t}</span><b class="${c || ''}">${v}</b></div>`).join('')}</div>` : ''}
    ${r.s.map(s => s.notas ? s.notas.map(n => liNota(n, !ped.cliente)).join('') || `<p class="vazio">${s.vazio}</p>` : `<h2 class="tit">${s.t}</h2>${s.l.map(({ a, l: [t, d, v, c] }) => `<button class="li" data-a="${a[0]}" data-v="${esc(a[1])}"><span><b>${esc(t)}</b><small>${esc(d)}</small></span><b class="d ${c}">${v}</b></button>`).join('') || `<p class="soft">${s.vazio}</p>`}`).join('')}`;
  },
  lixeira() {
    const l = lista('lixo').sort((a, b) => b.em.localeCompare(a.em));
    return `<button class="volta" data-a="ir" data-v="ajustes">Voltar para configurações</button><div class="cab row"><h1>Lixeira</h1>${l.length ? '<button class="btn sec" data-a="esvazia">Esvaziar</button>' : ''}</div><p class="soft">O que você apaga fica aqui por 30 dias e depois some de vez.</p><div style="margin-top:12px">${l.map(x => { const f = 30 - N.dias(x.em, hoje()); return `<div class="cb"><b>${esc(tapa(x.t))}</b><p class="soft sm">Apagado em ${dataBR(x.em)}, ${f > 1 ? `some em ${f} dias` : 'some amanhã'}</p><div class="chips"><button class="btn sec" data-a="devolve" data-v="${esc(x.id)}">Devolver</button><button class="btn per" data-a="some" data-v="${esc(x.id)}">Apagar de vez</button></div></div>`; }).join('') || '<div class="vazio">A lixeira está vazia.</div>'}</div>`;
  },
  ajuda() { return `<div class="cab"><h1>Ajuda</h1></div>${DUVIDAS.map(([p, t]) => `<details class="aj"><summary>${p}</summary><p>${t}</p></details>`).join('')}<div class="chips" style="margin-top:20px"><button class="btn sec" data-a="tour">Ver o tour</button></div>`; },
  inicio() {
    const r = N.resumo(emps(), caixa()), ab = abertas(), at = ab.filter(x => x.p.dias <= 7);
    const faixa = [['#f1efe7', r.caixa, '#d3cebf'], ['#4fae7c', r.emprestado - r.principalAtraso, '#7cc9a0'], ['#e2675a', r.principalAtraso, '#f09487']].filter(f => f[1] > 0), h = new Date().getHours(), nm = (config.nome || '').trim().split(/\s+/)[0], sem = ab.filter(x => x.p.dias >= 0 && x.p.dias <= 7).reduce((a, x) => a + x.p.falta, 0);
    return `<div class="oi"><h1>${h < 5 || h > 17 ? 'Boa noite' : h < 12 ? 'Bom dia' : 'Boa tarde'}${nm && !demo ? ', ' + esc(nm) : ''}</h1></div>
    <div class="topo2"><div class="placa saldo">${pedra()}<p>Meu dinheiro</p><p class="vg" data-v="${r.total}">${real(r.total)}</p>
    ${veia(faixa)}
    <div class="sd"><span><i style="background:#f4f3ef"></i>Em caixa<b class="${r.caixa < 0 ? 'mau' : ''}">${real(r.caixa)}</b></span><span><i style="background:#4fae7c"></i>${r.principalAtraso ? 'Emprestado, em dia' : 'Emprestado'}<b>${real(r.emprestado - r.principalAtraso)}</b></span>${r.principalAtraso ? `<span class="tr"><i style="background:#e2675a"></i>Emprestado, em atraso<b>${real(r.principalAtraso)}</b></span>` : ''}</div></div>
    <div class="acoes"><button class="btn" data-a="pagar">Recebi um pagamento</button>${[['novoEmp', 'M12 20V6M6 12l6-6 6 6M5 3h14', 'Emprestar'], ['novoCli', 'M10 11a4 4 0 100-8 4 4 0 000 8zM3 21c0-4 3-6 7-6 1.500 0 3 .3 4 1M18 14v7M14.500 17.500h7', 'Novo cliente'], ['voz', 'voz', 'Falar']].map(([a, i, t]) => `<button class="ac ${a === 'voz' ? 'vd' : ''}" data-a="${a}">${sv(i)}${t}</button>`).join('')}</div></div>
    <div class="nums q"><div><span class="soft sm">A receber</span><b>${real(r.receber)}</b></div><div><span class="soft sm">Em atraso</span><b class="${r.atraso ? 'mau' : ''}">${real(r.atraso)}</b></div><div><span class="soft sm">Vence em 7 dias</span><b>${real(sem)}</b></div><div><span class="soft sm">Recebido no mês</span><b class="ok">${real(r.mes)}</b></div></div>
    ${lembrete()}${at.length ? `<div class="row tit"><h2>Precisa da sua atenção</h2>${aCobrar().length ? '<button class="btn sec" data-a="ir" data-v="cobrar">Cobrar hoje</button>' : ''}</div>` : '<h2 class="tit">Nada vencendo nos próximos 7 dias</h2>'}${at.slice(0, 6).map(liParc).join('')}${at.length > 6 ? '<button class="volta" data-a="ir" data-v="vencimentos">Ver todos os vencimentos</button>' : ''}
    ${!emps().length ? `<div class="vazio">Comece colocando quanto você tem em caixa. Depois cadastre um cliente e lance o empréstimo.<button class="btn" data-a="novoCaixa">Colocar dinheiro no caixa</button></div>` : ''}${graficos()}`;
  },
  clientes: () => `<div class="cab row"><h1>Clientes</h1><button class="btn" data-a="novoCli">Novo cliente</button></div>${filtros('Sem dívida')}`,
  emprestimos: () => `<div class="cab row"><h1>Empréstimos</h1><button class="btn" data-a="novoEmp">Novo empréstimo</button></div>${filtros('Quitados')}`,
  cliente() {
    const c = pega(alvo); if (!c) return telas.clientes(tela = 'clientes'); const f = fichaCli(c);
    const hist = f.es.flatMap(e => [{ d: e.data, t: 'Pegou emprestado', v: e.valor, e }, ...(e.pagamentos || []).map(p => ({ d: p.data, t: 'Pagou', v: p.valor, e, ok: 1 }))]).sort((a, b) => b.d.localeCompare(a.d));
    return `<button class="volta" data-a="ir" data-v="clientes">Voltar para clientes</button><div class="row topc">${av(c.nome)}<h1>${esc(c.nome)}<br>${etq(f.es)}</h1><button class="btn sec" data-a="editCli" data-v="${esc(c.id)}">Editar</button></div>
    <div class="row"><p class="soft">${esc(c.contato || 'Sem contato')}</p>${btZap(c, 'Chamar no WhatsApp') || `<button class="btn sec" data-a="editCli" data-v="${esc(c.id)}">Colocar WhatsApp</button>`}</div>${c.obs ? `<p style="margin-top:6px;white-space:pre-wrap;overflow-wrap:anywhere">${esc(c.obs)}</p>` : ''}
    <div class="nums q" style="margin-top:10px"><div><span class="soft sm">Quanto deve</span><b>${real(f.deve)}</b></div><div><span class="soft sm">Em atraso</span><b class="${f.atraso ? 'mau' : ''}">${real(f.atraso)}</b></div><div><span class="soft sm">Já pagou</span><b class="ok">${real(f.pago)}</b></div>${c.limite ? (u => `<div><span class="soft sm">Limite de ${real(c.limite)}</span><b class="${u > c.limite ? 'mau' : ''}">${u > c.limite ? 'passou ' + real(u - c.limite) : 'livre ' + real(c.limite - u)}</b></div>`)(usado(c.id)) : `<div><span class="soft sm">Empréstimos</span><b>${f.es.length}</b></div>`}</div>
    ${(v => v.length ? `<h2 class="tit">Vencimentos</h2>${v.slice(0, 4).map(({ e, p }) => `<button class="li" data-a="emp" data-v="${esc(e.id)}">${dia(p.venc, p.dias < 0)}<span><b>Parcela ${p.i + 1} de ${e.parcelas.length}</b><small class="${p.dias < 0 ? 'mau' : ''}">${quando(p)}</small></span><b class="d">${real(p.falta)}</b></button>`).join('')}` : '')(abertas().filter(x => x.e.cliente === c.id))}
    <div class="duas"><section><div class="row"><h2>Empréstimos</h2><button class="btn" data-a="novoEmp" data-c="${esc(c.id)}">Novo</button></div>${f.es.sort((a, b) => b.data.localeCompare(a.data)).map(e => liEmp(e, false)).join('') || '<p class="vazio">Nenhum empréstimo ainda.</p>'}</section>
    <section><h2 style="line-height:44px">Histórico</h2>${hist.map(h => `<button class="li" data-a="emp" data-v="${esc(h.e.id)}"><span><b>${h.t}</b><small>${dataBR(h.d)}</small></span><b class="d ${h.ok ? 'ok' : ''}">${real(h.v)}</b></button>`).join('') || '<p class="vazio">Sem movimentações.</p>'}</section></div>
    <div class="row tit"><h2>Anotações</h2><button class="btn sec" data-a="nota" data-c="${esc(c.id)}">Anotar</button></div>${notasDe(c.id).map(n => liNota(n, false)).join('') || '<p class="soft">Só você vê. Bom para lembrar o que foi combinado.</p>'}
    ${f.es.length ? `<div class="chips"><button class="btn sec" data-a="relCli" data-v="${esc(c.id)}">Relatório de ${esc(c.nome.trim().split(/\s+/).slice(0, 2).join(' '))}</button></div>` : ''}
    ${f.es.length ? '' : `<button class="btn per" data-a="delCli" data-v="${esc(c.id)}">Apagar cliente</button>`}`;
  },
  emprestimo() {
    const e = pega(alvo); if (!e) return telas.emprestimos(tela = 'emprestimos'); const s = N.situacao(e);
    const tag = { paga: ['ok', 'paga'], atrasada: ['mau'], hoje: [''], parcial: [''], aberta: [''] };
    return `<button class="volta" data-a="ir" data-v="emprestimos">Voltar para empréstimos</button><div class="row topc">${av(nomeDe(e))}<h1>${esc(nomeDe(e))}</h1><button class="btn sec" data-a="cli" data-v="${esc(e.cliente)}">Ver cliente</button></div>
    <div class="placa"><p class="vg">${real(s.resta)}</p><p class="${s.estado === 'atrasado' ? 'mau' : s.estado === 'quitado' ? 'ok' : ''}">${s.estado === 'quitado' ? 'Quitado' : 'para quitar' + (s.atraso ? ', ' + real(s.atraso) + ' em atraso' : ', em dia')}</p>
    <div class="prog"><i style="width:${s.total ? (s.total - s.resta) / s.total * 100 : 0}%"></i></div><p class="sm">${real(s.pago)} recebidos de ${real(s.total)}${s.desconto ? ', com desconto de ' + real(s.desconto) : ''}</p></div>
    ${s.resta ? `<div class="acoes"><button class="btn" data-a="pagar" data-e="${esc(e.id)}">Registrar pagamento</button>${[['pix', 'Receber por Pix'], ['quitar', 'Quitar hoje'], ['renegociar', 'Renegociar']].map(([a, t]) => `<button class="ac" data-a="${a}" data-v="${esc(e.id)}">${sv(a)}${t}</button>`).join('')}</div>` : ''}
    <div class="nums q"><div><span class="soft sm">Emprestado em ${dataBR(e.data)}</span><b>${real(e.valor)}</b></div><div><span class="soft sm">Parcelas</span><b>${s.parcelas.filter(p => !p.falta).length} de ${s.parcelas.length} pagas</b></div>${e.juros ? `<div><span class="soft sm">Juros</span><b>${real(e.juros)}</b></div>` : ''}</div>
    <div class="duas"><section><h2>Parcelas</h2>${s.parcelas.map(p => `<div class="li"><span><b>${p.i + 1}ª, ${dataBR(p.venc)}</b><small class="${tag[p.estado][0]}">${tag[p.estado][1] || quando(p)}${p.pago && p.falta ? ', faltam ' + real(p.falta) : ''}</small></span><b class="d">${real(p.valor)}</b></div>`).join('')}</section>
    <section><h2>Pagamentos</h2>${[...(e.pagamentos || [])].sort((a, b) => b.data.localeCompare(a.data)).map(p => `<button class="li" data-a="verPg" data-e="${esc(e.id)}" data-v="${esc(p.id)}"><span><b class="ok">${real(p.valor)}</b><small>${dataBR(p.data)}, ${esc(p.forma)}${p.anexos?.length ? `, ${p.anexos.length} anexo${p.anexos.length > 1 ? 's' : ''}` : ''}</small></span><small class="d">Abrir recibo</small></button>`).join('') || '<p class="vazio">Nenhum pagamento ainda.</p>'}</section></div>
    ${e.acordos?.length ? `<section class="sec"><h2>Renegociações</h2>${[...e.acordos].reverse().map(a => `<div class="li"><span><b>${dataBR(a.data)}</b><small>Faltavam ${real(a.resta)} em ${a.de.length} parcela${a.de.length > 1 ? 's' : ''}, até ${dataBR(a.de.at(-1).venc)}. Virou ${a.n} parcela${a.n > 1 ? 's' : ''}, até ${dataBR(a.ate)}.</small></span></div>`).join('')}</section>` : ''}
    <section class="sec"><h2>Conversas e comprovantes</h2>${anexosHtml(e.anexos, e.id, '')}</section>
    ${e.obs ? `<section class="sec"><h2>Observações</h2><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(e.obs)}</p></section>` : ''}
    <div class="chips sec">${e.pagamentos?.length || e.acordos?.length ? '' : `<button class="btn sec" data-a="editEmp" data-v="${esc(e.id)}">Editar</button>`}<button class="btn per" data-a="delEmp" data-v="${esc(e.id)}">Apagar empréstimo</button></div>`;
  },
  vencimentos() {
    const ab = abertas(), g = [['Atrasados', x => x.p.dias < 0, 'Ninguém em atraso.'], ['Hoje', x => x.p.dias === 0, 'Nada vence hoje.'], ['Próximos 7 dias', x => x.p.dias > 0 && x.p.dias <= 7, 'Nada nos próximos 7 dias.'], ['Mais para frente', x => x.p.dias > 7, 'Nada agendado.']];
    return `<div class="cab row"><h1>Vencimentos</h1>${aCobrar().length ? `<button class="btn" data-a="ir" data-v="cobrar">Cobrar hoje</button>` : ''}</div>${g.map(([t, f, v], i) => { const l = ab.filter(f); return `<section class="${i ? 'sec' : ''}"><div class="row"><h2>${t}</h2><b class="${i === 0 && l.length ? 'mau' : ''}">${l.length ? real(l.reduce((s, x) => s + x.p.falta, 0)) : ''}</b></div>${l.map(liParc).join('') || `<p class="soft">${v}</p>`}</section>`; }).join('')}`;
  },
  caixa() {
    const r = N.resumo(emps(), caixa());
    const mv = [...caixa().map(c => ({ d: c.data, t: c.desc || (c.tipo === 'entrada' ? 'Entrada' : 'Retirada'), v: c.tipo === 'entrada' ? c.valor : -c.valor, a: 'verCaixa', id: c.id })), ...emps().flatMap(e => [{ d: e.data, t: 'Empréstimo para ' + nomeDe(e), v: -e.valor, a: 'emp', id: e.id }, ...(e.pagamentos || []).map(p => ({ d: p.data, t: 'Pagamento de ' + nomeDe(e), v: p.valor, a: 'emp', id: e.id }))])].sort((a, b) => b.d.localeCompare(a.d));
    return `<div class="cab row"><h1>Caixa</h1><button class="btn" data-a="novoCaixa">Entrada ou retirada</button></div><div class="placa" style="margin-bottom:18px"><p>Disponível agora</p><p class="vg ${r.caixa < 0 ? 'mau' : ''}">${real(r.caixa)}</p></div>
    ${mv.slice(0, 200).map(m => `<button class="li" data-a="${m.a}" data-v="${esc(m.id)}"><span><b>${esc(m.t)}</b><small>${dataBR(m.d)}</small></span><b class="d ${m.v > 0 ? 'ok' : ''}">${m.v > 0 ? '+' : ''}${real(m.v)}</b></button>`).join('') || '<p class="vazio">Nenhuma movimentação. Comece registrando quanto dinheiro você tem hoje.</p>'}`;
  },
  relatorio() {
    const r = N.resumo(emps(), caixa()), cs = clientes().map(c => ({ c, f: fichaCli(c) })).filter(x => x.f.es.length).sort((a, b) => b.f.deve - a.f.deve);
    return `<div class="cab row"><h1>Relatório</h1>${downloads ? '<button class="btn" data-a="relPdf">Baixar em PDF</button>' : ''}</div>${downloads ? '<div class="chips"><button class="btn sec" data-a="relXls">Baixar planilha em Excel</button></div>' : ''}<button class="pn irp" data-a="ir" data-v="pedido">${sv('pedido')}<span><b>Relatório do seu jeito</b><small>De um cliente, de um mês, dos atrasados ou das anotações</small></span></button><p class="soft">Tudo resumido, com a posição de ${dataBR(hoje())}.${downloads ? '' : ' O PDF só baixa com o app aberto no Claude.'}</p>
    <div class="nums q" style="margin-top:12px"><div><span class="soft sm">Meu dinheiro</span><b>${real(r.total)}</b></div><div><span class="soft sm">Em caixa</span><b>${real(r.caixa)}</b></div><div><span class="soft sm">Total emprestado</span><b>${real(r.emprestado)}</b></div><div><span class="soft sm">A receber</span><b>${real(r.receber)}</b></div><div><span class="soft sm">Recebido no mês</span><b class="ok">${real(r.mes)}</b></div><div><span class="soft sm">Em atraso</span><b class="${r.atraso ? 'mau' : ''}">${real(r.atraso)}</b></div></div>
    ${iaCheia() ? `<section><h2>Resumo da inteligência artificial</h2><div class="res" style="margin-top:10px"><p id="ia" style="white-space:pre-wrap">${esc(tapa(textoIA)) || 'A IA lê os números e explica em poucas frases como está o seu dinheiro. Ela recebe códigos no lugar dos nomes, e os contatos não são enviados.'}</p></div><button class="btn sec" data-a="ia" ${pensando ? 'disabled' : ''}>${pensando ? 'Escrevendo…' : textoIA ? 'Fazer de novo' : 'Resumir com IA'}</button>${textoIA ? '<p class="soft sm" style="margin-top:8px">A IA pode errar. Confira com os números acima. O texto entra no PDF.</p>' : ''}</section>
    <section class="sec"><h2>Pergunte à IA</h2><p class="soft">Fale do seu jeito, sobre o seu dinheiro ou outro assunto. Ela só responde, não muda nada no app.</p><div id="papo" aria-live="polite">${papo.map(m => `<div class="res" style="margin:10px 0;${m.de === 'eu' ? 'background:var(--btn);color:var(--btnt);margin-left:15%' : 'margin-right:8%'}"><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(tapa(m.t))}</p></div>`).join('')}${pensando && papo.at(-1)?.de === 'eu' ? '<div class="res soft" style="margin:10px 0">Pensando…</div>' : ''}</div>
    ${papo.length ? '' : `<div class="chips">${['Quem está atrasado?', 'Quanto recebo este mês?', 'Quem paga melhor?'].map(t => `<button class="chip" data-a="perg" data-v="${t}">${t}</button>`).join('')}</div>`}<form id="fia"><label class="f">Sua pergunta<input id="perg" maxlength="500" autocomplete="off" value="${esc(perg)}"></label><button class="btn" ${pensando ? 'disabled' : ''}>Perguntar</button></form></section>` : `<section><h2>Em poucas palavras</h2><div class="res" style="margin-top:10px"><p>${esc(tapa(resumoAqui()))}</p></div></section>
    <section class="sec"><h2>Pergunte ao Ônix</h2><p class="soft">Digite aqui ou toque no microfone lá em cima. As contas são feitas no próprio aparelho.${sample ? ' Outras dúvidas vão para o Gemini, sem nenhum dado seu.' : ''}</p><div id="papo" aria-live="polite">${papo.map(m => `<div class="res" style="margin:10px 0;${m.de === 'eu' ? 'background:var(--btn);color:var(--btnt);margin-left:15%' : 'margin-right:8%'}"><p style="white-space:pre-wrap;overflow-wrap:anywhere">${esc(tapa(m.t))}</p></div>`).join('')}${pensando && papo.at(-1)?.de === 'eu' ? '<div class="res soft" style="margin:10px 0">Pensando…</div>' : ''}</div>
    ${papo.length ? '' : `<div class="chips">${['Quem está atrasado?', 'Quanto recebo este mês?', 'Quem paga melhor?'].map(t => `<button class="chip" data-a="perg" data-v="${t}">${t}</button>`).join('')}</div>`}<form id="fia"><label class="f">Sua pergunta<input id="perg" maxlength="500" autocomplete="off" value="${esc(perg)}"></label><button class="btn" ${pensando ? 'disabled' : ''}>Perguntar</button></form></section>`}
    ${graficos()}<section class="sec"><h2>Por cliente</h2>${cs.map(({ c, f }) => `<button class="li" data-a="cli" data-v="${esc(c.id)}">${av(c.nome)}<span><b>${esc(c.nome)}</b><small class="${f.atraso ? 'mau' : ''}">${f.atraso ? real(f.atraso) + ' em atraso' : f.deve ? 'em dia' : 'quitado'}, já pagou ${real(f.pago)}</small></span><span class="d"><b>${real(f.deve)}</b><small>falta receber</small></span></button>`).join('') || '<p class="vazio">Quando você lançar um empréstimo, o resumo de cada cliente aparece aqui.</p>'}</section>`;
  },
  historico() {
    const l = lista('log').flatMap(d => d.itens).reverse().sort((a, b) => b.t.localeCompare(a.t)).slice(0, 300);
    return `<div class="cab"><h1>Histórico de alterações</h1><p class="soft">O que foi criado, mudado ou apagado, e quando.</p></div>${l.map(i => `<div class="li"><span><b style="font-weight:500">${esc(tapa(i.x))}</b><small>${dataBR(i.t.slice(0, 10))} às ${esc(i.t.slice(11))}</small></span></div>`).join('') || '<p class="vazio">Nada por aqui ainda. A partir de agora, cada mudança fica registrada.</p>'}`;
  },
  notas() {
    const l = lista('nota').sort((a, b) => b.data.localeCompare(a.data) || a.titulo.localeCompare(b.titulo, 'pt-BR'));
    return `<div class="cab row"><h1>Anotações</h1><button class="btn" data-a="nota">Nova anotação</button></div><p class="soft">Guarde qualquer número ou lembrete, e ligue a um cliente se quiser. Nada daqui entra nas contas, nas dívidas ou nos recibos.</p><div style="margin-top:12px">${l.map(n => liNota(n)).join('') || '<p class="vazio">Nenhuma anotação ainda.</p>'}</div>`;
  },
  simulador() {
    sim ||= { valor: '1.000,00', n: '4', freq: 'mensal', data: hoje(), primeiro: N.somaMeses(hoje(), 1) };
    return `<div class="cab"><h1>Simulador</h1><p class="soft">Teste valores à vontade. Nada é salvo.</p></div><div class="duas"><form id="fsim" data-calc>${camposCalc(sim)}</form><div><div id="res"></div><div id="parc"></div><button class="btn" data-a="usarSim" id="btSim" style="margin-top:16px">Criar empréstimo assim</button></div></div>`;
  },
  ajustes: () => `<div class="cab"><h1>Configurações</h1></div>${contaHtml()}<div class="duas"><section><h2>Seu nome no recibo</h2><form id="fnome" style="margin-top:10px"><label class="f">Quem recebe o dinheiro<input id="nome" maxlength="80" value="${esc(config.nome)}" autocomplete="name"></label><button class="btn">Salvar nome</button></form>
    <section class="sec"><h2>Seu Pix</h2><p class="soft">Para gerar o QR Code e o copia e cola com o valor da parcela.</p><form id="fpix" style="margin-top:10px"><div class="g2"><label class="f">Tipo da chave<select id="pix-t" name="tipo">${opts([['cpf', 'CPF'], ['celular', 'Celular'], ['email', 'E-mail'], ['aleatoria', 'Aleatória'], ['cnpj', 'CNPJ']], config.pix?.tipo)}</select></label><label class="f">Chave<input id="pix-c" name="chave" maxlength="80" autocomplete="off" value="${esc(config.pix?.chave)}"></label></div><div class="g2"><label class="f">Nome no banco<input id="pix-n" name="nome" maxlength="60" value="${esc(config.pix?.nome || config.nome)}"></label><label class="f">Cidade<input id="pix-cid" name="cidade" maxlength="40" value="${esc(config.pix?.cidade)}"></label></div><p class="err" role="alert"></p><div class="chips" style="margin:0"><button class="btn">Salvar Pix</button>${config.pix ? '<button type="button" class="btn per" data-a="tiraPix">Tirar</button>' : ''}</div></form></section>
    <section class="sec"><h2>Aparência</h2><p class="soft">Vale para este aparelho.</p><div class="chips">${[['', 'Automática'], ['light', 'Clara'], ['dark', 'Escura']].map(([k, t]) => `<button class="chip" data-a="tema" data-v="${k}" aria-pressed="${(local.le('onix-tema') || '') === k}">${t}</button>`).join('')}</div></section>
    ${window.onixBase?.avisos ? `<section class="sec"><h2>Aviso de vencimento</h2><p class="soft">Uma notificação às 9h quando alguma parcela vence no dia. Não mostra nome nem valor.</p><div class="chips"><button class="btn sec" data-a="avisos">${onixBase.avisos.ligado() ? 'Desligar avisos' : 'Ligar avisos'}</button></div></section>` : ''}
    <section class="sec"><h2>PIN de abertura</h2><p class="soft">${config.pin ? 'O PIN está ligado. O app pede o código ao abrir e depois de 2 minutos fora da tela.' : 'Pede um código ao abrir. Protege de curiosos com o seu aparelho na mão.'}</p><div class="chips"><button class="btn sec" data-a="${config.pin ? 'tiraPin' : 'poePin'}">${config.pin ? 'Desligar PIN' : 'Criar PIN'}</button></div></section></section>
    <section><h2>Backup</h2><p class="soft">Baixa uma cópia com clientes, empréstimos, pagamentos, caixa e anotações. As imagens anexadas vão junto.${window.onixBase ? conta()?.usuario() ? ' Seus dados estão na sua conta, mas ter uma cópia sua nunca é demais.' : ' <b>Seus dados ficam só neste aparelho</b>, então baixe um backup toda semana.' : ''}</p><div class="chips">${downloads ? '<button class="btn sec" data-a="backup">Baixar backup</button>' : '<p class="soft">O download não está disponível nesta tela.</p>'}<label class="arq">Restaurar backup<input type="file" id="fback" accept=".json,application/json"></label></div>
    <section class="sec"><h2>Limite de juros</h2><p class="soft">Entre pessoas físicas, a lei permite até ${pct(N.TETO_MES)} ao mês, o dobro da taxa legal de ${N.REF_TETO}. O app usa esse limite em "Quanto vou receber".</p></section>
    <section class="sec"><h2>Tour pelo app</h2><p class="soft">Um passeio rápido mostrando para que serve cada parte.</p><div class="chips"><button class="btn sec" data-a="tour">Ver o tour</button></div></section>
    <section class="sec"><h2>Exemplos</h2><p class="soft">${demo ? 'Você está vendo dados inventados.' : 'Veja o app com dados inventados, sem mexer nos seus.'}</p><div class="chips"><button class="btn sec" data-a="${demo ? 'usarReal' : 'verDemo'}">${demo ? 'Usar meus dados' : 'Ver exemplos'}</button></div></section>
    <section class="sec"><h2>Lixeira</h2><p class="soft">O que você apaga fica guardado por 30 dias.</p><div class="chips"><button class="btn sec" data-a="ir" data-v="lixeira">Abrir lixeira${lista('lixo').length ? ` (${lista('lixo').length})` : ''}</button></div></section>
    <section class="sec"><h2>Ajuda</h2><div class="chips"><button class="btn sec" data-a="ir" data-v="ajuda">Dúvidas comuns</button></div></section>
    ${window.onixBase ? `<section class="sec"><h2>Privacidade</h2><p><a href="privacidade.html">Política de privacidade</a><br><a href="termos.html">Termos de uso</a></p>${!conta()?.usuario() && !demo ? '<div class="chips"><button class="btn per" data-a="apagaTudo">Apagar tudo deste aparelho</button></div>' : ''}</section>` : ''}</section></div>`
};
// ---------- conta ----------
const conta = () => window.onixBase?.conta;
// ---------- tour ----------
const passeio = $('#tour'); let passo = 0, passos = [], tourVisto = false;
const alvoDe = s => [...document.querySelectorAll(s || 'x')].find(e => e.offsetParent !== null || getComputedStyle(e).position === 'fixed' && e.offsetWidth);
function abreTour() {
  if (passeio.open || dlg.open || $('#app').hidden || tela !== 'inicio') return; tourVisto = true; local.poe('onix-tour', '1'); passo = 0; const cel = innerWidth < 860, vazio = !demo && col && !caixa().length && !emps().length;
  passos = [
    ['', 'Conheça o Ônix', 'Um passeio rápido pelo que tem dentro do app. Leva menos de um minuto.'],
    ['main .saldo', 'Quanto dinheiro você tem', 'O valor grande soma tudo. Na faixa, a parte clara está em caixa, a verde está emprestada e a vermelha está atrasada.'],
    ['main [data-a=novoEmp]', 'Emprestou dinheiro?', 'Toque aqui. Você põe a pessoa, o valor e as parcelas, e o app calcula as datas.'],
    ['main .acoes>.btn', 'Alguém te pagou?', 'Toque aqui e diga quanto recebeu. O app desconta da dívida e faz o recibo.'],
    ['main .acoes [data-a=voz]', 'Fale e o app preenche', 'Diga “emprestei 500 reais para a Maria em 5 vezes”. Você confere antes de salvar.'],
    ['#nav [data-v=clientes]', 'Seus clientes', 'Quanto cada um deve, quem paga em dia e quem está atrasado.'],
    ['#nav [data-v=vencimentos]', 'Quem paga e quando', 'As próximas parcelas em ordem de data, com botão para lembrar a pessoa pelo WhatsApp.'],
    cel ? ['#nav [data-v=mais]', 'O resto está em Mais', 'Quem cobrar hoje, relatório em PDF, caixa, simulador, anotações e ajuda.'] : ['#nav [data-v=ajustes]', 'Configurações', 'Aqui ficam o seu Pix, o PIN e o backup. Dá para ver este tour de novo por aqui.'],
    ...(cel ? [['#engre', 'Configurações', 'Aqui ficam o seu Pix, o PIN e o backup. Dá para ver este tour de novo por aqui.']] : []),
    ...(vazio ? [['', 'Comece pelo seu caixa', 'Diga quanto dinheiro você tem hoje para emprestar. Depois é só lançar o primeiro empréstimo.', 1]] : [])
  ].filter(x => !x[0] || alvoDe(x[0]));
  passeio.showModal(); pintaTour();
}
function pintaTour() {
  const [, t, d, cx] = passos[passo], fim = passo === passos.length - 1;
  passeio.innerHTML = `<div class="furo"></div><div class="tc" role="document"><h2 id="tour-t" tabindex="-1">${t}</h2><p>${d}</p><div class="tp"><span class="sm soft" aria-label="Passo ${passo + 1} de ${passos.length}">${passo + 1} de ${passos.length}</span>${cx ? '<button class="btn sec" data-a="tourFim">Depois</button><button class="btn" data-a="tourCaixa">Colocar valor</button>' : `<button class="btn sec" data-a="${passo ? 'tourVolta' : 'tourFim'}">${passo ? 'Voltar' : 'Pular'}</button><button class="btn" data-a="tourVai">${fim ? 'Entendi' : passo ? 'Próximo' : 'Começar'}</button>`}</div>${passo && !fim ? '<button class="tx" data-a="tourFim">Pular o tour</button>' : ''}</div>`;
  const e = alvoDe(passos[passo][0]); if (e?.closest('.topo')) scrollTo(0, 0); else if (e && main.contains(e)) innerHeight < 720 ? scrollBy(0, e.getBoundingClientRect().top - 14) : e.scrollIntoView({ block: 'center' }); poeTour(); $('#tour-t').focus({ preventScroll: true });
}
function poeTour() {
  if (!passeio.open) return; const e = alvoDe(passos[passo][0]), f = passeio.querySelector('.furo'), c = passeio.querySelector('.tc'), W = innerWidth, H = innerHeight, w = c.offsetWidth, h = c.offsetHeight, lim = (v, a, b) => Math.max(a, Math.min(v, Math.max(a, b)));
  if (!e) { f.style.cssText = `left:${W / 2}px;top:${H / 2}px;width:0;height:0`; c.style.left = (W - w) / 2 + 'px'; c.style.top = (H - h) / 2 + 'px'; return; }
  const r = e.getBoundingClientRect(), g = 6, x = Math.max(3, r.left - g), y = Math.max(3, r.top - g), x2 = Math.min(W - 3, r.right + g), y2 = Math.min(H - 3, r.bottom + g); f.style.cssText = `left:${x}px;top:${y}px;width:${x2 - x}px;height:${y2 - y}px;border-radius:${(parseFloat(getComputedStyle(e).borderRadius) || 12) + 4}px`;
  const lado = e.closest('#nav') && W >= 860; c.style.left = (lado ? x2 + 14 : lim(r.left + r.width / 2 - w / 2, 14, W - w - 14)) + 'px'; c.style.top = (lado ? lim(r.top + r.height / 2 - h / 2, 14, H - h - 14) : y2 + 14 + h <= H - 10 ? y2 + 14 : y - 14 - h >= 10 ? y - 14 - h : H - h - 10) + 'px';
}
const fechaTour = () => { if (passeio.open) { passeio.close(); scrollTo(0, 0); } };
const talvezTour = (ms = 1100) => setTimeout(() => { if (!tourVisto && !local.le('onix-tour') && $('#pin').hidden && !document.hidden) abreTour(); }, ms);
addEventListener('resize', poeTour); addEventListener('popstate', fechaTour);
passeio.addEventListener('keydown', ev => { if (ev.key === 'ArrowRight' && !passos[passo][3]) acao.tourVai(); else if (ev.key === 'ArrowLeft' && passo) acao.tourVolta(); });
const contaHtml = () => { const c = conta(); if (!c) return ''; const u = c.usuario(); return u ? `<section class="pn" style="margin-bottom:8px"><div class="row"><div><h2>${esc(u.nome || 'Sua conta')}</h2><p class="soft sm" style="overflow-wrap:anywhere">${esc(u.email)}</p><p class="sm" id="sinc">${esc(c.estado())}</p></div><span class="chips" style="margin:0"><button class="btn sec" data-a="sair">Sair</button><button class="btn per" data-a="apagaConta">Apagar conta</button></span></div></section>` : `<section class="pn" style="margin-bottom:8px"><div class="row"><div><h2>Entrar na conta</h2><p class="soft sm">Os mesmos dados no celular e no computador, guardados mesmo se você perder o aparelho.</p></div><button class="btn" data-a="entrar">Entrar ou criar conta</button></div></section>`; };
const entraHtml = () => `${conta().google ? '<button type="button" class="btn" data-a="google">Continuar com o Google</button><p class="ou">ou com e-mail</p>' : ''}<input id="em" name="email" type="email" autocomplete="email" placeholder="E-mail" aria-label="E-mail" required><input id="se" name="senha" type="password" autocomplete="current-password" placeholder="Senha" aria-label="Senha" required minlength="8"><p class="err" role="alert"></p><button class="btn" data-m="entra">Entrar</button><button class="btn sec" data-m="cria">Criar conta</button><button type="button" class="lk" data-a="perdiSenha">Esqueci a senha</button><p class="nt">Ao entrar, você concorda com os <a href="termos.html">termos de uso</a> e a <a href="privacidade.html">política de privacidade</a>.</p>`;
async function depoisDeEntrar() { // já logado: decide o que fazer com o que está neste aparelho
  const n = await conta().locais(); if (!n) return location.reload();
  fechaTour(); if (dlg.open) { clearTimeout(indo); indo = 0; dlg.close(); } $('#app').hidden = true; $('#pin').hidden = false; $('#pin').className = 'pronta';
  $('#pinbox').innerHTML = `<div class="bv"><p class="pt">Este aparelho já tem ${n === 1 ? '1 cadastro' : n + ' cadastros'}. Quer levar para a sua conta?</p><p class="err" role="alert"></p><button class="btn" data-a="levar">Levar para a conta</button><button class="btn sec" data-a="naoLevar">Entrar sem levar</button><p class="nt" style="margin-top:14px">Sem levar, eles continuam só neste aparelho e aparecem quando você sair da conta.</p></div>`;
}
const lembrete = () => {
  if (!window.onixBase || demo || !emps().length) return ''; if (!local.le('onix-desde')) local.poe('onix-desde', hoje());
  const ult = local.le('onix-backup'), d = N.dias(ult || local.le('onix-desde'), hoje()), lim = conta()?.usuario() ? 30 : 7; if (d < lim || (local.le('onix-soneca') || '') > hoje()) return '';
  return `<div class="pn lemb"><p><b>${ult ? `Seu último backup foi há ${d} dias.` : 'Você ainda não fez backup.'}</b> <span class="soft">Uma cópia protege seus dados se algo acontecer com o aparelho.</span></p><span class="chips" style="margin:0"><button class="btn" data-a="backup">Baixar agora</button><button class="btn sec" data-a="soneca">Depois</button></span></div>`;
};
const graficos = () => {
  const p = N.previsao(emps()), ms = N.meses(emps()), mx = Math.max(1, ...ms.flatMap(m => [m.emprestado, m.recebido])), mp = Math.max(1, p.d90);
  return emps().length ? `<div class="duas"><section><h2>Quanto deve entrar</h2><div class="pn">${[['Em 30 dias', p.d30], ['Em 60 dias', p.d60], ['Em 90 dias', p.d90]].map(([t, v]) => `<div class="bar"><span>${t}</span><b>${real(v)}</b><i><i style="width:${v / mp * 100}%"></i></i></div>`).join('')}<p class="soft sm">Se todos pagarem no dia.${p.atrasado ? ' Fora isso, há ' + real(p.atrasado) + ' em atraso.' : ''}</p></div></section>
  <section><h2>Emprestado e recebido por mês</h2><div class="pn"><p class="sm cores"><span><i style="background:var(--ink)"></i>Emprestado</span><span><i style="background:var(--ok)"></i>Recebido</span></p>${ms.map(m => `<div class="mes"><b>${MES[m.mes.slice(5) - 1]}</b><div>${[['--ink', m.emprestado], ['--ok', m.recebido]].map(([c, v]) => `<p><i style="width:${v / mx * 62}%;background:var(${c})"></i><small>${real(v)}</small></p>`).join('')}</div></div>`).join('')}</div></section></div>` : '';
};
const anexosHtml = (l, e, p) => `<div class="anx">${(l || []).map(a => `<button data-a="verAnx" data-e="${esc(e)}" data-p="${esc(p)}" data-v="${esc(a.id)}">${a.tipo === 'pdf' ? 'PDF<br>' + esc(a.nome) : `<img alt="${esc(a.nome)}" src="${esc(urlAnx(a))}">`}</button>`).join('')}</div><div class="chips">${demo || assets ? `<label class="arq">Anexar print ou comprovante<input type="file" accept="image/*,application/pdf" multiple data-anx data-e="${esc(e)}" data-p="${esc(p)}"></label>` : '<p class="soft">Anexos não estão disponíveis nesta tela.</p>'}</div>`;
const urlAnx = a => a.url?.startsWith('blob:') ? a.url : window.onixBase ? onixBase.url(a.id) : '/_blob/' + encodeURIComponent(a.id);

function desenha() {
  if ($('#app').hidden) return;
  const f = document.activeElement, fid = main.contains(f) && f.id, pos = fid && f.selectionStart;
  if (fid && fid !== 'busca' && /INPUT|SELECT/.test(f.tagName)) return pintaAviso(); // não mexe no que está sendo digitado
  pintando = true; try { main.innerHTML = telas[tela](); } finally { pintando = false; } pintaLista(); pintaAviso(); if (tela === 'simulador') recalcula($('#fsim'));
  $('#falar').hidden = tela === 'inicio'; $('#engre').hidden = tela !== 'inicio';
  const marca = { cliente: 'clientes', emprestimo: 'emprestimos', cobrar: 'vencimentos', pedido: 'relatorio', lixeira: 'ajustes' }[tela] || tela;
  document.querySelectorAll('#nav button').forEach(b => { const on = b.dataset.v === marca || (b.dataset.v === 'mais' && ['emprestimos', 'relatorio', 'caixa', 'simulador', 'notas', 'historico', 'ajustes', 'ajuda'].includes(marca)); on ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current'); }); marcaNav();
  if (fid) { const n = document.getElementById(fid); n?.focus(); try { n?.setSelectionRange(pos, pos); } catch {} }
  if (passeio.open) poeTour();
}
function pintaOlho() { const b = $('#olho'); b.setAttribute('aria-pressed', oculto); b.setAttribute('aria-label', oculto ? 'Mostrar valores' : 'Esconder valores'); b.querySelector('path').setAttribute('d', 'M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12zM12 15a3 3 0 100-6 3 3 0 000 6' + (oculto ? 'M4 4l16 16' : '')); }
function pintaAviso() {
  const a = $('#aviso'); a.hidden = !demo && !motivo;
  a.innerHTML = demo ? `<span>${esc(motivo || 'Clientes e valores inventados, para você testar.')}</span>${col ? '<button data-a="usarReal">Usar meus dados</button>' : ''}` : `<span>${esc(motivo)}</span>`;
}
const nivel = t => t === 'emprestimo' ? 2 : ['cliente', 'cobrar', 'pedido', 'lixeira'].includes(t) ? 1 : 0;
function ir(t, v = null, daVolta = false) {
  const dir = nivel(t) > nivel(tela) ? 'vai' : nivel(t) < nivel(tela) ? 'volta' : 'aba'; if (t !== tela) { busca = ''; filtro = 'todos'; }
  tela = t; alvo = v; document.activeElement?.blur?.(); desenha(); scrollTo(0, 0); anima(dir);
  if (window.onixBase && !daVolta) history.pushState({ tela, alvo }, '');
}
const calmo = () => matchMedia('(prefers-reduced-motion:reduce)').matches;
function anima(dir) { main.classList.remove('vai', 'volta', 'aba'); void main.offsetWidth; main.classList.add(dir); if (tela === 'inicio') sobe(); }
function sobe() { // o total sobe até o valor
  const el = main.querySelector('.saldo .vg'), v = Number(el?.dataset.v); if (!el || oculto || calmo() || !(v > 0)) return; const t0 = performance.now(), fim = el.textContent;
  const passo = t => { if (!el.isConnected) return; const k = Math.min(1, (t - t0) / 700); el.textContent = k < 1 ? N.real(Math.round(v * (1 - (1 - k) ** 3))) : fim; if (k < 1) requestAnimationFrame(passo); }; requestAnimationFrame(passo);
}
function marcaNav() { const b = [...document.querySelectorAll('#nav [aria-current]')].find(x => x.offsetParent), i = $('#ind'); if (!b) return; i.style.transform = `translate(${b.offsetLeft}px,${b.offsetTop}px)`; i.style.width = b.offsetWidth + 'px'; i.style.height = b.offsetHeight + 'px'; }
addEventListener('resize', marcaNav);
addEventListener('popstate', ev => { if (!window.onixBase || $('#app').hidden) return; if (dlg.open) { fecha(); return history.pushState({ tela, alvo }, ''); } ir(ev.state?.tela && telas[ev.state.tela] ? ev.state.tela : 'inicio', ev.state?.alvo ?? null, true); });
let tt; const toast = (m, fn) => { const t = $('#toast'); t.textContent = m; if (fn) { const b = document.createElement('button'); b.textContent = 'Desfazer'; b.onclick = fn; t.append(b); } t.hidden = false; clearTimeout(tt); tt = setTimeout(() => t.hidden = true, fn ? 8000 : 4200); };
// Desfazer: guarda como estava por 8 segundos. Depois disso, o que foi apagado ainda fica na lixeira.
let desf = null, desfazendo = false;
function conclui() { const d = desf; if (!d) return; desf = null; clearTimeout(d.t); d.depois?.(); }
function comDesfazer(msg, antes, depois) {
  conclui(); const d = desf = { antes, depois, ids: new Set(antes.map(a => a[0])), demo }; d.t = setTimeout(conclui, 8000);
  toast(msg, async () => { if (desf !== d || d.demo !== demo) return toast('Não dá mais para desfazer.'); desf = null; clearTimeout(d.t); desfazendo = true; try { for (const [id, v] of antes) v ? await grava(id, v) : await apaga(id); reg('Desfez: ' + msg.replace(/[.!]$/, '')); toast('Desfeito.'); } catch (e) { toast(erroTxt(e)); } desfazendo = false; });
}
addEventListener('pagehide', conclui);

// ---------- calculadora ----------
const K0 = () => ({ a: null, op: '', n: '0', novo: true, conta: '' }); let calc = K0(), calcAberta = false;
const num = x => Number.isFinite(x) ? String(+x.toPrecision(12)) : 'Erro', visor = t => t === 'Erro' ? t : /e/.test(t) ? t.replace('.', ',') : t.replace(/^(-?)(\d+)/, (m, g, d) => g + d.replace(/\B(?=(\d{3})+$)/g, '.')).replace(/\.(?=\d*$)/, m => t.includes('.') ? ',' : m);
const faz = (a, op, b) => op === '+' ? a + b : op === '-' ? a - b : op === '×' ? a * b : b === 0 ? NaN : a / b;
function tecla(k) {
  if (calc.n === 'Erro' && k !== 'C') calc = K0(); const c = calc;
  if (/^\d$/.test(k)) { if (c.novo) { c.n = k; c.novo = false; if (!c.op) c.conta = ''; } else if (c.n.replace(/\D/g, '').length < 12) c.n = c.n === '0' ? k : c.n + k; }
  else if (k === ',') { if (c.novo) { c.n = '0.'; c.novo = false; if (!c.op) c.conta = ''; } else if (!c.n.includes('.')) c.n += '.'; }
  else if (k === 'C') calc = K0();
  else if (k === '⌫') { if (!c.novo) { c.n = c.n.slice(0, -1); if (!c.n || c.n === '-') c.n = '0'; } }
  else if (k === '%') { const v = Number(c.n); c.n = num(c.op === '+' || c.op === '-' ? c.a * v / 100 : v / 100); c.novo = false; }
  else if (k === '=') { if (c.op) { const b = Number(c.n); c.conta = `${visor(num(c.a))} ${c.op} ${visor(num(b))} =`; c.n = num(faz(c.a, c.op, b)); c.a = null; c.op = ''; c.novo = true; } }
  else { if (c.op && !c.novo) c.n = num(faz(c.a, c.op, Number(c.n))); if (c.n === 'Erro') { c.op = ''; c.novo = true; return; } c.a = Number(c.n); c.op = k; c.novo = true; c.conta = visor(num(c.a)) + ' ' + k; }
}
const nomeTecla = { C: 'Limpar', '⌫': 'Apagar último', '÷': 'Dividir', '×': 'Vezes', '-': 'Menos', '+': 'Mais', '%': 'Por cento', '=': 'Igual', ',': 'Vírgula' };
const calcHtml = () => `<button type="button" class="btn sec" data-a="abreCalc" aria-expanded="${calcAberta}" style="margin-bottom:14px">Calculadora</button><div class="calc" ${calcAberta ? '' : 'hidden'}><div class="vis" aria-live="polite"><small>${esc(calc.conta)}&nbsp;</small><b>${esc(visor(calc.n))}</b></div><div class="tec">${['C', '⌫', '%', '÷', '7', '8', '9', '×', '4', '5', '6', '-', '1', '2', '3', '+', '0', ',', '='].map(k => `<button type="button" data-a="tec" data-v="${k}" aria-label="${nomeTecla[k] || k}" class="${/[÷×+-]/.test(k) ? 'op' : k === '=' ? 'ig' : ''}">${k === '-' ? '−' : k}</button>`).join('')}</div></div>`;

// ---------- janelas ----------
let janela = null; // para reabrir se a página atualizar
let indo = 0;
function abre(html, info = null) { clearTimeout(indo); indo = 0; dlg.classList.remove('sai'); dlg.innerHTML = html; janela = info; if (!dlg.open) dlg.showModal(); const c = dlg.querySelector('[data-calc]'); if (c) recalcula(c); dlg.scrollTop = 0; }
const fecha = ja => { if (!dlg.open || indo) return; if (ja === true || calmo()) return dlg.close(); dlg.classList.add('sai'); indo = setTimeout(() => { indo = 0; dlg.classList.remove('sai'); dlg.close(); }, 170); };
dlg.addEventListener('cancel', ev => { ev.preventDefault(); fecha(); });
dlg.addEventListener('close', () => { calaVoz(); talvezTour(350); janela = null; dlg.innerHTML = ''; });
const pes = (t) => `<p class="err" role="alert"></p><div class="row"><button type="button" class="btn sec" data-a="fecha">Cancelar</button><button class="btn">${t}</button></div>`;
const opts = (l, v) => l.map(([k, t]) => `<option value="${esc(k)}"${k === v ? ' selected' : ''}>${esc(t)}</option>`).join('');
const camposCalc = d => `<div class="g2"><label class="f">Valor emprestado<input id="k-valor" name="valor" inputmode="decimal" placeholder="0,00" required value="${esc(d.valor)}"></label><label class="f">Quanto vou receber<input id="k-rec" name="receber" inputmode="decimal" placeholder="O mesmo valor" value="${esc(d.receber)}"></label></div>
${calcHtml()}<label class="f">Data do empréstimo<input id="k-data" type="date" name="data" required value="${esc(d.data)}"></label><div class="g2"><label class="f">Parcelas<input id="k-n" name="n" type="number" min="1" max="120" inputmode="numeric" required value="${esc(d.n)}"></label><label class="f">Intervalo<select id="k-freq" name="freq">${opts([['mensal', 'Todo mês'], ['quinzenal', 'A cada 15 dias'], ['semanal', 'Toda semana']], d.freq)}</select></label></div>
<label class="f">Primeiro vencimento<input id="k-primeiro" type="date" name="primeiro" required value="${esc(d.primeiro)}"></label>`;
function leCalc(f) {
  const v = Object.fromEntries(new FormData(f)), o = { valor: N.lerDinheiro(v.valor), taxa: 0, modo: 'total', extra: v.receber.trim() ? N.lerDinheiro(v.receber) - N.lerDinheiro(v.valor) : 0, n: Number(v.n), freq: v.freq, data: v.data, primeiro: v.primeiro };
  const erro = !(o.valor > 0) ? 'Digite o valor emprestado.' : Number.isNaN(o.extra) ? 'Digite quanto vai receber só com números.' : o.extra < 0 ? 'O valor a receber não pode ser menor que o emprestado.' : !(Number.isInteger(o.n) && o.n >= 1 && o.n <= 120) ? 'Use de 1 a 120 parcelas.' : !N.dataOk(o.data) || !N.dataOk(o.primeiro) ? 'Confira as datas.' : o.primeiro < o.data ? 'O primeiro vencimento não pode ser antes do empréstimo.' : '';
  const c = erro ? null : N.calcular(o); if (c) o.taxa = Math.round(c.juros / o.valor * 1e6) / 1e4; delete o.extra; return { o, erro, c };
}
function recalcula(f) {
  const { o, erro, c } = leCalc(f), r = f.querySelector('#res') || $('#res'); if (!r) return;
  r.innerHTML = erro ? `<div class="res soft">${erro}</div>` : `${''}` + (c.passou ? `<div class="res no"><p><b>Neste prazo, você pode receber até ${real(o.valor + c.maxJuros)}.</b></p><p>Acima disso, a diferença passa do limite legal de juros e o empréstimo não é salvo.</p><button type="button" class="lk" data-a="teto" data-v="${o.valor + c.maxJuros}">Usar esse valor</button></div>` : `<div class="res"><p class="v">${o.n} × ${real(c.parcelas[0].valor)}</p><p>Você empresta ${real(o.valor)} e recebe ${real(c.total)}${c.juros ? `. A diferença de ${real(c.juros)} são os juros.` : '.'}</p>${o.valor + c.maxJuros > c.total ? `<p class="soft sm">Neste prazo dá para receber até ${real(o.valor + c.maxJuros)}.</p>` : ''}</div>`);
  const pc = $('#parc'); if (pc) { pc.innerHTML = c && !c.passou ? c.parcelas.map((p, i) => `<div class="li" style="min-height:44px"><span>${i + 1}ª, ${dataBR(p.venc)}</span><b>${real(p.valor)}</b></div>`).join('') : ''; $('#btSim').disabled = !c || c.passou; }
}
const br = c => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 });
async function mostraPix() {
  const cx = $('#px'); if (!cx) return; const v = N.lerDinheiro($('#px-v').value), max = Number(cx.dataset.max);
  if (!(v > 0) || v > max) { cx.innerHTML = `<div class="res soft">${v > max ? 'Falta só ' + N.real(max) + ' neste empréstimo.' : 'Digite o valor.'}</div>`; return; }
  const cod = N.pix({ ...config.pix, valor: v });
  try { if (!window.qrcode) await script(window.onixBase ? 'libs/qrcode.js' : 'https://cdn.jsdelivr.net/npm/qrcode-generator@1.4.4/qrcode.js'); } catch { cx.innerHTML = '<div class="res soft">Não deu para montar o QR Code. Tente de novo.</div>'; return; }
  if (!cx.isConnected || N.lerDinheiro($('#px-v')?.value) !== v) return;
  const q = qrcode(0, 'M'); q.addData(cod); q.make(); const t = q.getModuleCount(); let d = ''; for (let y = 0; y < t; y++) for (let x = 0; x < t; x++) if (q.isDark(y, x)) d += `M${x + 4} ${y + 4}h1v1h-1z`;
  const z = zap(cx.dataset.c);
  cx.innerHTML = `<svg class="qr" viewBox="0 0 ${t + 8} ${t + 8}" role="img" aria-label="QR Code do Pix"><path fill="#fff" d="M0 0h${t + 8}v${t + 8}H0z"/><path d="${d}" shape-rendering="crispEdges"/></svg><p style="text-align:center"><b>${N.real(v)}</b> <span class="soft">para ${esc(config.pix.nome)}</span></p><textarea id="px-c" readonly rows="3" aria-label="Pix copia e cola">${esc(cod)}</textarea><div class="chips"><button class="btn" data-a="copiaPix">Copiar código</button>${z ? `<a class="btn wa" target="_blank" rel="noopener" href="https://wa.me/${z}?text=${encodeURIComponent(`Pix de ${N.real(v)}. É só copiar o código abaixo e colar no app do seu banco:\n\n${cod}`)}">${balao}Mandar no WhatsApp</a>` : ''}</div>`;
}
function leReneg() { const f = dlg.querySelector('[data-f=renegociar]'), e = pega(f.dataset.id), o = { n: Number($('#r-n').value), freq: $('#r-freq').value, primeiro: $('#r-pri').value }; const erro = !(Number.isInteger(o.n) && o.n >= 1 && o.n <= 120) ? 'Use de 1 a 120 parcelas.' : !N.dataOk(o.primeiro) || o.primeiro < hoje() ? 'O primeiro vencimento precisa ser de hoje em diante.' : N.situacao(e).resta < o.n ? 'São parcelas demais para esse valor.' : ''; const r = erro ? null : N.renegociar(e, o); return { e, o, r, erro: erro || (r.passou ? 'Com um prazo tão curto, os juros deste empréstimo passam do limite legal. Use datas mais longas.' : '') }; }
function reneg() { const { r, erro } = leReneg(); $('#rres').innerHTML = erro ? `<div class="res no">${erro}</div>` : `<div class="res"><p class="v">${r.novas.length} × ${N.real(r.novas[0].valor)}</p><p>De ${dataBR(r.novas[0].venc)} até ${dataBR(r.novas.at(-1).venc)}.</p></div>`; }
// ---------- falar ----------
const Fala = !window.onixBase?.nativo && (window.SpeechRecognition || window.webkitSpeechRecognition); let ouvindo = null;
const dicaTec = 'Toque no texto abaixo e use o microfone do teclado do celular, ou digite.';
const FRASES = ['Emprestei 500 reais para a Maria em 5 vezes', 'A Maria pagou 100 reais no Pix', 'Cadastrar João, telefone 11 98888-7777', 'Anotar: ligar para o João na sexta', 'Quem está atrasado?', 'Relatório da Maria em dezembro'];
const calaVoz = () => { const o = ouvindo; ouvindo = null; if (o) { clearTimeout(o.t); try { o.r.abort(); } catch {} } $('.mic')?.classList.remove('on'); $('.mic')?.setAttribute('aria-label', 'Começar a ouvir'); };
function ouve() {
  if (ouvindo) { const o = ouvindo; clearTimeout(o.t); try { o.r.stop(); } catch {} return; }
  const tx = $('#vz-t'), st = $('#vz-e'); if (!tx) return; const semMic = m => { calaVoz(); if (st.isConnected) { st.textContent = m; tx.focus(); } }; if (!Fala) return semMic(dicaTec);
  const rec = new Fala(), o = ouvindo = { r: rec, t: 0, erro: '' }, movel = /Android|iPhone|iPad/i.test(navigator.userAgent); rec.lang = 'pt-BR'; rec.interimResults = true; rec.continuous = !movel;
  const espera = ms => { clearTimeout(o.t); o.t = setTimeout(() => { try { rec.stop(); } catch {} }, ms); };
  rec.onstart = () => { if (ouvindo !== o) return; st.textContent = 'Ouvindo… pode falar.'; $('.mic').classList.add('on'); $('.mic').setAttribute('aria-label', 'Parar de ouvir'); espera(9000); };
  rec.onresult = ev => { if (ouvindo !== o || !tx.isConnected) return; tx.value = [...ev.results].map(x => x[0].transcript.trim()).join(' ').trim().slice(0, 500); espera(2200); };
  rec.onerror = ev => { o.erro = ev.error; };
  rec.onend = () => { if (ouvindo !== o) return; calaVoz(); if (!tx.isConnected) return; const t = tx.value.trim(); if (t && (!o.erro || o.erro === 'no-speech' || o.erro === 'aborted')) { st.textContent = 'Entendendo…'; return void setTimeout(() => { if (tx.isConnected && tx.value.trim() === t) usaVoz(t); }, 350); }
    semMic({ 'not-allowed': 'O microfone está bloqueado. Libere nas permissões do navegador, ou digite abaixo.', 'service-not-allowed': dicaTec, network: 'A fala precisa de internet. Você pode digitar abaixo.', 'audio-capture': 'Não achei um microfone neste aparelho. Digite abaixo.' }[o.erro] || 'Não ouvi nada. Toque no microfone e fale de novo.'); };
  tx.value = ''; $('#fvoz .err').textContent = ''; $('#vz-r').innerHTML = ''; st.textContent = 'Preparando o microfone…'; try { rec.start(); } catch { semMic(dicaTec); }
}
const poeCampo = (id, v) => { const e = document.getElementById(id); if (e && v !== undefined && v !== null && v !== '') e.value = v; };
function ouvi(x, ...mais) { const h = dlg.querySelector('h2'), l = [...x.avisos, ...mais].filter(Boolean); h.insertAdjacentHTML('afterend', `<div class="ouvi"><b>Confira antes de salvar</b><p>“${esc(x.dito)}”</p>${l.length ? `<ul>${l.map(a => `<li>${esc(a)}</li>`).join('')}</ul>` : ''}</div>`); }
function usaVoz(t) {
  const er = $('#fvoz .err'), st = $('#vz-e'), rs = $('#vz-r'), nao = m => { st.textContent = Fala ? 'Toque no microfone para falar.' : dicaTec; er.textContent = m; er.scrollIntoView({ block: 'nearest' }); }; er.textContent = ''; rs.innerHTML = '';
  if (!t) return nao('Fale ou digite o que aconteceu.'); const x = Voz.entende(t, { clientes: clientes() });
  if (x.tipo === 'pergunta') { const a = respondeAqui(x); if (!a) return nao('Isso eu ainda não sei responder. Pergunte, por exemplo, “quanto a Maria deve?” ou “o que vence esta semana?”.'); st.textContent = Fala ? 'Toque no microfone para perguntar de novo.' : dicaTec; rs.innerHTML = `<div class="res"><p style="white-space:pre-wrap">${esc(tapa(a))}</p></div>`; rs.scrollIntoView({ block: 'nearest' }); return; }
  if (x.tipo === 'emprestimo') {
    jan.emprestimo(null, x.cliente, { valor: x.valor ? br(x.valor) : '', receber: x.receber ? br(x.receber) : '', n: x.n, freq: x.freq, data: x.data, primeiro: x.primeiro });
    if (!x.cliente && !x.varios && x.nome) { $('#k-cli').value = 'novo'; $('#k-novo').hidden = false; poeCampo('k-nome', x.nome.slice(0, 80)); x.avisos.push(`${x.nome} ainda não está nos seus clientes. Vou cadastrar junto.`); }
    return ouvi(x, x.semData && `Sem data na frase, coloquei o primeiro vencimento em ${dataBR(x.primeiro)}.`);
  }
  if (x.tipo === 'pagamento') {
    if (!x.nome && !x.varios) return nao('Não entendi quem pagou. Diga o nome, por exemplo: “A Maria pagou 100 reais”.');
    const ids = x.varios || [x.cliente], l = emps().filter(e => ids.includes(e.cliente)).map(e => ({ e, s: N.situacao(e) })).filter(y => y.s.resta > 0).sort((a, b) => a.s.proxima.dias - b.s.proxima.dias);
    if (!x.cliente && !x.varios) return nao(`Não achei “${x.nome}” nos seus clientes. Confira o nome no texto.`); if (!l.length) return nao(`${x.nome} não tem empréstimo em aberto.`);
    const dois = l.length > 1 && !x.varios && `${x.nome} tem ${l.length} empréstimos em aberto. Confira qual é.`;
    if (x.quitou && !x.valor && l.length > 1) { st.textContent = 'Qual empréstimo foi quitado?'; rs.innerHTML = l.slice(0, 8).map(({ e, s }) => `<button type="button" class="li seta" data-a="quitar" data-v="${esc(e.id)}"><span><b>${esc(nomeDe(e))}, ${real(e.valor)}</b><small>de ${dataBR(e.data)}, falta ${real(s.resta)}</small></span></button>`).join(''); return; }
    if (x.quitou && !x.valor) { jan.quitar(l[0].e.id); poeCampo('q-forma', x.forma); return ouvi(x); }
    jan.pagamento(l[0].e.id); if (x.valor) poeCampo('p-valor', br(x.valor)); poeCampo('p-data', x.data); poeCampo('p-forma', x.forma); return ouvi(x, dois, x.valor > l[0].s.resta && `Falta só ${N.real(l[0].s.resta)} neste empréstimo.`);
  }
  if (x.tipo === 'cliente') { jan.cliente(x.existe); if (!x.existe) poeCampo('c-nome', x.nome.slice(0, 80)); poeCampo('c-contato', x.contato); if (x.limite) poeCampo('c-lim', br(x.limite)); return ouvi(x, x.existe && 'Esse cliente já existe. Você está editando o cadastro dele.'); }
  if (x.tipo === 'nota') { jan.nota(); poeCampo('n-tit', x.titulo); poeCampo('n-num', x.numero); poeCampo('n-txt', x.texto); poeCampo('n-cli', x.cliente); return ouvi(x); }
  if (x.tipo === 'caixa') { jan.caixa(); poeCampo('x-tipo', x.mov); if (x.valor) poeCampo('x-valor', br(x.valor)); poeCampo('x-data', x.data); poeCampo('x-desc', x.desc.slice(0, 120)); return ouvi(x); }
  if (x.tipo === 'cobrar') { if (x.cliente && aCobrar().some(y => y.c.id === x.cliente)) return jan.cobra(x.cliente); fecha(true); return ir('cobrar'); }
  if (x.tipo === 'relatorio') { ped = { sobre: x.sobre, cliente: x.cliente || '', mes: x.mes || '' }; fecha(true); ir('pedido'); if (x.avisos.length) toast(x.avisos[0]); return; }
  nao('Não entendi essa frase. Tente falar como nos exemplos.');
}
const jan = {
  cobra(id) {
    const g = aCobrar().find(x => x.c.id === id); if (!g) return toast('Não há nada vencido para cobrar.'); const z = zap(g.c.contato), pode = config.pix && !demo;
    abre(`<div class="cx"><h2 tabindex="-1" autofocus style="outline:0">Mensagem para ${esc(chama(g.c.nome))}</h2><p class="soft" style="margin-bottom:12px">${real(g.v)}. Mude o texto como quiser.</p><label class="f">Mensagem<textarea id="cb-t" data-c="${esc(id)}" rows="6">${esc(msgCobra(g, false))}</textarea></label>${pode ? '<label class="ck"><input type="checkbox" id="cb-pix">Colocar o Pix com esse valor</label>' : ''}<div class="row">${z ? '<button class="btn sec" data-a="copiaMsg">Copiar</button>' : `<button class="btn sec" data-a="editCli" data-v="${esc(id)}">Colocar WhatsApp</button><button class="btn" data-a="copiaMsg">Copiar mensagem</button>`}${z ? demo ? `<button class="btn wa" data-a="zapDemo">${balao}Abrir no WhatsApp</button>` : `<a class="btn wa" id="cb-ir" data-a="cobrei" data-v="${esc(id)}" target="_blank" rel="noopener" href="https://wa.me/${z}">${balao}Abrir no WhatsApp</a>` : ''}</div></div>`, ['cobra', id]); textoCobra();
  },
  voz() { abre(`<form id="fvoz" class="vz"><h2>Fale o que aconteceu</h2><button type="button" class="mic" data-a="ouvir" aria-label="Começar a ouvir"><i></i><i></i>${sv('voz')}</button><p id="vz-e" class="soft" role="status">${Fala ? 'Toque no microfone e fale.' : dicaTec}</p><label class="f">${Fala ? 'O que eu ouvi' : 'O que aconteceu'}<textarea id="vz-t" maxlength="500" rows="2" placeholder="Emprestei 500 reais para a Maria em 5 vezes"></textarea></label><div id="vz-r" aria-live="polite"></div><p class="err" role="alert"></p><div class="row"><button type="button" class="btn sec" data-a="fecha">Cancelar</button><button class="btn">Continuar</button></div><p class="sm soft" style="margin:18px 0 0">Frases que funcionam</p><div class="frs">${FRASES.map(f => `<button type="button" data-a="frase" data-v="${esc(f)}">“${esc(f)}”</button>`).join('')}</div><p class="sm soft">Nada é salvo sem você conferir.${Fala ? ' O navegador transforma a voz em texto e pode usar a internet para isso.' : ''}</p></form>`, ['voz']); },
  nota(id, cli) { const n = pega(id) || { cliente: cli }; abre(`<form data-f="nota" data-id="${esc(id || '')}"><h2>${id ? 'Editar anotação' : 'Nova anotação'}</h2><label class="f">Título<input id="n-tit" name="titulo" required maxlength="80" value="${esc(n.titulo)}"></label>${clientes().length ? `<label class="f">Cliente<select id="n-cli" name="cliente">${opts([['', 'Nenhum'], ...clientes().map(c => [c.id, c.nome])], n.cliente || '')}</select></label>` : ''}<label class="f">Número<input id="n-num" name="numero" inputmode="decimal" maxlength="20" placeholder="O que você quiser" value="${esc(n.numero)}"></label><label class="f">Texto<textarea id="n-txt" name="texto" maxlength="2000">${esc(n.texto)}</textarea></label>${id ? `<button type="button" class="btn per" data-a="delNota" data-v="${esc(id)}">Apagar anotação</button>` : ''}${pes('Salvar')}</form>`, ['nota', id, cli]); },
  cliente(id) { const c = pega(id) || {}; abre(`<form data-f="cliente" data-id="${esc(id || '')}"><h2>${id ? 'Editar cliente' : 'Novo cliente'}</h2><label class="f">Nome<input id="c-nome" name="nome" required maxlength="80" value="${esc(c.nome)}"></label><label class="f">WhatsApp, com DDD<input id="c-contato" name="contato" inputmode="tel" maxlength="80" placeholder="(11) 90000-0000" value="${esc(c.contato)}"></label><label class="f">Limite para emprestar<input id="c-lim" name="limite" inputmode="decimal" maxlength="20" placeholder="Sem limite" value="${c.limite ? br(c.limite) : ''}"></label><label class="f">Observações<textarea id="c-obs" name="obs" maxlength="2000" placeholder="Ex.: demora para pagar">${esc(c.obs)}</textarea></label>${pes('Salvar')}</form>`, ['cliente', id]); },
  emprestimo(id, cli, pre) {
    const e = id && pega(id), d = e ? { ...e, valor: (e.valor / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }), receber: e.juros ? ((e.valor + e.juros) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : '' } : pre || { valor: '', n: 1, freq: 'mensal', data: hoje(), primeiro: N.somaMeses(hoje(), 1) };
    abre(`<form data-f="emprestimo" data-calc data-id="${esc(id || '')}"><h2>${e ? 'Editar empréstimo' : 'Novo empréstimo'}</h2><label class="f">Cliente<select id="k-cli" name="cliente" required>${clientes().length ? '<option value="">Escolha</option>' : ''}${opts([...clientes().map(c => [c.id, c.nome]), ...(e ? [] : [['novo', '+ Cadastrar cliente novo']])], e?.cliente || cli)}</select></label><div id="k-novo" class="g2" ${clientes().length ? 'hidden' : ''}><label class="f">Nome do cliente<input id="k-nome" name="nome" maxlength="80"></label><label class="f">WhatsApp, com DDD<input id="k-contato" name="contato" inputmode="tel" maxlength="80" placeholder="(11) 90000-0000"></label></div>${camposCalc(d)}<div id="res"></div><label class="f">Observações<textarea id="k-obs" name="obs" maxlength="2000">${esc(e?.obs)}</textarea></label>${pes('Salvar empréstimo')}</form>`, ['emprestimo', id, cli]);
  },
  pagamento(eid) {
    const l = emps().map(e => ({ e, s: N.situacao(e) })).filter(x => x.s.resta > 0).sort((a, b) => (a.s.proxima.dias) - (b.s.proxima.dias)); if (!l.length) return toast('Nenhum empréstimo em aberto.');
    const at = l.find(x => x.e.id === eid) || l[0];
    abre(`<form data-f="pagamento"><h2>Registrar pagamento</h2><label class="f">Quem pagou<select id="p-emp" name="emp">${opts(l.map(x => [x.e.id, nomeDe(x.e) + ', falta ' + real(x.s.resta)]), at.e.id)}</select></label><label class="f">Valor recebido<input id="p-valor" name="valor" inputmode="decimal" required></label><div class="chips" id="p-ch" style="margin-top:-4px"></div><div class="g2"><label class="f">Data<input id="p-data" type="date" name="data" required max="${hoje()}" value="${hoje()}"></label><label class="f">Forma<select id="p-forma" name="forma">${opts(['Pix', 'Dinheiro', 'Transferência', 'Outro'].map(x => [x, x]))}</select></label></div><p class="soft sm" style="margin-bottom:14px">Pode ser só uma parte. O valor abate primeiro a parcela mais antiga.</p>${pes('Confirmar pagamento')}</form>`, ['pagamento', eid]); chipsPg();
  },
  renegociar(id) {
    const e = pega(id), s = N.situacao(e), q = s.parcelas.filter(p => p.falta).length;
    abre(`<form data-f="renegociar" data-id="${esc(id)}"><h2>Renegociar</h2><p class="soft" style="margin-bottom:14px">Faltam ${real(s.resta)}. O valor não muda, só as datas e as parcelas. O que já foi pago continua valendo.</p><div class="g2"><label class="f">Novas parcelas<input id="r-n" name="n" type="number" min="1" max="120" inputmode="numeric" required value="${q}"></label><label class="f">Intervalo<select id="r-freq" name="freq">${opts([['mensal', 'Todo mês'], ['quinzenal', 'A cada 15 dias'], ['semanal', 'Toda semana']], e.freq)}</select></label></div><label class="f">Primeiro vencimento<input id="r-pri" name="primeiro" type="date" required min="${hoje()}" value="${N.somaMeses(hoje(), 1)}"></label><div id="rres"></div>${pes('Salvar acordo')}</form>`, ['renegociar', id]); reneg();
  },
  pix(id) {
    if (demo) return toast('Nos exemplos o Pix fica desligado.'); if (!config.pix) { toast('Cadastre sua chave Pix primeiro.'); ir('ajustes'); setTimeout(() => $('#fpix')?.scrollIntoView({ block: 'center' }), 60); return; }
    const e = pega(id), s = N.situacao(e), c = pega(e.cliente), p = s.proxima; if (!p) return;
    abre(`<div class="cx"><h2 tabindex="-1" autofocus style="outline:0">Receber por Pix</h2><label class="f">Valor<input id="px-v" inputmode="decimal" value="${br(p.falta)}"></label><div class="chips" style="margin-top:-4px">${[['Parcela ' + (p.i + 1), p.falta], ...(s.atraso > p.falta ? [['Tudo em atraso', s.atraso]] : []), ['Tudo que falta', s.resta]].map(([t, v]) => `<button type="button" class="chip" data-a="pxv" data-v="${br(v)}">${t}</button>`).join('')}</div><div id="px" data-max="${s.resta}" data-c="${esc(c?.contato || '')}"></div><p class="soft sm" style="margin:12px 0">O app não sabe quando o Pix cai. Confira no seu banco e depois registre o pagamento.</p><div class="row"><button class="btn sec" data-a="fecha">Fechar</button><button class="btn" data-a="pagar" data-e="${esc(id)}">Registrar pagamento</button></div></div>`, ['pix', id]); mostraPix();
  },
  quitar(id) { const e = pega(id), q = N.quitacao(e); abre(`<form data-f="quitar" data-id="${esc(id)}"><h2>Quitar hoje</h2><div class="res"><p>Falta ${real(q.resta)}</p>${q.desconto ? `<p>Desconto dos juros que ainda não venceram: ${real(q.desconto)}</p>` : ''}<p class="v" style="margin-top:8px">${real(q.valor)}</p><p class="soft sm">${q.desconto ? 'É o valor para encerrar o empréstimo hoje.' : 'Sem juros a descontar, é o mesmo valor que falta.'}</p></div><label class="f">Forma<select id="q-forma" name="forma">${opts(['Pix', 'Dinheiro', 'Transferência', 'Outro'].map(x => [x, x]))}</select></label>${pes('Recebi e quitei')}</form>`); },
  caixa(id) { const c = pega(id) || { tipo: 'entrada', data: hoje() }; abre(`<form data-f="caixa" data-id="${esc(id || '')}"><h2>${id ? 'Editar movimentação' : 'Movimentar o caixa'}</h2><label class="f">Tipo<select id="x-tipo" name="tipo">${opts([['entrada', 'Coloquei dinheiro'], ['saida', 'Tirei dinheiro']], c.tipo)}</select></label><div class="g2"><label class="f">Valor<input id="x-valor" name="valor" inputmode="decimal" required placeholder="0,00" value="${c.valor ? (c.valor / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }) : ''}"></label><label class="f">Data<input id="x-data" type="date" name="data" required value="${esc(c.data)}"></label></div><label class="f">Descrição<input id="x-desc" name="desc" maxlength="120" value="${esc(c.desc)}"></label>${id ? `<button type="button" class="btn per" data-a="delCaixa" data-v="${esc(id)}">Apagar movimentação</button>` : ''}${pes('Salvar')}</form>`, ['caixa', id]); },
  pg(eid, pid) {
    const e = pega(eid), p = e?.pagamentos?.find(x => x.id === pid); if (!p) return fecha();
    abre(`<div class="cx"><h2>Pagamento de ${esc(nomeDe(e))}</h2><p style="font-size:32px;font-weight:700;letter-spacing:-.03em" class="ok">${real(p.valor)}</p><p class="soft">${dataBR(p.data)}, ${esc(p.forma)}</p><h2 style="font-size:18px;margin:20px 0 0">Comprovantes</h2>${anexosHtml(p.anexos, eid, pid)}<div class="chips">${podeMandar() ? `<button class="btn wa" data-a="mandaRecibo" data-e="${esc(eid)}" data-v="${esc(pid)}">${balao}Mandar recibo</button>` : ''}${downloads ? `<button class="btn ${podeMandar() ? 'sec' : ''}" data-a="recibo" data-e="${esc(eid)}" data-v="${esc(pid)}">${window.onixBase?.nativo ? 'Salvar ou compartilhar' : 'Baixar recibo em PDF'}</button>` : '<p class="soft">O recibo em PDF só baixa com o app aberto no Claude.</p>'}</div><div class="row"><button class="btn per" data-a="delPg" data-e="${esc(eid)}" data-v="${esc(pid)}">Apagar pagamento</button><button class="btn sec" data-a="fecha">Fechar</button></div></div>`, ['pg', eid, pid]); if (podeMandar()) prepara(eid, pid);
  }
};
function chipsPg() { const e = pega($('#p-emp').value), s = N.situacao(e), br = c => (c / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }); $('#p-valor').value = br(s.proxima.falta); $('#p-ch').innerHTML = `<button type="button" class="chip" data-a="poeV" data-v="${br(s.proxima.falta)}">Parcela ${s.proxima.i + 1}</button>${s.atraso > s.proxima.falta ? `<button type="button" class="chip" data-a="poeV" data-v="${br(s.atraso)}">Tudo em atraso</button>` : ''}<button type="button" class="chip" data-a="poeV" data-v="${br(s.resta)}">Quitar tudo</button>`; }
function confirma(t, p, bt, fn) { abre(`<div class="cx"><h2>${esc(t)}</h2><p style="margin-bottom:20px">${esc(p)}</p><div class="row"><button class="btn sec" data-a="fecha">Voltar</button><button class="btn" id="sim">${esc(bt)}</button></div></div>`); $('#sim').onclick = async ev => { ev.target.disabled = true; try { await fn(); fecha(); } catch (e) { fecha(); toast(erroTxt(e)); } }; }

const salva = {
  async renegociar(f, v, id) {
    const { e, o, r, erro } = leReneg(); if (erro) throw erro; const s = N.situacao(e), de = s.parcelas.filter(p => p.falta).map(p => ({ venc: p.venc, valor: p.falta }));
    await grava(id, { ...e, freq: o.freq, parcelas: r.parcelas, acordos: [...(e.acordos || []), { data: hoje(), resta: s.resta, de, n: o.n, ate: r.novas.at(-1).venc }] });
    reg(`Renegociou o empréstimo de ${nomeDe(e)}: ${N.real(s.resta)} em ${o.n}x, até ${dataBR(r.novas.at(-1).venc)}`); ir('emprestimo', id); comDesfazer('Acordo salvo.', [[id, e]]);
  },
  async quitar(f, v, id) { const e = pega(id), q = N.quitacao(e); if (!(q.resta > 0)) throw 'Este empréstimo já está quitado.'; if (e.data > hoje()) throw 'A data do empréstimo ainda não chegou.'; const p = { id: novoId(), valor: q.valor, data: hoje(), forma: v.forma, anexos: [] }; if (q.desconto) p.desconto = q.desconto; await grava(id, { ...e, pagamentos: [...(e.pagamentos || []), p] }); reg(`Quitou o empréstimo de ${nomeDe(e)} com ${N.real(q.valor)}${q.desconto ? ' e desconto de ' + N.real(q.desconto) : ''}`); ir('emprestimo', id); comDesfazer('Empréstimo quitado!', [[id, e]]); },
  async nota(f, v, id) { if (!v.titulo.trim()) throw 'Digite o título.'; const num = v.numero.trim(); if (num && !/^-?[\d.,]+$/.test(num)) throw 'No campo Número, use só números.'; await grava(id || novoId(), { k: 'nota', titulo: v.titulo.trim(), numero: num, texto: v.texto.trim(), cliente: v.cliente || '', data: pega(id)?.data || hoje() }); toast('Anotação salva.'); },
  async cliente(f, v, id) {
    if (!v.nome.trim()) throw 'Digite o nome.'; const lim = v.limite.trim() ? N.lerDinheiro(v.limite) : 0; if (!(lim >= 0)) throw 'Digite o limite só com números.';
    const a = pega(id), n = id || novoId(), d = { ...(a || {}), k: 'cliente', nome: v.nome.trim(), contato: v.contato.trim(), obs: v.obs.trim(), limite: lim }; await grava(n, d);
    if (!a) reg('Cadastrou o cliente ' + d.nome); else { const m = [['nome', 'nome'], ['contato', 'contato'], ['obs', 'observações'], ['limite', 'limite']].filter(([k]) => (a[k] || '') !== (d[k] || '')).map(([k, t]) => k === 'obs' ? t : `${t} de "${k === 'limite' ? (a[k] ? N.real(a[k]) : 'sem limite') : a[k] || 'vazio'}" para "${k === 'limite' ? (d[k] ? N.real(d[k]) : 'sem limite') : d[k] || 'vazio'}"`); if (m.length) reg(`Editou o cliente ${d.nome}: ${m.join(', ')}`); }
    toast('Cliente salvo.'); if (!id) ir('cliente', n);
  },
  async emprestimo(f, v, id) {
    const { o, erro, c } = leCalc(f), nv = v.cliente === 'novo'; if (nv && !v.nome.trim()) throw 'Digite o nome do cliente.'; if (!nv && !pega(v.cliente)) throw 'Escolha o cliente.'; if (erro) throw erro; if (c.passou) throw `Neste prazo, você pode receber até ${real(o.valor + c.maxJuros)}.`;
    const lc = !nv && pega(v.cliente).limite, us = lc ? usado(v.cliente, id) + o.valor : 0; if (lc && us > lc && !f.dataset.ciente) { f.dataset.ciente = 1; throw `Passa do limite de ${N.real(lc)} que você definiu para este cliente: ficaria com ${N.real(us)} emprestados. Toque em salvar de novo para continuar mesmo assim.`; }
    const a = pega(id); if (a?.pagamentos?.length || a?.acordos?.length) throw 'Este empréstimo já tem pagamento ou acordo e não pode mais ser editado.';
    const livre = N.resumo(emps(), caixa()).caixa + (a ? a.valor : 0), n = id || novoId();
    if (nv) { v.cliente = novoId(); await grava(v.cliente, { k: 'cliente', nome: v.nome.trim(), contato: v.contato.trim(), obs: '' }); const s = f.querySelector('#k-cli'); s.add(new Option(v.nome.trim(), v.cliente)); s.value = v.cliente; $('#k-novo').hidden = true; }
    await grava(n, { k: 'emprestimo', cliente: v.cliente, ...o, juros: c.juros, parcelas: c.parcelas, obs: v.obs.trim(), anexos: a?.anexos || [], pagamentos: [] });
    reg(a ? `Editou o empréstimo de ${pega(v.cliente)?.nome}: de ${N.real(a.valor)} em ${a.parcelas.length}x para ${N.real(o.valor)} em ${o.n}x` : `Emprestou ${N.real(o.valor)} para ${pega(v.cliente)?.nome || v.nome.trim()}, em ${o.n}x`);
    toast(livre < o.valor ? 'Salvo. Atenção: o caixa ficou negativo.' : 'Empréstimo salvo.'); ir('emprestimo', n);
  },
  async pagamento(f, v) {
    const e = pega(v.emp), val = N.lerDinheiro(v.valor), s = N.situacao(e); if (!(val > 0)) throw 'Digite o valor recebido.'; if (val > s.resta) throw `Falta só ${real(s.resta)} neste empréstimo.`; if (!N.dataOk(v.data) || v.data > hoje()) throw 'Confira a data do pagamento.'; if (v.data < e.data) throw 'O pagamento não pode ser antes do empréstimo.';
    const p = { id: novoId(), valor: val, data: v.data, forma: v.forma, anexos: [] };
    await grava(e.id, { ...e, pagamentos: [...(e.pagamentos || []), p] }); reg(`Registrou pagamento de ${N.real(val)} de ${nomeDe(e)}`); ir('emprestimo', e.id); comDesfazer(val === s.resta ? 'Empréstimo quitado!' : 'Pagamento registrado. Falta ' + real(s.resta - val) + '.', [[e.id, e]]);
  },
  async caixa(f, v, id) { const val = N.lerDinheiro(v.valor); if (!(val > 0)) throw 'Digite o valor.'; if (!N.dataOk(v.data)) throw 'Confira a data.'; await grava(id || novoId(), { k: 'caixa', tipo: v.tipo, valor: val, data: v.data, desc: v.desc.trim() }); reg(`${id ? 'Editou no caixa: ' : ''}${v.tipo === 'entrada' ? 'Entrada' : 'Retirada'} de ${N.real(val)}${v.desc.trim() ? ', ' + v.desc.trim() : ''}`); toast('Caixa atualizado.'); }
};
const salvaConfig = async m => { const n = { ...config, ...m, k: 'config' }; for (const k in n) if (n[k] === null) delete n[k]; if (col) await col.doc('config').set(n); config = n; desenha(); };

// ---------- anexos, recibo e backup ----------
async function reduz(file) {
  if (file.type === 'application/pdf') return file;
  const u = URL.createObjectURL(file);
  try { const im = new Image(); im.src = u; await im.decode(); const k = Math.min(1, 1800 / Math.max(im.naturalWidth, im.naturalHeight)), c = document.createElement('canvas'); c.width = Math.round(im.naturalWidth * k); c.height = Math.round(im.naturalHeight * k); const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, c.width, c.height); x.drawImage(im, 0, 0, c.width, c.height); return await new Promise(r => c.toBlob(r, 'image/jpeg', .85)); } finally { URL.revokeObjectURL(u); }
}
const comAnexos = (e, pid, fn) => pid ? { ...e, pagamentos: e.pagamentos.map(p => p.id === pid ? { ...p, anexos: fn(p.anexos || []) } : p) } : { ...e, anexos: fn(e.anexos || []) };
async function anexa(inp) {
  const { e: eid, p: pid } = inp.dataset, fs = [...inp.files]; let n = 0; toast('Enviando…');
  for (const f of fs) try {
    const b = await reduz(f), tipo = b.type === 'application/pdf' ? 'pdf' : 'img'; let a;
    if (demo) a = { id: novoId(), url: URL.createObjectURL(b) }; else a = { id: (await assets.upload(b, { type: b.type })).id };
    await grava(eid, comAnexos(pega(eid), pid, l => [...l, { ...a, nome: f.name.slice(0, 80), tipo }])); n++;
  } catch (e) { toast(e?.code === 'too_large' ? conta()?.usuario() ? 'PDF grande demais para a conta (até 900 KB).' : 'Arquivo grande demais (até 32 MB).' : 'Não deu para anexar ' + f.name + '.'); }
  if (n) toast(n > 1 ? n + ' arquivos anexados.' : 'Arquivo anexado.'); if (pid && dlg.open && !indo) jan.pg(eid, pid);
}
const script = u => new Promise((ok, no) => { const s = document.createElement('script'); s.src = u; s.onload = ok; s.onerror = () => { s.remove(); no(Error('biblioteca')); }; document.head.append(s); });
async function pdfRecibo(e, p) {
  if (!window.jspdf) await script(window.onixBase ? 'libs/jspdf.umd.min.js' : 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js');
  const d = new jspdf.jsPDF({ format: 'a5', orientation: 'landscape' }), nome = nomeDe(e), s = N.situacao(e), i = e.pagamentos.indexOf(p), ate = [...e.pagamentos].sort((a, b) => a.data.localeCompare(b.data) || e.pagamentos.indexOf(a) - e.pagamentos.indexOf(b)), pago = ate.slice(0, ate.indexOf(p) + 1).reduce((a, x) => a + x.valor, 0), falta = s.total - pago - ate.slice(0, ate.indexOf(p) + 1).reduce((a, x) => a + (x.desconto || 0), 0);
  d.setFillColor(12, 12, 14); d.rect(0, 0, 210, 26, 'F'); d.setTextColor(255); d.setFont('helvetica', 'bold'); d.setFontSize(18); d.text('Recibo de pagamento', 14, 16.5); d.setFontSize(10); d.setFont('helvetica', 'normal'); d.text('Nº ' + p.id.slice(0, 8).toUpperCase(), 196, 16, { align: 'right' });
  d.setTextColor(17); d.setFont('helvetica', 'bold'); d.setFontSize(30); d.text(real(p.valor), 14, 46);
  if (falta <= 0) { d.setDrawColor(20, 121, 74); d.setTextColor(20, 121, 74); d.setLineWidth(.8); d.roundedRect(154, 35, 42, 14, 2, 2); d.setFontSize(15); d.text('QUITADO', 175, 44, { align: 'center' }); d.setTextColor(17); }
  d.setFont('helvetica', 'normal'); d.setFontSize(12);
  d.text(d.splitTextToSize(`Recebi de ${nome} a quantia de ${real(p.valor)}, em ${dataBR(p.data)}, por ${p.forma === 'Outro' ? 'outra forma de pagamento' : p.forma}, referente ao empréstimo de ${real(e.valor)} feito em ${dataBR(e.data)}.${p.desconto ? ` Quitação antecipada, com desconto de ${real(p.desconto)}.` : ''}`, 182), 14, 60);
  [['Total combinado', real(s.total)], ['Pago até esta data', real(pago)], ['Saldo restante', real(falta)]].forEach(([t, v], k) => { const x = 14 + k * 62; d.setFontSize(10); d.setTextColor(95); d.text(t, x, 86); d.setFontSize(14); d.setTextColor(17); d.text(v, x, 93); });
  d.setLineWidth(.3); d.setDrawColor(17); d.line(14, 122, 104, 122); d.setFontSize(11); d.text(d.splitTextToSize(config.nome || 'Assinatura de quem recebeu', 90), 14, 128); d.text('Emitido em ' + dataBR(hoje()), 196, 128, { align: 'right' });
  if (demo) { d.setFontSize(10); d.setTextColor(150); d.text('EXEMPLO, sem valor', 196, 142, { align: 'right' }); }
  return d.output('blob');
}
// Recibo pelo compartilhar do celular. O PDF é feito quando a janela abre, porque o navegador só deixa mandar logo depois do toque.
const podeMandar = () => { if (window.onixBase?.nativo || !/Android|iPhone|iPad|Mobile/i.test(navigator.userAgent)) return false; try { return !!navigator.canShare?.({ files: [new File(['a'], 'a.pdf', { type: 'application/pdf' })] }); } catch { return false; } };
let feito = null;
function prepara(eid, pid) { const e = pega(eid), p = e.pagamentos.find(x => x.id === pid), k = JSON.stringify([eid, pid, e, config.nome, demo]); if (feito?.k !== k) { const f = pdfRecibo(e, p).then(b => new File([b], `recibo-${arq(nomeDe(e))}-${p.data}.pdf`, { type: 'application/pdf' })); f.catch(() => { feito = null; }); feito = { k, f }; } return feito.f; }
async function pdfPedido() {
  if (!window.jspdf) await script(window.onixBase ? 'libs/jspdf.umd.min.js' : 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js');
  const r = montaRel(ped), d = new jspdf.jsPDF({ format: 'a4' }), pr = [17, 17, 19], ci = [95, 97, 99], vm = [179, 38, 30], cor = c => d.setTextColor(...c), fonte = (n, b) => { d.setFont('helvetica', b ? 'bold' : 'normal'); d.setFontSize(n); }, limpo = t => String(t ?? '').replace(/[\u2010-\u2015]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[^\n\x20-\xff]/g, ''); let y;
  const cabe = h => { if (y + h > 280) { d.addPage(); y = 20; return true; } return false; }, curto = (t, w) => { t = limpo(t); if (d.getTextWidth(t) <= w) return t; while (t && d.getTextWidth(t + '...') > w) t = t.slice(0, -1); return t + '...'; };
  fonte(18, 1); const tl = d.splitTextToSize(limpo(r.t), 178), H = 26 + tl.length * 8; d.setFillColor(12, 12, 14); d.rect(0, 0, 210, H, 'F'); d.setTextColor(255); d.text(tl, 14, 18); fonte(10); d.text('Feito em ' + dataBR(hoje()), 14, H - 7); y = H + 12;
  if (r.n.length) { r.n.forEach(([t, v, c], i) => { const x = 14 + i * 46; fonte(9.5); cor(ci); d.text(t, x, y); fonte(13, 1); cor(c === 'mau' ? vm : pr); d.text(curto(v, 44), x, y + 7); }); y += 14; }
  for (const s of r.s) {
    if (s.notas) { if (!s.notas.length) { fonte(11); cor(ci); d.text(s.vazio, 14, y); }
      for (const n of s.notas) { const c = !ped.cliente && n.cliente && pega(n.cliente); fonte(11); const tx = n.texto ? d.splitTextToSize(limpo(n.texto), 182) : []; cabe(18); fonte(12, 1); cor(pr); d.text(curto(n.titulo, 140), 14, y); if (n.numero) d.text(limpo(n.numero), 196, y, { align: 'right' }); y += 5; fonte(9.5); cor(ci); d.text(curto(dataBR(n.data) + (c ? ', ' + c.nome : ''), 180), 14, y); y += 6; for (const l of tx) { cabe(6); fonte(11); cor(pr); d.text(l, 14, y); y += 5.4; } y += 1; d.setDrawColor(225); d.setLineWidth(.15); d.line(14, y, 196, y); y += 8; } continue; }
    cabe(26); y += 8; fonte(14, 1); cor(pr); d.text(s.t, 14, y); y += 7; if (!s.l.length) { fonte(11); cor(ci); d.text(s.vazio, 14, y); y += 6; continue; }
    const cab = () => { fonte(9); cor(ci); s.cols.forEach(c => d.text(c.t, c.x, y, { align: c.a || 'left' })); y += 2; d.setDrawColor(17); d.setLineWidth(.3); d.line(14, y, 196, y); y += 5.5; }; cab();
    for (const l of s.l) { if (cabe(8)) cab(); fonte(10); l.v.forEach((v, i) => { cor(l.mau && i === l.mau ? vm : pr); d.text(curto(v, s.cols[i].w), s.cols[i].x, y, { align: s.cols[i].a || 'left' }); }); y += 2.3; d.setDrawColor(225); d.setLineWidth(.15); d.line(14, y, 196, y); y += 5; }
  }
  const n = d.getNumberOfPages(); for (let i = 1; i <= n; i++) { d.setPage(i); fonte(9); cor(ci); d.text(limpo(demo ? 'EXEMPLO, dados inventados' : config.nome || 'Ônix'), 14, 290); d.text(`Página ${i} de ${n}`, 196, 290, { align: 'right' }); }
  return d.output('blob');
}

async function pdfRelatorio() {
  if (!window.jspdf) await script(window.onixBase ? 'libs/jspdf.umd.min.js' : 'https://cdnjs.cloudflare.com/ajax/libs/jspdf/2.5.2/jspdf.umd.min.js');
  const d = new jspdf.jsPDF({ format: 'a4' }), r = N.resumo(emps(), caixa()), hj = hoje(); let y = 0;
  const cor = c => d.setTextColor(...c), pr = [17, 17, 19], ci = [95, 97, 99], vm = [179, 38, 30], fonte = (n, b) => { d.setFont('helvetica', b ? 'bold' : 'normal'); d.setFontSize(n); };
  const cabe = h => { if (y + h > 280) { d.addPage(); y = 20; return true; } return false; }, curto = (t, w) => { t = String(t); if (d.getTextWidth(t) <= w) return t; while (t && d.getTextWidth(t + '...') > w) t = t.slice(0, -1); return t + '...'; };
  const titulo = t => { cabe(26); y += 9; fonte(14, 1); cor(pr); d.text(t, 14, y); y += 7; };
  const tabela = (cols, linhas, vazio) => {
    const cab = () => { fonte(9); cor(ci); cols.forEach(c => d.text(c.t, c.x, y, { align: c.a || 'left' })); y += 2; d.setDrawColor(17); d.setLineWidth(.3); d.line(14, y, 196, y); y += 5.5; };
    if (!linhas.length) { fonte(11); cor(ci); d.text(vazio, 14, y); y += 6; return; }
    cab(); for (const l of linhas) { if (cabe(8)) cab(); fonte(10); l.v.forEach((v, i) => { cor(l.mau && i === l.mau ? vm : pr); d.text(curto(v, cols[i].w), cols[i].x, y, { align: cols[i].a || 'left' }); }); y += 2.3; d.setDrawColor(225); d.setLineWidth(.15); d.line(14, y, 196, y); y += 5; }
  };
  d.setFillColor(12, 12, 14); d.rect(0, 0, 210, 30, 'F'); d.setTextColor(255); fonte(20, 1); d.text('Relatório de empréstimos', 14, 19); fonte(10); d.text('Posição em ' + dataBR(hj), 196, 19, { align: 'right' });
  y = 42; [['Meu dinheiro', r.total], ['Em caixa', r.caixa], ['Total emprestado', r.emprestado], ['A receber', r.receber], ['Recebido no mês', r.mes], ['Em atraso', r.atraso]].forEach(([t, v], i) => { const x = 14 + (i % 3) * 62, yy = y + (i > 2 ? 17 : 0); fonte(9.5); cor(ci); d.text(t, x, yy); fonte(15, 1); cor(t === 'Em atraso' && v ? vm : pr); d.text(real(v), x, yy + 7); }); y += 28;
  if (textoIA) { titulo('Resumo'); fonte(11); cor(pr); for (const l of d.splitTextToSize(textoIA.replace(/[\u2010-\u2015]/g, '-').replace(/[\u2018\u2019]/g, "'").replace(/[\u201c\u201d]/g, '"').replace(/[^\n\x20-\xff]/g, ''), 182)) { if (cabe(6)) { fonte(11); cor(pr); } d.text(l, 14, y); y += 5.6; } fonte(9); cor(ci); d.text('Texto escrito por inteligência artificial. Confira com os números.', 14, y + 1); y += 4; }
  { const p = N.previsao(emps()); titulo('Quanto deve entrar'); tabela([{ t: 'Em 30 dias', x: 14, w: 40 }, { t: 'Em 60 dias', x: 60, w: 40 }, { t: 'Em 90 dias', x: 106, w: 40 }, { t: 'Já em atraso', x: 196, w: 40, a: 'right' }], [{ v: [real(p.d30), real(p.d60), real(p.d90), real(p.atrasado)], mau: p.atrasado ? 3 : 0 }], ''); }
  titulo('Clientes'); tabela([{ t: 'Cliente', x: 14, w: 62 }, { t: 'Já pagou', x: 112, w: 32, a: 'right' }, { t: 'Em atraso', x: 154, w: 36, a: 'right' }, { t: 'Falta receber', x: 196, w: 38, a: 'right' }], clientes().map(c => ({ c, f: fichaCli(c) })).filter(x => x.f.es.length).sort((a, b) => b.f.deve - a.f.deve).map(({ c, f }) => ({ v: [c.nome, real(f.pago), real(f.atraso), real(f.deve)], mau: f.atraso ? 2 : 0 })), 'Nenhum cliente com empréstimo.');
  titulo('Parcelas em aberto'); tabela([{ t: 'Vencimento', x: 14, w: 24 }, { t: 'Cliente', x: 40, w: 66 }, { t: 'Parcela', x: 112, w: 20 }, { t: 'Situação', x: 132, w: 34 }, { t: 'Falta', x: 196, w: 28, a: 'right' }], abertas().map(({ e, p }) => ({ v: [dataBR(p.venc), nomeDe(e), `${p.i + 1} de ${e.parcelas.length}`, p.dias < 0 ? `atrasada, ${-p.dias} d` : p.dias === 0 ? 'vence hoje' : 'a vencer', real(p.falta)], mau: p.dias < 0 ? 3 : 0 })), 'Nenhuma parcela em aberto.');
  titulo('Empréstimos'); tabela([{ t: 'Data', x: 14, w: 24 }, { t: 'Cliente', x: 40, w: 48 }, { t: 'Emprestado', x: 118, w: 28, a: 'right' }, { t: 'A receber', x: 144, w: 25, a: 'right' }, { t: 'Pago', x: 170, w: 25, a: 'right' }, { t: 'Falta', x: 196, w: 25, a: 'right' }], emps().sort((a, b) => b.data.localeCompare(a.data)).map(e => { const s = N.situacao(e); return { v: [dataBR(e.data), nomeDe(e), real(e.valor), real(s.total), real(s.pago), real(s.resta)] }; }), 'Nenhum empréstimo.');
  titulo('Pagamentos deste mês'); tabela([{ t: 'Data', x: 14, w: 24 }, { t: 'Cliente', x: 40, w: 84 }, { t: 'Forma', x: 130, w: 34 }, { t: 'Valor', x: 196, w: 30, a: 'right' }], emps().flatMap(e => (e.pagamentos || []).filter(p => p.data.slice(0, 7) === hj.slice(0, 7)).map(p => ({ d: p.data, v: [dataBR(p.data), nomeDe(e), p.forma || '', real(p.valor)] }))).sort((a, b) => b.d.localeCompare(a.d)), 'Nenhum pagamento neste mês.');
  const n = d.getNumberOfPages(); for (let i = 1; i <= n; i++) { d.setPage(i); fonte(9); cor(ci); d.text((demo ? 'EXEMPLO, dados inventados' : config.nome || 'Ônix'), 14, 290); d.text(`Página ${i} de ${n}`, 196, 290, { align: 'right' }); }
  return d.output('blob');
}
// A IA recebe códigos ([C1]) no lugar dos nomes; a troca é feita aqui, no aparelho.
async function planilha() {
  if (!window.ExcelJS) await script(window.onixBase ? 'libs/exceljs.min.js' : 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js');
  const wb = new ExcelJS.Workbook(), R = '"R$" #,##0.00;[Red]-"R$" #,##0.00', dt = x => { const [y, m, d] = x.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)); }, v = c => c / 100;
  const aba = (nome, cols, linhas) => {
    const w = wb.addWorksheet(nome, { views: [{ state: 'frozen', ySplit: 1, showGridLines: false }], pageSetup: { orientation: 'landscape', fitToPage: true, fitToWidth: 1, fitToHeight: 0 } });
    w.columns = cols.map(([header, width, f]) => ({ header, width, style: f ? { numFmt: f } : {} })); w.addRows(linhas);
    w.getRow(1).height = 22; w.getRow(1).eachCell(c => { c.font = { bold: true, color: { argb: 'FFFFFFFF' } }; c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF0C0C0E' } }; c.alignment = { vertical: 'middle' }; });
    for (let i = 2; i <= linhas.length + 1; i++) w.getRow(i).eachCell({ includeEmpty: true }, c => { c.border = { bottom: { style: 'hair', color: { argb: 'FFBBBBBB' } } }; });
    if (linhas.length) w.autoFilter = { from: { row: 1, column: 1 }, to: { row: linhas.length + 1, column: cols.length } }; return w;
  };
  const D = 'dd/mm/yyyy', r = N.resumo(emps(), caixa()), es = emps().sort((a, b) => a.data.localeCompare(b.data)), p = N.previsao(es), nEtq = l => ETQ[N.etiqueta(l)][0];
  const rs = wb.addWorksheet('Resumo', { views: [{ showGridLines: false }] }); rs.columns = [{ width: 34 }, { width: 20 }];
  aba('Clientes', [['Cliente', 30], ['WhatsApp', 20], ['Situação', 18], ['Limite', 15, R], ['Já pagou', 15, R], ['Em atraso', 15, R], ['Falta receber', 16, R], ['Observações', 44]], clientes().map(c => { const f = fichaCli(c); return [c.nome, c.contato || '', nEtq(f.es), c.limite ? v(c.limite) : null, v(f.pago), v(f.atraso), v(f.deve), c.obs || '']; }));
  aba('Empréstimos', [['Cliente', 30], ['Data', 13, D], ['Emprestado', 16, R], ['Juros', 14, R], ['Total', 16, R], ['Parcelas', 11], ['Recebido', 16, R], ['Desconto', 14, R], ['Falta', 16, R], ['Situação', 14]], es.map((e, i) => { const s = N.situacao(e), l = i + 2; return [nomeDe(e), dt(e.data), v(e.valor), v(e.juros || 0), { formula: `C${l}+D${l}`, result: v(s.total) }, e.parcelas.length, v(s.pago), v(s.desconto), { formula: `E${l}-G${l}-H${l}`, result: v(s.resta) }, s.estado]; }));
  aba('Parcelas', [['Cliente', 30], ['Parcela', 11], ['Vencimento', 14, D], ['Valor', 15, R], ['Pago', 15, R], ['Falta', 15, R], ['Situação', 14]], es.flatMap(e => N.situacao(e).parcelas.map(q => [e, q])).sort((a, b) => a[1].venc.localeCompare(b[1].venc)).map(([e, q], i) => [nomeDe(e), `${q.i + 1} de ${e.parcelas.length}`, dt(q.venc), v(q.valor), v(q.pago), { formula: `D${i + 2}-E${i + 2}`, result: v(q.falta) }, { paga: 'paga', atrasada: 'atrasada', hoje: 'vence hoje' }[q.estado] || 'a vencer']));
  aba('Pagamentos', [['Data', 13, D], ['Cliente', 30], ['Valor', 15, R], ['Desconto', 14, R], ['Forma', 16]], es.flatMap(e => (e.pagamentos || []).map(q => [q.data, nomeDe(e), v(q.valor), v(q.desconto || 0), q.forma || ''])).sort((a, b) => a[0].localeCompare(b[0])).map(l => [dt(l[0]), ...l.slice(1)]));
  aba('Caixa', [['Data', 13, D], ['Movimento', 44], ['Valor', 16, R]], [...caixa().map(c => [c.data, c.desc || (c.tipo === 'entrada' ? 'Entrada' : 'Retirada'), v(c.tipo === 'entrada' ? c.valor : -c.valor)]), ...es.flatMap(e => [[e.data, 'Empréstimo para ' + nomeDe(e), -v(e.valor)], ...(e.pagamentos || []).map(q => [q.data, 'Pagamento de ' + nomeDe(e), v(q.valor)])])].sort((a, b) => a[0].localeCompare(b[0])).map(l => [dt(l[0]), l[1], l[2]]));
  rs.addRow(['Ônix, controle de empréstimos']).font = { bold: true, size: 16 }; rs.addRow([(demo ? 'EXEMPLO, dados inventados. ' : '') + 'Posição em ' + dataBR(hoje())]); rs.addRow([]);
  for (const [t, f, x] of [['Em caixa', 'SUM(Caixa!C:C)', r.caixa], ['Total emprestado', null, r.emprestado], ['Meu dinheiro', 'B4+B5', r.total], ['A receber', "SUM('Empréstimos'!I:I)", r.receber], ['Já recebi no total', 'SUM(Pagamentos!C:C)', r.recebido], ['Em atraso', 'SUM(Clientes!F:F)', r.atraso], ['Deve entrar em 30 dias', null, p.d30], ['Deve entrar em 60 dias', null, p.d60], ['Deve entrar em 90 dias', null, p.d90]]) { const l = rs.addRow([t, f ? { formula: f, result: v(x) } : v(x)]); l.height = 20; l.getCell(2).numFmt = R; l.getCell(2).font = { bold: true }; for (const c of [1, 2]) l.getCell(c).border = { bottom: { style: 'hair', color: { argb: 'FFBBBBBB' } } }; }
  return new Blob([await wb.xlsx.writeBuffer()]);
}
function dadosIA() {
  const cs = clientes().map(c => ({ c, f: fichaCli(c) })), r = N.resumo(emps(), caixa()), ix = new Map(cs.map((x, i) => [x.c.id, `[C${i + 1}]`]));
  const dados = { hoje: dataBR(hoje()), meu_dinheiro: real(r.total), em_caixa: real(r.caixa), emprestado: real(r.emprestado), a_receber: real(r.receber), recebido_no_mes: real(r.mes), em_atraso: real(r.atraso), clientes: cs.slice(0, 150).map((x, i) => ({ codigo: `[C${i + 1}]`, falta: real(x.f.deve), atrasado: real(x.f.atraso), ja_pagou: real(x.f.pago) })), emprestimos: emps().sort((p, q) => q.data.localeCompare(p.data)).slice(0, 80).map(e => { const s = N.situacao(e); return { cliente: ix.get(e.cliente), data: dataBR(e.data), valor: real(e.valor), juros: real(e.juros), parcelas: e.parcelas.length, falta: real(s.resta), situacao: s.estado, pagamentos: (e.pagamentos || []).slice(-12).map(p => dataBR(p.data) + ' ' + real(p.valor)) }; }), proximas_parcelas: abertas().slice(0, 40).map(({ e, p }) => ({ cliente: ix.get(e.cliente), valor: real(p.falta), vencimento: dataBR(p.venc), situacao: quando(p) })) };
  const pri = n => semAcento(n.split(/\s+/)[0]), re = n => new RegExp('(?<![\\p{L}\\d])' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '(?![\\p{L}\\d])', 'giu');
  const esconde = t => { cs.map((x, i) => [x.c.nome, i]).sort((p, q) => q[0].length - p[0].length).forEach(([n, i]) => t = t.replace(re(n), `[C${i + 1}]`)); cs.forEach((x, i) => { const p = pri(x.c.nome); if (p.length > 2 && !['dona', 'seu', 'dra'].includes(p) && cs.filter(y => pri(y.c.nome) === p).length === 1) t = t.replace(/[\p{L}]+/gu, w => semAcento(w) === p ? `[C${i + 1}]` : w); }); return t; };
  return { cs, dados, esconde, mostra: t => t.trim().replace(/\[C(\d+)\]/g, (m, n) => cs[n - 1]?.c.nome || 'cliente') };
}
const iaCheia = () => sample && !sample.geral; // no app fora do Claude, a IA nunca recebe os empréstimos
function resumoAqui() {
  const r = N.resumo(emps(), caixa()), p = abertas().find(x => x.p.dias >= 0), at = new Set(abertas().filter(x => x.p.dias < 0).map(x => x.e.cliente)).size;
  if (!emps().length) return 'Quando você lançar um empréstimo, o resumo aparece aqui.';
  return `Você tem ${N.real(r.total)}: ${N.real(r.caixa)} em caixa e ${N.real(r.emprestado)} emprestados. ${r.receber ? `Faltam ${N.real(r.receber)} para receber.` : 'Ninguém te deve nada.'} ${at ? `${at === 1 ? '1 cliente está' : at + ' clientes estão'} em atraso, somando ${N.real(r.atraso)}.` : r.receber ? 'Ninguém está em atraso.' : ''}${p ? ` O próximo vencimento é de ${nomeDe(p.e)}, ${N.real(p.p.falta)}, ${p.p.dias === 0 ? 'hoje' : 'em ' + dataBR(p.p.venc)}.` : ''}`;
}
function respondeAqui(x) { // responde com as contas do próprio app
  const R = N.real, r = N.resumo(emps(), caixa()), fs = clientes().map(c => ({ c, f: fichaCli(c) })), junta = l => l.slice(0, 8).join('\n') + (l.length > 8 ? `\ne mais ${l.length - 8}.` : '');
  if (x.sobre === 'cliente') return junta(fs.filter(({ c }) => c.id === x.cliente || x.varios?.includes(c.id)).map(({ c, f }) => { const p = abertas().find(y => y.e.cliente === c.id); return `${c.nome}: ${f.deve ? `deve ${R(f.deve)}${f.atraso ? `, com ${R(f.atraso)} em atraso` : ', em dia'}. ${p.p.dias < 0 ? 'A parcela mais antiga venceu' : 'O próximo vencimento é'} em ${dataBR(p.p.venc)}, de ${R(p.p.falta)}.` : 'não deve nada.'} Já pagou ${R(f.pago)}.`; }));
  if (x.sobre === 'atraso') { const l = fs.filter(y => y.f.atraso).sort((a, b) => b.f.atraso - a.f.atraso); return l.length ? `Em atraso, ${R(r.atraso)} no total:\n` + junta(l.map(y => `${y.c.nome}, ${R(y.f.atraso)}`)) : 'Ninguém está em atraso.'; }
  if (x.sobre === 'devem') { const l = fs.filter(y => y.f.deve).sort((a, b) => b.f.deve - a.f.deve); return l.length ? junta(l.map(y => `${y.c.nome}, ${R(y.f.deve)}`)) : 'Ninguém te deve nada.'; }
  if (x.sobre === 'vence') { const h = hoje(), m = /\bmes\b/.test(semAcento(x.dito)), l = abertas().filter(y => y.p.dias >= 0 && (m ? y.p.venc.slice(0, 7) === h.slice(0, 7) : x.prazo === 1 ? y.p.dias === 1 : y.p.dias <= x.prazo)), q = m ? 'até o fim do mês' : ['hoje', 'amanhã'][x.prazo] || `nos próximos ${x.prazo} dias`; return (l.length ? `Vence ${q}, ${R(l.reduce((s, y) => s + y.p.falta, 0))} no total:\n` + junta(l.map(y => `${dataBR(y.p.venc)}, ${nomeDe(y.e)}, ${R(y.p.falta)}`)) : `Nada vence ${q}.`) + (r.atraso ? `\nFora isso, há ${R(r.atraso)} em atraso.` : ''); }
  if (x.sobre === 'melhor') { const l = fs.filter(y => N.etiqueta(y.f.es) === 'emdia').sort((a, b) => b.f.pago - a.f.pago); return l.length ? 'Pagam em dia:\n' + junta(l.map(y => `${y.c.nome}, já pagou ${R(y.f.pago)}`)) : 'Ainda não há histórico para dizer quem paga em dia.'; }
  return { caixa: `Você tem ${R(r.caixa)} em caixa.`, recebido: `Neste mês você já recebeu ${R(r.mes)}.`, receber: `Faltam ${R(r.receber)} para receber.`, emprestado: `Você tem ${R(r.emprestado)} emprestados.`, total: `Você tem ${R(r.total)}: ${R(r.caixa)} em caixa e ${R(r.emprestado)} emprestados.`, clientes: `Você tem ${fs.length} ${fs.length === 1 ? 'cliente' : 'clientes'}.` }[x.sobre] || '';
}
async function perguntaAqui(q) {
  const rl = Voz.entende(q, { clientes: clientes() }); if (['relatorio', 'cobrar'].includes(rl.tipo)) { perg = ''; if (rl.tipo === 'cobrar') return ir('cobrar'); ped = { sobre: rl.sobre, cliente: rl.cliente || '', mes: rl.mes || '' }; ir('pedido'); if (rl.avisos.length) toast(rl.avisos[0]); return; }
  const x = Voz.entende(/\?\s*$/.test(q) ? q : q + '?', { clientes: clientes() }), t = respondeAqui(x), era = demo; perg = ''; papo.push({ de: 'eu', t: q });
  const diz = (t, g) => { if (era === demo) papo.push({ de: 'ia', t, g }); };
  if (t) diz(t); else if (!sample) diz('Isso eu ainda não sei responder. Pergunte sobre o seu dinheiro. Por exemplo: “quanto a Maria deve?”, “o que vence esta semana?” ou “quanto tenho em caixa?”.');
  else if (dadosIA().esconde(q) !== q || x.nome || /\d{3,}|r\$|@/i.test(q)) diz('Essa pergunta tem nome ou número de alguém, então não mandei para a IA. Pergunte sem esses dados.');
  else {
    papo.at(-1).g = 1; pensando = true; desenha();
    try { const c = papo.filter(m => m.g).slice(-7).map(m => ({ role: m.de === 'eu' ? 'user' : 'assistant', content: m.t })); while (c[0]?.role === 'assistant') c.shift(); c[0] = { ...c[0], content: 'Você é a ajudante do Ônix, app de controle de empréstimos entre pessoas físicas no Brasil. Responda em português simples, curto e direto, sem markdown. Você não vê nenhum dado do app. Não ajude a cobrar juros, taxas ou valores extras acima do teto legal (' + pct(N.TETO_MES) + ' ao mês), com qualquer nome, nem a ameaçar ou constranger quem deve.\n\n' + c[0].content }; diz((await sample(c)).text.trim(), 1); }
    catch (e) { papo.pop(); perg = q; toast(e?.code === 'rate_limited' ? 'O limite grátis da IA acabou por agora. Tente mais tarde.' : 'A IA não respondeu agora. Tente de novo.'); } pensando = false;
  }
  desenha(); $('#papo')?.lastElementChild?.scrollIntoView({ block: 'nearest' });
}
async function pergunta(q) {
  if (!iaCheia()) return perguntaAqui(q);
  const { dados, esconde, mostra } = dadosIA(), era = demo, cod = esconde(q);
  perg = ''; pensando = true; papo.push({ de: 'eu', t: q, cod }); desenha();
  try {
    const ant = papo.slice(-9, -1).map(m => ({ role: m.de === 'eu' ? 'user' : 'assistant', content: m.cod }));
    while (ant[0]?.role === 'assistant') ant.shift();
    const regra = 'Você é a ajudante do Ônix, app de controle de empréstimos entre pessoas físicas no Brasil. Responda em português simples, curto e direto, em texto corrido, sem markdown. Pode conversar sobre qualquer assunto que a pessoa perguntar. Quando for sobre o dinheiro dela, use só os dados abaixo e diga quando a resposta não estiver neles. Refira-se aos clientes só pelo código exato, como [C1]. Você não altera nada no app. Não ajude a cobrar juros, taxas ou valores extras acima do teto legal (' + pct(N.TETO_MES) + ' ao mês), com qualquer nome, nem a ameaçar ou constranger quem deve.\n\nDados:\n' + JSON.stringify(dados);
    const { text } = await sample([...ant, { role: 'user', content: regra + '\n\nPergunta: ' + cod }]);
    if (era === demo) papo.push({ de: 'ia', t: mostra(text), cod: text.trim() });
  } catch (e) { papo.pop(); perg = q; toast(e?.code === 'rate_limited' ? 'Muitos pedidos seguidos. Tente daqui a pouco.' : 'A IA não respondeu agora. Tente de novo.'); }
  pensando = false; desenha(); $('#papo')?.lastElementChild?.scrollIntoView({ block: 'nearest' });
}
async function resumeIA() {
  if (!iaCheia()) return;
  if (!emps().length) return toast('Lance um empréstimo primeiro.');
  const { dados, mostra } = dadosIA(), era = demo;
  pensando = true; desenha();
  try {
    const { text } = await sample('Você resume o controle de empréstimos de uma pessoa, em português do Brasil bem simples. Escreva de 3 a 5 frases curtas, em texto corrido, sem títulos, listas, markdown ou emojis. Diga como está o dinheiro, quem está em atraso e o que vence primeiro. Use só os números dados, sem fazer contas novas. Refira-se aos clientes só pelo código exato, como [C1]. Não sugira juros, multas, taxas nem formas de cobrança.\n\nDados:\n' + JSON.stringify(dados));
    if (era === demo) textoIA = mostra(text);
  } catch (e) { toast(e?.code === 'rate_limited' ? 'Muitos pedidos seguidos. Tente daqui a pouco.' : 'A IA não respondeu agora. O relatório funciona sem ela.'); }
  pensando = false; desenha();
}
async function baixa(filename, fn) { try { await downloads.save({ filename, data: await fn() }); toast('Arquivo pronto.'); return true; } catch (e) { if (e?.code !== 'declined') toast('Não deu para gerar o arquivo. Tente de novo.'); return false; } }
const arq = s => semAcento(s).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'cliente';
const anexosDe = d => d.k === 'emprestimo' ? [...(d.anexos || []), ...(d.pagamentos || []).flatMap(p => p.anexos || [])] : [];
async function devolveAnexos(d, arqs) { // sobe de novo as imagens que não existem aqui
  if (demo) return d; const tem = new Set([...real_.values()].flatMap(anexosDe).map(a => a.id));
  const troca = async l => { const n = []; for (const a of l || []) { const m = !tem.has(a.id) && /^data:(image\/(?:png|jpeg|gif|webp)|application\/pdf);base64,([A-Za-z0-9+/=]+)$/.exec(arqs?.[a.id] || ''); if (m && assets) { const b = new Blob([Uint8Array.from(atob(m[2]), c => c.charCodeAt(0))], { type: m[1] }); n.push({ ...a, url: undefined, id: (await assets.upload(b, { type: m[1] })).id }); } else if (tem.has(a.id)) n.push(a); } return n; };
  return d.k === 'emprestimo' ? { ...d, anexos: await troca(d.anexos), pagamentos: await Promise.all(d.pagamentos.map(async p => ({ ...p, anexos: await troca(p.anexos) }))) } : d;
}
async function restaura(f) {
  let j; try { j = JSON.parse(await f.text()); } catch {} 
  const din = x => Number.isSafeInteger(x) && x >= 0, txt = x => typeof x === 'string', ok = d => txt(d?.id) && /^[\w-]{1,64}$/.test(d.id) && d.id !== 'config' && (d.k === 'cliente' ? txt(d.nome) && (d.limite === undefined || din(d.limite)) : d.k === 'log' ? Array.isArray(d.itens) && d.itens.every(i => txt(i?.t) && txt(i?.x)) : d.k === 'nota' ? txt(d.titulo) && txt(d.numero) && (d.cliente === undefined || txt(d.cliente)) && N.dataOk(d.data) : d.k === 'caixa' ? din(d.valor) && N.dataOk(d.data) && ['entrada', 'saida'].includes(d.tipo) : d.k === 'emprestimo' && din(d.valor) && d.valor > 0 && N.dataOk(d.data) && N.dataOk(d.primeiro) && Number.isFinite(d.taxa) && Array.isArray(d.parcelas) && d.parcelas.length && d.parcelas.every(p => din(p.valor) && N.dataOk(p.venc)) && Array.isArray(d.pagamentos) && d.pagamentos.every(p => din(p.valor) && (p.desconto === undefined || din(p.desconto)) && N.dataOk(p.data) && txt(p.id)));
  if (j?.app !== 'onix' || !Array.isArray(j.dados) || !j.dados.every(ok)) return toast('Este arquivo não é um backup do Ônix.');
  confirma('Restaurar backup?', `O arquivo tem ${j.dados.length} registros. Eles entram no lugar dos que têm o mesmo código. O que foi criado depois do backup continua aqui.`, 'Restaurar', async () => { for (const d of j.dados) await grava(d.id, await devolveAnexos(d, j.arquivos)); reg('Restaurou um backup'); toast('Backup restaurado.'); });
}

// ---------- PIN ----------
const hash = async (t, sal) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(sal + '|' + t)))].map(b => b.toString(16).padStart(2, '0')).join('');
let erros = 0, espera = 0, saiu = 0;
let pinv = '';
function tranca(modo = 'pin') {
  fechaTour(); if (dlg.open) { clearTimeout(indo); indo = 0; dlg.close(); } $('#app').hidden = true; main.innerHTML = ''; $('#pin').hidden = false; $('#pin').className = 'pronta'; pinv = '';
  const box = $('#pinbox');
  if (modo === 'pin') {
    box.innerHTML = `<div id="tecpin"><p class="pt">${config.nome ? 'Oi, ' + esc(config.nome.split(' ')[0]) + '. Digite seu PIN' : 'Digite seu PIN'}</p><div class="bol" role="status" aria-label="Números digitados">${'<i></i>'.repeat(config.pin.n || 6)}</div><p class="err" role="alert"></p><div class="tecl">${['1', '2', '3', '4', '5', '6', '7', '8', '9', config.pin.n ? '' : 'OK', '0', '⌫'].map(k => k ? `<button data-a="pk" data-v="${k}" aria-label="${k === '⌫' ? 'Apagar' : k}">${k}</button>` : '<span></span>').join('')}</div><button class="lk" data-a="esqueci">Esqueci o PIN</button></div>`; return;
  }
  box.innerHTML = `<form id="fpin"><p class="pt">Digite a palavra de recuperação</p><input id="pal" type="password" autocomplete="off" aria-label="Palavra de recuperação"><p class="err" role="alert"></p><button class="btn">Entrar</button></form><button class="lk" data-a="voltaPin">Voltar</button>`;
  $('#fpin').onsubmit = async ev => { ev.preventDefault(); const er = $('#fpin .err'), i = $('#pal'); if (!await confere(semAcento(i.value.trim()), 'r', er)) { i.value = ''; return; } try { await salvaConfig({ pin: null }); } catch (e) { return er.textContent = erroTxt(e); } toast('PIN desligado. Crie outro em Configurações.'); mostra(); }; $('#pal').focus();
}
async function confere(v, qual, er) {
  if (Date.now() < espera) { er.textContent = `Espere ${Math.ceil((espera - Date.now()) / 1000)} segundos.`; return false; }
  if (!config.pin || await hash(v, config.pin.sal) === config.pin[qual]) { erros = 0; return true; }
  if (++erros >= 5) { espera = Date.now() + 30000; erros = 0; } er.textContent = 'Não confere. Tente de novo.'; return false;
}
let conferindo = false;
async function tecPin(k) {
  const cx = $('#tecpin'); if (!cx || conferindo) return; const er = cx.querySelector('.err'), bs = [...cx.querySelectorAll('.bol i')], max = config.pin?.n || 6;
  if (k === '⌫') pinv = pinv.slice(0, -1); else if (/^\d$/.test(k) && pinv.length < max) { pinv += k; er.textContent = ''; }
  bs.forEach((b, i) => b.className = i < pinv.length ? 'on' : '');
  if (k === 'OK' ? pinv.length >= 4 : /^\d$/.test(k) && config.pin?.n === pinv.length) { conferindo = true; const ok = await confere(pinv, 'h', er); conferindo = false; if (ok) { cx.classList.add('certo'); return setTimeout(mostra, calmo() ? 0 : 160); } pinv = ''; cx.classList.remove('treme'); void cx.offsetWidth; cx.classList.add('treme'); bs.forEach(b => b.className = ''); }
}
document.addEventListener('keydown', ev => { if ($('#tecpin') && !$('#pin').hidden) { if (/^\d$/.test(ev.key)) tecPin(ev.key); else if (ev.key === 'Backspace') tecPin('⌫'); else if (ev.key === 'Enter' && !ev.target.closest('button')) tecPin('OK'); } });
function boasVindas() {
  $('#pin').className = 'pronta'; const c = conta(), u = c?.usuario(); if (u) return acao.comecar();
  $('#pinbox').innerHTML = `<div class="bv"><p class="pt">Quanto você emprestou, quem deve e quando recebe. Tudo em um lugar.</p>${c ? `${c.google ? '<button class="btn" data-a="google">Continuar com o Google</button>' : ''}<button class="btn ${c.google ? 'sec' : ''}" data-a="entrar">Entrar com e-mail</button><button class="btn sec" data-a="comecar">Usar só neste aparelho</button>` : '<button class="btn" data-a="comecar">Começar</button>'}<p class="err" role="alert"></p>${c ? '<label class="lk">Tenho um backup<input type="file" id="fbv" accept=".json,application/json" hidden></label> ' : '<label class="btn sec arq">Tenho um backup<input type="file" id="fbv" accept=".json,application/json"></label>'}<button class="lk" data-a="soExemplo">Ver com exemplos</button>${window.onixBase ? '<p class="nt" style="margin-top:10px">Ao usar, você concorda com os <a href="termos.html">termos</a> e a <a href="privacidade.html">privacidade</a>.</p>' : ''}</div>`;
}
const erroConta = (e, onde) => { const t = conta().erro(e); const el = (dlg.open ? dlg : $('#pin')).querySelector('.err'); if (!t) return; el && !$('#pin').hidden || dlg.open ? el.textContent = t : toast(t); };
const viraReal = async m => { await salvaConfig({ real: true, ...m }); demo = false; };
function mostra() {
  const p = $('#pin'); $('#app').hidden = false; desenha(); anima('aba'); talvezTour();
  const fim = () => { p.hidden = true; p.className = ''; $('#pinbox').innerHTML = ''; }; if (calmo()) return fim(); p.className = 'pronta sai'; setTimeout(fim, 420);
}
document.addEventListener('visibilitychange', () => { if (document.hidden) saiu = Date.now(); else { if (config.pin && saiu && Date.now() - saiu > 120000) tranca(); else desenha(); } });

// ---------- cliques ----------
document.addEventListener('pointerdown', ev => { // onda que sai de onde o dedo tocou
  const b = ev.target.closest('.btn,.chip,.arq,button.li,.in,.wa,.tile,#nav button,.atalhos button,.tec button,.tecl button,#olho,#falar,.fala,.ac,.mic'); if (!b || b.disabled || calmo()) return;
  const r = b.getBoundingClientRect(), o = document.createElement('span'), d = Math.max(r.width, r.height) * 2.1; o.className = 'onda'; o.style.cssText = `width:${d}px;height:${d}px;left:${ev.clientX - r.left - d / 2}px;top:${ev.clientY - r.top - d / 2}px`;
  b.append(o); setTimeout(() => o.remove(), 520); if (window.onixBase) navigator.vibrate?.(6);
}, { passive: true });
const acao = {
  cobra: d => jan.cobra(d.v), cobrei: d => { if (demo) return; const c = pega(d.v); setTimeout(() => { fecha(); if (c) grava(d.v, { ...c, cobrado: hoje() }).catch(() => {}); }, 400); },
  copiaMsg: async () => { const t = $('#cb-t'); try { await navigator.clipboard.writeText(t.value); toast('Mensagem copiada.'); } catch { t.focus(); t.select(); toast('Segure no texto para copiar.'); } },
  relCli: d => { ped = { sobre: 'mov', cliente: d.v, mes: '' }; ir('pedido'); }, pedSobre: d => { ped.sobre = d.v; desenha(); }, pedPdf: () => baixa(`onix-${arq(montaRel(ped).t)}.pdf`, pdfPedido),
  devolve: async (d, b) => { b.disabled = true; const x = pega(d.v); try { await devolve(x); toast('Devolvido.'); } catch (e) { b.disabled = false; toast(typeof e === 'string' ? e : erroTxt(e)); } },
  some: d => confirma('Apagar de vez?', 'Não dá para recuperar depois.', 'Apagar de vez', async () => { await some(pega(d.v)); toast('Apagado.'); }),
  esvazia: () => confirma('Esvaziar a lixeira?', 'Tudo o que está nela some agora. Não dá para recuperar depois.', 'Esvaziar', async () => { for (const x of lista('lixo')) await some(x); toast('Lixeira vazia.'); }),
  mandaRecibo: async (d, b) => {
    b.disabled = true; try { const f = await prepara(d.e, d.v); await navigator.share({ files: [f] }); } catch (e) { if (e?.name === 'NotAllowedError') toast('Recibo pronto. Toque de novo para mandar.'); else if (e?.name !== 'AbortError') toast('Não deu para mandar por aqui. Baixe o recibo em PDF.'); } b.disabled = false;
  },
  tour: () => { ir('inicio'); setTimeout(abreTour, 450); }, tourVai: () => { if (++passo >= passos.length) return fechaTour(); pintaTour(); }, tourVolta: () => { passo--; pintaTour(); }, tourFim: fechaTour, tourCaixa: () => { fechaTour(); jan.caixa(); },
  voz: () => { jan.voz(); if (Fala) ouve(); }, ouvir: () => ouve(), frase: d => { calaVoz(); $('#vz-t').value = d.v; usaVoz(d.v); },
  ir: d => { fecha(); ir(d.v); }, cli: d => ir('cliente', d.v), emp: d => ir('emprestimo', d.v), fecha: () => fecha(),
  filtro: d => { filtro = d.v; document.querySelectorAll('[data-a=filtro]').forEach(b => b.setAttribute('aria-pressed', b.dataset.v === filtro)); pintaLista(); },
  novo: () => abre(`<div class="cx"><h2>O que você quer lançar?</h2>${[['voz', 'Falar', 'Diga o que aconteceu e o app preenche', ic.voz], ['pagar', 'Pagamento recebido', 'Alguém te pagou, tudo ou uma parte', 'M12 4v14M6 12l6 6 6-6M5 21h14'], ['novoEmp', 'Novo empréstimo', 'Você entregou dinheiro para alguém', 'M12 20V6M6 12l6-6 6 6M5 3h14'], ['novoCli', 'Novo cliente', 'Só o cadastro, sem empréstimo', ic.clientes], ['novoCaixa', 'Entrada ou retirada', 'Dinheiro que você colocou ou tirou', ic.caixa]].map(([a, t, d, i]) => `<button class="li seta" data-a="${a}"><span class="av"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${i}"/></svg></span><span><b>${t}</b><small>${d}</small></span></button>`).join('')}<div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn sec" data-a="fecha">Fechar</button></div></div>`),
  mais: () => abre(`<div class="cx"><h2>Mais</h2><div class="tiles">${[['cobrar', 'Cobrar'], ['relatorio', 'Relatório'], ['emprestimos', 'Empréstimos'], ['caixa', 'Caixa'], ['simulador', 'Simulador'], ['notas', 'Anotações'], ['historico', 'Alterações'], ['ajustes', 'Configurações'], ['ajuda', 'Ajuda']].map(([a, t]) => `<button class="tile" data-a="ir" data-v="${a}"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="${ic[a]}"/></svg>${t}</button>`).join('')}</div><div class="row" style="justify-content:flex-end;margin-top:14px"><button class="btn sec" data-a="fecha">Fechar</button></div></div>`),
  abreCalc: (d, b) => { calcAberta = !calcAberta; b.setAttribute('aria-expanded', calcAberta); b.nextElementSibling.hidden = !calcAberta; },
  tec: (d, b) => { tecla(d.v); const v = b.closest('.calc').querySelector('.vis'); v.innerHTML = `<small>${esc(calc.conta)}&nbsp;</small><b>${esc(visor(calc.n))}</b>`; },
  zapDemo: () => toast('Este cliente é inventado. Nos seus dados, o botão abre a conversa.'),
  novoCli: () => jan.cliente(), editCli: d => jan.cliente(d.v), novoEmp: d => jan.emprestimo(null, d.c), editEmp: d => jan.emprestimo(d.v), pagar: d => jan.pagamento(d.e), novoCaixa: () => jan.caixa(), verCaixa: d => jan.caixa(d.v), verPg: d => jan.pg(d.e, d.v),
  renegociar: d => jan.renegociar(d.v), pix: d => jan.pix(d.v), pxv: d => { $('#px-v').value = d.v; mostraPix(); },
  copiaPix: async () => { const t = $('#px-c'); try { await navigator.clipboard.writeText(t.value); toast('Código copiado.'); } catch { t.focus(); t.select(); toast(document.execCommand?.('copy') ? 'Código copiado.' : 'Segure no código para copiar.'); } },
  tiraPix: () => confirma('Tirar a chave Pix?', 'Os QR Codes já enviados continuam funcionando no banco.', 'Tirar', () => salvaConfig({ pix: null })),
  quitar: d => jan.quitar(d.v), poeV: d => { $('#p-valor').value = d.v; }, teto: d => { const i = $('#k-rec'); i.value = (d.v / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2 }); recalcula(i.form); if (i.form.id === 'fsim') guardaSim(); },
  usarSim: () => { const { erro, c } = leCalc($('#fsim')); if (!erro && !c.passou) jan.emprestimo(null, null, Object.fromEntries(new FormData($('#fsim')))); },
  delCli: d => confirma('Apagar cliente?', 'Fica 30 dias na lixeira, em Configurações.', 'Apagar', async () => { const c = pega(d.v), l = await joga('Cliente ' + c.nome, c); await apaga(d.v); reg('Apagou o cliente ' + c.nome); ir('clientes'); comDesfazer('Cliente apagado.', [[d.v, c], [l]]); }),
  nota: d => jan.nota(d.v, d.c), delNota: d => confirma('Apagar anotação?', 'Fica 30 dias na lixeira, em Configurações.', 'Apagar', async () => { const a = pega(d.v), l = await joga('Anotação: ' + a.titulo, a); await apaga(d.v); comDesfazer('Anotação apagada.', [[d.v, a], [l]]); }),
  delCaixa: d => confirma('Apagar movimentação?', 'O saldo do caixa será recalculado. Fica 30 dias na lixeira, em Configurações.', 'Apagar', async () => { const c = pega(d.v), l = await joga(`${c.tipo === 'entrada' ? 'Entrada' : 'Retirada'} de ${N.real(c.valor)}`, c); await apaga(d.v); reg(`Apagou do caixa: ${c.tipo === 'entrada' ? 'entrada' : 'retirada'} de ${N.real(c.valor)}`); comDesfazer('Movimentação apagada.', [[d.v, c], [l]]); }),
  delEmp: d => { const e = pega(d.v), as = anexosDe(e); confirma('Apagar empréstimo?', `Somem as parcelas, ${e.pagamentos?.length || 0} pagamento(s) e ${as.length} anexo(s). Fica 30 dias na lixeira, em Configurações.`, 'Apagar', async () => { const nm = nomeDe(e), l = await joga(`Empréstimo de ${N.real(e.valor)} para ${nm}`, e); await apaga(d.v); reg(`Apagou o empréstimo de ${N.real(e.valor)} de ${nm}`); ir('emprestimos'); comDesfazer('Empréstimo apagado.', [[d.v, e], [l]]); }); },
  delPg: d => confirma('Apagar pagamento?', 'O valor volta a ficar em aberto. O pagamento fica 30 dias na lixeira, em Configurações.', 'Apagar', async () => { const e = pega(d.e), p = e.pagamentos.find(x => x.id === d.v), l = await joga(`Pagamento de ${N.real(p.valor)} de ${nomeDe(e)}`, p, d.e); await grava(d.e, { ...e, pagamentos: e.pagamentos.filter(x => x.id !== d.v) }); reg(`Apagou o pagamento de ${N.real(p.valor)} de ${nomeDe(e)}, feito em ${dataBR(p.data)}`); comDesfazer('Pagamento apagado.', [[d.e, e], [l]]); }),
  verAnx: d => { const e = pega(d.e), l = d.p ? e.pagamentos.find(p => p.id === d.p)?.anexos : e.anexos, a = l?.find(x => x.id === d.v); if (!a) return; abre(`<div class="cx"><h2 style="overflow-wrap:anywhere">${esc(a.nome)}</h2>${a.tipo === 'pdf' ? window.onixBase || demo ? '<button class="btn sec" id="abreA">Abrir o PDF</button>' : `<p><a href="${esc(urlAnx(a))}" target="_blank" rel="noopener">Abrir o PDF</a></p>` : `<img alt="${esc(a.nome)}" src="${esc(urlAnx(a))}" style="width:100%;border-radius:8px">`}<div class="row" style="margin-top:16px"><button class="btn per" id="tiraA">Apagar anexo</button><button class="btn sec" data-a="${d.p ? 'verPg' : 'fecha'}" data-e="${esc(d.e)}" data-v="${esc(d.p)}">Voltar</button></div></div>`); if ($('#abreA')) $('#abreA').onclick = () => downloads ? baixa(arq(a.nome.replace(/\.pdf$/i, '')) + '.pdf', async () => (await fetch(urlAnx(a))).blob()) : toast('Não dá para abrir nesta tela.'); $('#tiraA').onclick = () => confirma('Apagar anexo?', 'O arquivo some de vez.', 'Apagar', async () => { await grava(d.e, comAnexos(pega(d.e), d.p, x => x.filter(y => y.id !== a.id))); reg(`Apagou o anexo ${a.nome} de ${nomeDe(pega(d.e))}`); if (!demo && assets) assets.delete(a.id).catch(() => {}); }); },
  recibo: d => { const e = pega(d.e), p = e.pagamentos.find(x => x.id === d.v); baixa(`recibo-${arq(nomeDe(e))}-${p.data}.pdf`, () => pdfRecibo(e, p)); },
  relPdf: () => baixa(`relatorio-onix-${hoje()}.pdf`, pdfRelatorio), ia: resumeIA, perg: d => { if (!pensando) pergunta(d.v); },
  avisos: async () => { try { const a = onixBase.avisos; if (a.ligado()) await a.desliga(); else if (await a.liga()) toast('Avisos ligados.'); else toast('Libere as notificações do Ônix nas configurações do celular.'); avisa(); desenha(); } catch { toast('Não deu para mudar os avisos.'); } },
  relXls: () => baixa(`onix-planilha-${hoje()}.xlsx`, planilha),
  tema: d => { local.poe('onix-tema', d.v); poeTema(d.v); desenha(); }, olho: () => { oculto = !oculto; local.poe('onix-oculto', oculto ? '1' : '0'); pintaOlho(); desenha(); },
  backup: async () => { if (await baixa(`onix-backup-${hoje()}.json`, async () => {
    const dados = [...base().values()].filter(d => d.k !== 'config' && d.k !== 'lixo'), arquivos = {}; toast('Preparando o backup…');
    for (const a of dados.flatMap(anexosDe)) try { await window.onixBase?.garante?.(a.id); const b = await (await fetch(urlAnx(a))).blob(); if (/^(image\/(png|jpeg|gif|webp)|application\/pdf)$/.test(b.type)) arquivos[a.id] = await new Promise((ok, no) => { const l = new FileReader(); l.onload = () => ok(l.result); l.onerror = no; l.readAsDataURL(b); }); } catch {}
    return JSON.stringify({ app: 'onix', versao: 2, criado: hoje(), exemplo: demo, dados, arquivos });
  }) && !demo) { local.poe('onix-backup', hoje()); desenha(); } },
  soneca: () => { local.poe('onix-soneca', N.somaDias(hoje(), 3)); desenha(); },
  usarReal: async () => { if (!col) return toast('Não consegui acessar seus dados nesta tela.'); try { await viraReal(); textoIA = ''; papo = []; perg = ''; ir('inicio'); toast('Pronto. Agora é com os seus dados.'); } catch (e) { toast(erroTxt(e)); } },
  verDemo: () => { exemplos(); demo = true; textoIA = ''; papo = []; perg = ''; ir('inicio'); },
  poePin: () => { if (!col) return toast('O PIN precisa do app aberto na sua conta.'); abre(`<form data-f="pin"><h2>Criar PIN</h2><p class="soft" style="margin-bottom:14px">Um código para abrir o app. Você pode pular e criar depois, em Configurações.</p><label class="f">PIN de 4 a 6 números<input id="n-pin" name="p" type="password" inputmode="numeric" pattern="[0-9]{4,6}" maxlength="6" required autocomplete="off"></label><label class="f">Repita o PIN<input id="n-pin2" name="q" type="password" inputmode="numeric" maxlength="6" required autocomplete="off"></label><label class="f">Palavra de recuperação<input id="n-pinr" name="r" required minlength="4" maxlength="60" autocomplete="off" placeholder="Para entrar se esquecer o PIN"></label>${pes('Ligar PIN').replace('Cancelar', 'Agora não')}</form>`); },
  tiraPin: () => confirma('Desligar o PIN?', 'O app vai abrir direto, sem pedir código.', 'Desligar', () => salvaConfig({ pin: null })),
  pk: d => tecPin(d.v), soExemplo: () => mostra(),
  comecar: () => { $('#pinbox').innerHTML = `<form id="fnomei" class="bv"><p class="pt">Como você se chama?</p><input id="nomei" maxlength="80" autocomplete="name" aria-label="Seu nome" placeholder="Seu nome" value="${esc(conta()?.usuario()?.nome)}"><p class="nt">Aparece nos recibos. Dá para mudar depois.</p><p class="err" role="alert"></p><button class="btn">Continuar</button></form>`; $('#nomei').focus(); },
  entrar: () => { if ($('#pin').hidden) return abre(`<form id="fconta" class="fc"><h2>Entrar na conta</h2>${entraHtml()}<button type="button" class="btn sec" data-a="fecha">Cancelar</button></form>`); $('#pinbox').innerHTML = `<form id="fconta" class="bv">${entraHtml()}</form><button class="lk" data-a="voltaBv">Voltar</button>`; },
  voltaBv: () => boasVindas(),
  google: async (d, b) => { b.disabled = true; try { await conta().entraGoogle(); await depoisDeEntrar(); } catch (e) { erroConta(e); } b.disabled = false; },
  perdiSenha: async () => { const em = $('#em').value.trim(), er = $('#fconta .err'); if (!em) return er.textContent = 'Digite seu e-mail primeiro.'; try { await conta().perdi(em); er.textContent = ''; toast('Se houver conta com esse e-mail, a mensagem chega em instantes. Olhe também o spam.'); } catch (e) { erroConta(e); } },
  levar: async (d, b) => { b.disabled = true; b.textContent = 'Enviando…'; try { const f = await conta().leva(); if (f) { toast(f + ' PDF(s) grandes ficaram só neste aparelho.'); await new Promise(r => setTimeout(r, 2500)); } location.reload(); } catch (e) { b.disabled = false; b.textContent = 'Tentar de novo'; $('#pinbox .err').textContent = conta().erro(e) || 'Não deu para enviar. Nada foi perdido.'; } },
  naoLevar: () => location.reload(),
  sair: () => confirma('Sair da conta?', 'Seus dados continuam guardados na conta. Neste aparelho eles somem até você entrar de novo.', 'Sair', async () => { conclui(); try { await conta().sai(); location.reload(); } catch (e) { if (e === 'pendente') return toast('Ainda há mudanças sem enviar. Conecte à internet e tente de novo.'); throw e; } }),
  apagaConta: () => abre(`<form id="fapaga"><h2>Apagar conta e dados</h2><p style="margin-bottom:14px">Some tudo da conta em todos os aparelhos: clientes, empréstimos, pagamentos e comprovantes. <b>Não dá para desfazer.</b> Baixe um backup antes, se quiser guardar.</p>${conta().usuario().google ? '' : '<label class="f">Sua senha<input id="ap-s" name="senha" type="password" autocomplete="current-password" required></label>'}<label class="f">Digite APAGAR para confirmar<input id="ap-t" name="t" autocomplete="off" required></label>${pes('Apagar tudo')}</form>`),
  apagaTudo: () => abre(`<form id="fzera"><h2>Apagar tudo deste aparelho</h2><p style="margin-bottom:14px">Somem clientes, empréstimos, pagamentos e comprovantes. <b>Não dá para desfazer.</b></p><label class="f">Digite APAGAR para confirmar<input id="ap-t" name="t" autocomplete="off" required></label>${pes('Apagar tudo')}</form>`),
  esqueci: () => tranca('pal'), voltaPin: () => tranca()
};
salva.pin = async (f, v) => { if (!/^\d{4,6}$/.test(v.p)) throw 'Use de 4 a 6 números.'; if (v.p !== v.q) throw 'Os dois PINs não são iguais.'; const r = semAcento(v.r.trim()); if (r.length < 4) throw 'A palavra precisa de pelo menos 4 letras.'; const sal = novoId(); await salvaConfig({ pin: { sal, n: v.p.length, h: await hash(v.p, sal), r: await hash(r, sal) } }); toast('PIN ligado.'); };
document.addEventListener('click', ev => { const b = ev.target.closest('[data-a]'); if (b && ['ir', 'cli', 'emp'].includes(b.dataset.a) && !calmo()) setTimeout(() => acao[b.dataset.a](b.dataset, b), 90); else if (b) acao[b.dataset.a]?.(b.dataset, b); else if (ev.target === dlg) { const r = dlg.getBoundingClientRect(); if (ev.clientY < r.top || ev.clientY > r.bottom || ev.clientX < r.left || ev.clientX > r.right) if (!dlg.querySelector('form')) fecha(); } });
document.addEventListener('submit', async ev => {
  const f = ev.target; if (f.id === 'fpin') return; ev.preventDefault();
  if (f.id === 'fconta') { const b = ev.submitter || f.querySelector('[data-m=entra]'), er = f.querySelector('.err'); er.textContent = ''; f.querySelectorAll('button').forEach(x => x.disabled = true); try { await conta().entraEmail($('#em').value.trim(), $('#se').value, b.dataset.m === 'cria'); await depoisDeEntrar(); } catch (e) { erroConta(e); } f.querySelectorAll('button').forEach(x => x.disabled = false); return; }
  if (f.id === 'fapaga' || f.id === 'fzera') { const er = f.querySelector('.err'), b = f.querySelector('.btn:not([type=button])'); if ($('#ap-t').value.trim().toUpperCase() !== 'APAGAR') return er.textContent = 'Digite a palavra APAGAR.'; b.disabled = true; desf = null; try { f.id === 'fzera' ? await onixBase.zera() : await conta().apaga($('#ap-s')?.value); ['onix-backup', 'onix-desde', 'onix-soneca'].forEach(k => { try { localStorage.removeItem(k); } catch {} }); location.reload(); } catch (e) { b.disabled = false; er.textContent = conta()?.erro(e) || 'Não deu para apagar. Tente de novo.'; } return; }
  if (f.id === 'fnomei') { try { await viraReal({ nome: $('#nomei').value.trim() }); tela = 'inicio'; mostra(); setTimeout(() => { if (!dlg.open && !config.pin) acao.poePin(); }, 700); } catch (e) { f.querySelector('.err').textContent = erroTxt(e); } return; } if (f.id === 'fsim') return; if (f.id === 'fia') { const q = $('#perg').value.trim(); if (q && !pensando) { document.activeElement.blur(); pergunta(q); } return; }
  if (f.id === 'fvoz') { calaVoz(); return usaVoz($('#vz-t').value.trim()); }
  if (f.id === 'fpix') { const v = Object.fromEntries(new FormData(f)), er = f.querySelector('.err'), chave = N.chavePix(v.tipo, v.chave); er.textContent = !chave ? 'Confira a chave. Ela não parece ser desse tipo.' : !v.nome.trim() || !v.cidade.trim() ? 'Preencha o nome e a cidade.' : ''; if (er.textContent) return; document.activeElement.blur(); try { await salvaConfig({ pix: { tipo: v.tipo, chave, nome: v.nome.trim(), cidade: v.cidade.trim() } }); toast('Chave Pix salva.'); } catch (e) { toast(erroTxt(e)); } return; }
  if (f.id === 'fnome') { const v = $('#nome').value.trim(); document.activeElement.blur(); try { await salvaConfig({ nome: v }); toast('Nome salvo.'); } catch (e) { toast(erroTxt(e)); } return; }
  const b = f.querySelector('.btn:not([type=button])'), er = f.querySelector('.err'); if (b.disabled) return; b.disabled = true; er.textContent = '';
  try { await salva[f.dataset.f](f, Object.fromEntries(new FormData(f)), f.dataset.id); fecha(); } catch (e) { er.textContent = typeof e === 'string' ? e : erroTxt(e); er.scrollIntoView({ block: 'nearest' }); } finally { b.disabled = false; }
});
const guardaSim = () => { sim = Object.fromEntries(new FormData($('#fsim'))); };
document.addEventListener('input', ev => {
  const t = ev.target; if (t.id === 'perg') { perg = t.value; return; }
  if (t.id === 'px-v') return void mostraPix(); if (/^r-/.test(t.id)) return reneg();
  if (t.id === 'busca') { busca = t.value; return pintaLista(); }
  if (t.form?.hasAttribute('data-calc')) { delete t.form.dataset.ciente; if (t.name === 'data' && N.dataOk(t.value)) t.form.primeiro.value = N.somaMeses(t.value, 1); recalcula(t.form); if (t.form.id === 'fsim') guardaSim(); }
});
document.addEventListener('change', ev => { const t = ev.target; if (t.id === 'pd-cli' || t.id === 'pd-mes') { ped[t.id === 'pd-cli' ? 'cliente' : 'mes'] = t.value; t.blur(); return desenha(); } if (t.id === 'cb-pix') return textoCobra(true); if (t.id === 'p-emp') chipsPg(); else if (t.id === 'k-cli') { $('#k-novo').hidden = t.value !== 'novo'; if (t.value === 'novo') $('#k-nome').focus(); } else if (t.matches('[data-anx]') && t.files.length) anexa(t); else if (t.id === 'fbv' && t.files[0]) { const f = t.files[0]; viraReal().then(() => { tela = 'inicio'; mostra(); restaura(f); }).catch(e => toast(erroTxt(e))); } else if (t.id === 'fback' && t.files[0]) { const f = t.files[0]; restaura(f); t.value = ''; } });

// ---------- início ----------
const avisa = () => { if (!window.onixBase?.avisos || demo) return; const m = new Map(); for (const x of abertas()) if (x.p.dias >= 0) m.set(x.p.venc, (m.get(x.p.venc) || 0) + 1); onixBase.avisos.agenda([...m].map(([data, n]) => ({ data, n }))); };
const hot = window.claude?.hot;
hot?.snapshot?.(() => ({ papo, perg, textoIA, tela, alvo, busca, filtro, sim, demo, janela, campos: janela && ['cliente', 'emprestimo', 'pagamento', 'caixa', 'nota', 'voz'].includes(janela[0]) ? [...dlg.querySelectorAll('input,select,textarea')].filter(e => e.type !== 'file').map(e => [e.id, e.value]) : null }));
async function comeca(volta = {}) {
  if (window.onixBase) { onixBase.aoImagem = () => desenha(); onixBase.aoEstado = t => { const e = $('#sinc'); if (e) e.textContent = t; }; onixBase.aoErro = e => toast(erroTxt(e)); }
  pintaOlho(); exemplos(); let pronto = false, reab = false; papo = volta.papo || []; perg = volta.perg || ''; textoIA = volta.textoIA || '';
  const reabre = () => { if (reab || $('#app').hidden) return; reab = true; if (volta.janela && jan[volta.janela[0]]) try { jan[volta.janela[0]](...volta.janela.slice(1)); volta.campos?.forEach(([i, v]) => { const e = document.getElementById(i); if (e) e.value = v; }); const c = dlg.querySelector('[data-calc]'); if (c) recalcula(c); const kn = $('#k-novo'); if (kn) kn.hidden = $('#k-cli').value !== 'novo'; } catch {} };
  const t0 = performance.now(), entra = () => { if (pronto) return desenha(); pronto = true; setTimeout(entra_, calmo() ? 0 : Math.max(0, 1150 - (performance.now() - t0))); };
  const entra_ = () => { if (telas[volta.tela]) { ({ tela, alvo, busca = '', filtro = 'todos', sim } = volta); } config.pin ? tranca() : col && !config.real && volta.demo === undefined ? boasVindas() : (mostra(), reabre()); if (window.onixBase) history.replaceState({ tela, alvo }, ''); };
  const lento = setTimeout(() => { if (!pronto) $('#pinbox').innerHTML = '<p class="pt">Ainda buscando seus dados. Confira a internet.</p>'; }, 10000);
  const usa = window.claude?.use ? n => claude.use(n) : window.onixBase ? n => onixBase.use(n) : null;
  if (!usa) { clearTimeout(lento); motivo = 'Exemplo com clientes inventados. Abra no Claude para salvar os seus.'; return entra(); }
  const [db, user, a, d, ia] = await Promise.all(['db', 'user', 'assets', 'downloads', 'sample'].map(n => usa(n).catch(() => null)));
  assets = a; downloads = d; sample = ia; const uid = db && await user?.id?.();
  if (!uid) { clearTimeout(lento); motivo = 'Exemplo com clientes inventados. Entre na sua conta do Claude para salvar os seus.'; return entra(); }
  col = db.collection('data/users/' + uid);
  col.onSnapshot(s => {
    real_ = new Map(s.docs.map(x => [x.id, { ...x.data(), id: x.id }]));
    const c = real_.get('config');
    if (!pronto && s.metadata.fromCache && !c) return; // espera a resposta certa antes de decidir PIN e exemplos
    config = c ? { ...c } : {}; delete config.id; clearTimeout(lento); motivo = ''; avisa();
    if (!pronto) { demo = volta.demo ?? !config.real; setTimeout(vencida, 5000); }
    entra();
  }, e => { clearTimeout(lento); motivo = 'Sem conexão com os seus dados. Recarregue a página antes de lançar algo.'; if (!pronto) $('#pinbox').innerHTML = '<p class="pt">Não consegui abrir seus dados. Recarregue a página.</p>'; else pintaAviso(); });
}
hot?.ready ? hot.ready(d => comeca(d || {})) : comeca(hot?.data ?? {});
}
