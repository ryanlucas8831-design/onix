// Ônix: contas. Todo dinheiro é guardado em centavos inteiros.
const Nucleo = (() => {
  // Taxa legal: soma das taxas mensais de dez/2025 a nov/2026 (série 29543 do Banco Central), em juros simples.
  const TAXA_LEGAL_12M = 0.08842919;
  const TETO_MES = TAXA_LEGAL_12M / 12 * 2; // Lei da Usura: até o dobro da taxa legal
  const REF_TETO = 'dez/2025 a nov/2026';

  const MES = 365 / 12;
  const p2 = n => String(n).padStart(2, '0');
  const iso = d => d.getFullYear() + '-' + p2(d.getMonth() + 1) + '-' + p2(d.getDate());
  const hoje = () => iso(new Date());
  const partes = s => s.split('-').map(Number);
  const dias = (a, b) => { const [y, m, d] = partes(a), [Y, M, D] = partes(b); return Math.round((Date.UTC(Y, M - 1, D) - Date.UTC(y, m - 1, d)) / 864e5); };
  const somaDias = (s, n) => { const [y, m, d] = partes(s); return iso(new Date(y, m - 1, d + n)); };
  const somaMeses = (s, n) => { const [y, m, d] = partes(s), ult = new Date(y, m + n, 0).getDate(); return iso(new Date(y, m - 1 + n, Math.min(d, ult))); };
  const dataBR = s => s ? s.split('-').reverse().join('/') : '';
  const dataOk = s => /^\d{4}-\d\d-\d\d$/.test(s || '') && iso(new Date(...partes(s).map((v, i) => i === 1 ? v - 1 : v))) === s;

  // "1.234,56", "1234.56", "R$ 1.500" -> centavos (NaN se não for número)
  function lerNumero(t) {
    let s = String(t ?? '').replace(/[R$%\s]/g, '');
    if (!s || !/^[\d.,]+$/.test(s)) return NaN;
    if (s.includes(',')) s = s.replace(/\./g, '').replace(',', '.');
    else if (/^\d{1,3}(\.\d{3})+$/.test(s)) s = s.replace(/\./g, '');
    return Number(s);
  }
  const lerDinheiro = t => Math.round(lerNumero(t) * 100);
  const lerTaxa = t => { const s = String(t ?? '').trim(); return s === '' ? 0 : Number(s.replace('%', '').trim().replace(',', '.')); };
  const real = c => (c < 0 ? '-' : '') + 'R$ ' + (Math.abs(c) / 100).toLocaleString('pt-BR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const pct = (x, n = 2) => (x * 100).toLocaleString('pt-BR', { maximumFractionDigits: n }) + '%';

  function vencimentos(primeiro, n, freq) {
    return Array.from({ length: n }, (_, i) => freq === 'mensal' ? somaMeses(primeiro, i) : somaDias(primeiro, i * (freq === 'semanal' ? 7 : 15)));
  }
  function dividir(total, n) { const b = Math.floor(total / n), r = total - b * n; return Array.from({ length: n }, (_, i) => b + (i >= n - r ? 1 : 0)); }
  const vp = (ps, data, r) => ps.reduce((s, p) => s + p.valor / (1 + r * dias(data, p.venc) / MES), 0);

  // Taxa mensal, em juros simples, que faz as parcelas valerem hoje o que foi emprestado.
  function taxaEfetiva(ps, data, valor) {
    if (ps.reduce((s, p) => s + p.valor, 0) <= valor || dias(data, ps.at(-1).venc) <= 0) return 0;
    let a = 0, b = 100; for (let i = 0; i < 80; i++) { const x = (a + b) / 2; vp(ps, data, x) > valor ? a = x : b = x; } return a;
  }

  // modo: 'total' (% sobre o valor emprestado) ou 'mes' (% ao mês sobre o valor emprestado, juros simples)
  function calcular({ valor, taxa, modo, n, freq, data, primeiro, extra }) {
    const vs = vencimentos(primeiro, n, freq), fim = vs[n - 1];
    const meses = freq === 'mensal' && primeiro === somaMeses(data, 1) ? n : dias(data, fim) / MES;
    const juros = extra ?? Math.round(valor * taxa / 100 * (modo === 'mes' ? meses : 1));
    const montar = j => dividir(valor + j, n).map((v, i) => ({ venc: vs[i], valor: v }));
    const parcelas = montar(juros);
    // Teto: o valor das parcelas, trazido para hoje na taxa máxima, não pode passar do que foi emprestado.
    const soma = vs.reduce((s, v) => s + 1 / (1 + TETO_MES * dias(data, v) / MES), 0);
    let maxJuros = Math.max(0, Math.floor(valor * n / soma) - valor);
    while (maxJuros > 0 && vp(montar(maxJuros), data, TETO_MES) > valor) maxJuros--;
    const base = valor / 100 * (modo === 'mes' ? meses : 1);
    const maxTaxa = Math.floor(maxJuros / base * 100) / 100 || 0;
    const efetiva = taxaEfetiva(parcelas, data, valor);
    return { juros, total: valor + juros, parcelas, maxJuros, maxTaxa, efetiva, passou: juros > maxJuros };
  }

  // Pagamentos quitam sempre a parcela mais antiga primeiro.
  function situacao(e, hj = hoje()) {
    const pago = (e.pagamentos || []).reduce((s, p) => s + p.valor, 0), total = e.parcelas.reduce((s, p) => s + p.valor, 0), desconto = (e.pagamentos || []).reduce((s, p) => s + (p.desconto || 0), 0);
    let sobra = pago + desconto;
    const parcelas = e.parcelas.map((p, i) => {
      const q = Math.min(sobra, p.valor); sobra -= q;
      const falta = p.valor - q, d = dias(hj, p.venc);
      return { i, venc: p.venc, valor: p.valor, pago: q, falta, dias: d, estado: !falta ? 'paga' : d < 0 ? 'atrasada' : d === 0 ? 'hoje' : q ? 'parcial' : 'aberta' };
    });
    const resta = total - pago - desconto, atraso = parcelas.reduce((s, p) => s + (p.estado === 'atrasada' ? p.falta : 0), 0);
    return { pago, desconto, total, resta, atraso, parcelas, principal: total ? Math.round(e.valor * resta / total) : 0, proxima: parcelas.find(p => p.falta > 0) || null, estado: resta <= 0 ? 'quitado' : atraso ? 'atrasado' : 'em dia' };
  }

  // Quitar antes: os juros das parcelas que ainda não venceram são descontados pelo tempo que falta.
  function quitacao(e, hj = hoje()) {
    const s = situacao(e, hj), t = taxaEfetiva(e.parcelas, e.data, e.valor);
    const valor = Math.min(s.resta, Math.round(s.parcelas.reduce((x, p) => x + (p.dias > 0 ? p.falta / (1 + t * p.dias / MES) : p.falta), 0)));
    return { valor, desconto: s.resta - valor, resta: s.resta };
  }

  // Renegociar: o que já foi pago fica como está, e o que falta vira parcelas novas. A dívida não aumenta.
  function renegociar(e, { n, freq, primeiro }, hj = hoje()) {
    const s = situacao(e, hj), vs = vencimentos(primeiro, n, freq), novas = dividir(s.resta, n).map((valor, i) => ({ venc: vs[i], valor }));
    const parcelas = [...s.parcelas.filter(p => p.pago).map(p => ({ venc: p.venc, valor: p.pago })), ...novas];
    return { novas, parcelas, passou: e.juros > 0 && vp(parcelas, e.data, TETO_MES) > e.valor };
  }

  // Pix copia e cola (padrão BR Code do Banco Central).
  const tlv = (id, v) => id + String(v.length).padStart(2, '0') + v;
  function crc16(t) { let c = 0xFFFF; for (let i = 0; i < t.length; i++) { c ^= t.charCodeAt(i) << 8; for (let k = 0; k < 8; k++) c = c & 0x8000 ? (c << 1 ^ 0x1021) & 0xFFFF : c << 1 & 0xFFFF; } return c.toString(16).toUpperCase().padStart(4, '0'); }
  const simples = (t, max) => String(t || '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^A-Za-z0-9 .-]/g, '').replace(/\s+/g, ' ').trim().slice(0, max).trim();
  const dv = (d, p) => { const r = d.reduce((s, x, i) => s + x * p[i], 0) % 11; return r < 2 ? 0 : 11 - r; };
  function chavePix(tipo, v) { // devolve a chave pronta ou '' se não for válida
    v = String(v || '').trim();
    if (tipo === 'cpf') { const d = [...v.replace(/\D/g, '')].map(Number); return d.length === 11 && !d.every(x => x === d[0]) && dv(d.slice(0, 9), [10, 9, 8, 7, 6, 5, 4, 3, 2]) === d[9] && dv(d.slice(0, 10), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]) === d[10] ? d.join('') : ''; }
    if (tipo === 'cnpj') { const t = v.replace(/[^0-9A-Za-z]/g, '').toUpperCase(); if (!/^[0-9A-Z]{12}\d\d$/.test(t) || /^(.)\1+$/.test(t)) return ''; const d = [...t].map(c => c.charCodeAt(0) - 48), p = [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]; return dv(d.slice(0, 12), p.slice(1)) === d[12] && dv(d.slice(0, 13), p) === d[13] ? t : ''; }
    if (tipo === 'celular') { let d = v.replace(/\D/g, ''); if (d.length === 13 && d.startsWith('55')) d = d.slice(2); return /^[1-9]\d9\d{8}$/.test(d) ? '+55' + d : ''; }
    if (tipo === 'email') return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) && v.length <= 77 ? v.toLowerCase() : '';
    return /^[0-9a-f]{8}-([0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(v) ? v.toLowerCase() : '';
  }
  function pix({ chave, nome, cidade, valor }) {
    const t = '000201' + tlv('26', tlv('00', 'br.gov.bcb.pix') + tlv('01', chave)) + '520400005303986' + tlv('54', (valor / 100).toFixed(2)) + '5802BR' + tlv('59', simples(nome, 25) || 'RECEBEDOR') + tlv('60', simples(cidade, 15) || 'BRASIL') + tlv('62', tlv('05', '***')) + '6304';
    return t + crc16(t);
  }

  // Etiqueta: compara o dia em que cada parcela ficou paga com o vencimento.
  function etiqueta(emps, hj = hoje()) {
    let avaliadas = 0, tarde = 0, devendo = false;
    for (const e of emps) {
      const ps = [...(e.pagamentos || [])].sort((a, b) => a.data.localeCompare(b.data)); let ate = 0;
      for (const p of e.parcelas) {
        ate += p.valor; let soma = 0; const q = ps.find(x => (soma += x.valor + (x.desconto || 0)) >= ate);
        if (q) { avaliadas++; if (q.data > p.venc) tarde++; } else if (p.venc < hj) { avaliadas++; tarde++; devendo = true; }
      }
    }
    return devendo ? 'atraso' : !avaliadas ? 'nova' : tarde / avaliadas > .25 ? 'costuma' : 'emdia';
  }

  function previsao(emps, hj = hoje()) {
    const f = { atrasado: 0, d30: 0, d60: 0, d90: 0 };
    for (const e of emps) for (const p of situacao(e, hj).parcelas) if (p.falta) { if (p.dias < 0) f.atrasado += p.falta; else { if (p.dias <= 30) f.d30 += p.falta; if (p.dias <= 60) f.d60 += p.falta; if (p.dias <= 90) f.d90 += p.falta; } }
    return f;
  }
  function meses(emps, qt = 6, hj = hoje()) {
    return Array.from({ length: qt }, (_, i) => somaMeses(hj.slice(0, 7) + '-01', i - qt + 1).slice(0, 7)).map(mes => ({ mes, emprestado: emps.reduce((s, e) => s + (e.data.slice(0, 7) === mes ? e.valor : 0), 0), recebido: emps.reduce((s, e) => s + (e.pagamentos || []).reduce((x, p) => x + (p.data.slice(0, 7) === mes ? p.valor : 0), 0), 0) }));
  }

  function resumo(emps, caixa, hj = hoje()) {
    const r = { caixa: 0, emprestado: 0, receber: 0, mes: 0, recebido: 0, atraso: 0, principalAtraso: 0 };
    for (const c of caixa) r.caixa += c.tipo === 'entrada' ? c.valor : -c.valor;
    for (const e of emps) {
      const s = situacao(e, hj);
      r.caixa += s.pago - e.valor; r.emprestado += s.principal; r.receber += s.resta; r.recebido += s.pago; r.atraso += s.atraso;
      if (s.atraso) r.principalAtraso += Math.round(e.valor * s.atraso / s.total);
      for (const p of e.pagamentos || []) if (p.data.slice(0, 7) === hj.slice(0, 7)) r.mes += p.valor;
    }
    r.total = r.caixa + r.emprestado;
    return r;
  }
  return { TETO_MES, REF_TETO, hoje, dias, somaDias, somaMeses, dataBR, dataOk, lerNumero, lerDinheiro, lerTaxa, real, pct, calcular, situacao, resumo, quitacao, renegociar, chavePix, pix, etiqueta, previsao, meses };
})();
if (typeof module !== 'undefined') module.exports = Nucleo;
