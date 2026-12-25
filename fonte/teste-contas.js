const N=require('./nucleo.js'),a=require('assert');
a.equal(N.lerDinheiro('1.234,56'),123456);a.equal(N.lerDinheiro('1500'),150000);a.equal(N.lerDinheiro('R$ 1.500'),150000);a.equal(N.lerDinheiro('12.5'),1250);a(isNaN(N.lerDinheiro('abc')));a(isNaN(N.lerTaxa('1.2.3')));a(N.lerTaxa('-5')<0);
{const c=N.calcular({valor:100000,taxa:15,modo:'total',n:1,freq:'mensal',data:'2026-12-22',primeiro:'2027-01-22'});a.equal(c.juros,15000);a.equal(c.total,115000);const z=N.calcular({valor:100000,taxa:0,modo:'total',n:1,freq:'mensal',data:'2026-12-22',primeiro:'2027-01-22'});a.equal(z.juros,0);a.equal(z.total,100000);const cem=N.calcular({valor:100000,taxa:100,modo:'total',n:1,freq:'mensal',data:'2026-12-22',primeiro:'2027-01-22'});a.equal(cem.juros,100000);a.equal(cem.total,200000);a(cem.passou)}
a.equal(N.somaMeses('2027-01-31',1),'2027-02-28');a.equal(N.somaMeses('2026-12-22',1),'2027-01-22');a.equal(N.somaMeses('2026-11-30',3),'2027-02-28');
let c=N.calcular({valor:100000,taxa:0,modo:'total',n:3,freq:'mensal',data:'2026-12-22',primeiro:'2027-01-22'});
a.deepEqual(c.parcelas.map(p=>p.valor),[33333,33333,33334]);a(!c.passou);
for(const m of['total','mes'])for(const n of[1,2,6,12,24])for(const f of['mensal','semanal','quinzenal']){
 const b={valor:123457,modo:m,n,freq:f,data:'2026-12-22',primeiro:N.somaMeses('2026-12-22',1)};
 const x=N.calcular({...b,taxa:0});a(!N.calcular({...b,taxa:x.maxTaxa}).passou,'max '+[m,n,f]);a(N.calcular({...b,taxa:x.maxTaxa+.03}).passou,'acima '+[m,n,f]);
 a.equal(x.parcelas.reduce((s,p)=>s+p.valor,0),123457);a(N.calcular({...b,taxa:20}).passou);if(n<12)a(N.calcular({...b,taxa:30}).passou)
 const y=N.calcular({...b,taxa:x.maxTaxa});a(y.efetiva<=N.TETO_MES+1e-4)}
c=N.calcular({valor:100000,taxa:0,modo:'total',n:1,freq:'mensal',data:'2026-12-22',primeiro:'2027-12-22'});console.log('teto 12m unico',c.maxTaxa,'teto mes',N.TETO_MES);
for(const n of[1,3,6,12]){c=N.calcular({valor:100000,taxa:0,modo:'total',n,freq:'mensal',data:'2026-12-22',primeiro:'2027-01-22'});console.log(n+'x teto total',c.maxTaxa)}
const e={valor:100000,parcelas:[{venc:'2026-11-10',valor:35000},{venc:'2026-12-22',valor:35000},{venc:'2027-01-10',valor:35000}],pagamentos:[{valor:20050,data:'2026-12-01'}]};
let s=N.situacao(e,'2026-12-22');a.equal(s.atraso,14950);a.equal(s.parcelas[1].estado,'hoje');a.equal(s.resta,84950);
let r=N.resumo([e],[{tipo:'entrada',valor:500000},{tipo:'saida',valor:10000}],'2026-12-22');a.equal(r.caixa,490000-100000+20050);a.equal(r.mes,20050);a.equal(r.total,r.caixa+r.emprestado);
e.pagamentos.push({valor:84950,data:'2026-12-22'});s=N.situacao(e,'2026-12-22');a.equal(s.estado,'quitado');a.equal(s.principal,0);
r=N.resumo([e],[],'2026-12-22');a.equal(r.total,5000);
console.log('contas ok');
{const c=N.calcular({valor:100000,taxa:0,modo:'total',n:3,freq:'mensal',data:'2026-12-22',primeiro:'2027-01-22',extra:2900}),e={valor:100000,juros:2900,data:'2026-12-22',parcelas:c.parcelas,pagamentos:[]};
let q=N.quitacao(e,'2026-12-22');a(Math.abs(q.valor-100000)<=1,'no dia '+q.valor);a.equal(q.valor+q.desconto,102900);
q=N.quitacao(e,'2027-03-22');a.equal(q.desconto,0);q=N.quitacao(e,'2027-02-01');a(q.desconto>0&&q.desconto<2900);console.log('quitar 01/02',q);
e.pagamentos=[{valor:q.valor,desconto:q.desconto,data:'2027-02-01'}];let s=N.situacao(e,'2027-02-01');a.equal(s.estado,'quitado');a.equal(N.resumo([e],[],'2027-02-01').caixa,q.valor-100000);
a.equal(N.etiqueta([e],'2027-02-01'),'costuma');e.pagamentos=[];a.equal(N.etiqueta([e],'2027-01-10'),'nova');a.equal(N.etiqueta([e],'2027-01-23'),'atraso');
e.pagamentos=[{valor:c.parcelas[0].valor,data:'2027-01-22'}];a.equal(N.etiqueta([e],'2027-01-23'),'emdia');
let p=N.previsao([e],'2027-01-23');a.equal(p.d30,c.parcelas[1].valor);a.equal(p.d60,68600);const m=N.meses([e],6,'2027-01-31');a.deepEqual(m.map(x=>x.mes),['2026-08','2026-09','2026-10','2026-11','2026-12','2027-01']);a.equal(m[4].emprestado,100000);console.log('v2 ok')}
