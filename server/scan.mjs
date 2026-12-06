// Runs on GitHub Actions every ~5 min. Reuses the exact engine from index.html, then pushes new signals to ntfy.
import fs from 'fs';
const {calc,latest}=new Function(fs.readFileSync(new URL('../index.html',import.meta.url),'utf8').split('//ENGINE')[1].split('//END')[0]+';return{calc,latest}')();
const E=process.env,TOPIC=E.NTFY_TOPIC,OFF=+E.PRICE_OFFSET||0,SF=E.STATE_FILE||'state.json';
if(!TOPIC){console.error('NTFY_TOPIC secret is missing');process.exit(1)}
const ALERT=(E.ALERT_TFS||'M15,M30,H1').split(',').map(s=>s.trim());
const TF={M5:[5,'5m'],M15:[15,'15m'],M30:[30,'30m'],H1:[60,'1h'],H4:[240,'4h']},HT={M5:'H1',M15:'H1',M30:'H4',H1:'H4',H4:'H4'};
async function get(m,iv){
 for(const b of ['data-api.binance.vision','api.binance.com']){try{const r=await fetch(`https://${b}/api/v3/klines?symbol=PAXGUSDT&interval=${iv}&limit=500`);if(r.ok)return(await r.json()).map(k=>({t:k[0],o:+k[1],h:+k[2],l:+k[3],c:+k[4]}))}catch{}}
 try{const r=await fetch(`https://api.kraken.com/0/public/OHLC?pair=PAXGUSD&interval=${m}`),j=await r.json(),a=j.result[Object.keys(j.result).find(k=>k!=='last')];return a.slice(-500).map(k=>({t:k[0]*1000,o:+k[1],h:+k[2],l:+k[3],c:+k[4]}))}catch{}
 throw new Error('no candle data for '+iv)}
const S={};await Promise.all([...new Set(ALERT.flatMap(t=>[t,HT[t]]))].map(async t=>S[t]=calc(await get(...TF[t]))));
let st={};try{st=JSON.parse(fs.readFileSync(SF,'utf8'))}catch{}
const f=n=>n.toFixed(2);let sent=0;
for(const t of ALERT){const s=S[t],g=latest(s);if(!g||g.age>1)continue;const H=S[HT[t]],hb=H.t[H.c.length-2];if(hb===-g.d)continue;
 const key=`${t}|${s.c[g.i].t}|${g.d}`;if(st[key])continue;
 const n=s.c.length-1,e=s.c[n].c+OFF,r=1.5*s.a[n-1],lab=(g.d>0?'BUY':'SELL')+(g.s>=6&&hb===g.d?'+':''),L=x=>f(e+g.d*x*r);
 const body=`Entry ${f(e)}  SL ${L(-1)}\nTP1 ${L(1)}  TP2 ${L(2)}  TP3 ${L(3)}\nScore ${g.s}/6 | ${g.age?'1 candle ago':'latest closed candle'} | ${HT[t]} trend ${hb===g.d?'agrees':'neutral'}${OFF?'':' | proxy price'}`;
 const res=await fetch('https://ntfy.sh/'+TOPIC,{method:'POST',headers:{Title:`KATANA ${t} ${lab}`,Priority:'high',Tags:g.d>0?'green_circle':'red_circle'},body});
 if(res.ok){st[key]=Date.now();sent++}else console.error('ntfy failed',res.status)}
const keep=Object.keys(st).sort((a,b)=>st[a]-st[b]).slice(-60);fs.writeFileSync(SF,JSON.stringify(Object.fromEntries(keep.map(k=>[k,st[k]]))));
console.log('signals sent:',sent);
