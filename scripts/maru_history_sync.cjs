const fs=require('node:fs'),path=require('node:path');
const dir='maru-history',root='maru-toto-public-cache';
const html=fs.readFileSync('maru-toto-webapp/index.html','utf8');
function section(a,b){let i=html.indexOf(a),j=html.indexOf(b,i);if(i<0||j<0)throw Error('missing app model');return html.slice(i,j)}
const pre="const norm=p=>{let z=p.reduce((a,b)=>a+b,0);return p.map(v=>v/z)};const actual=r=>r.hg>r.ag?0:r.hg===r.ag?1:2;";
const api=new Function(pre+section('const clamp=(x,a,b)','function backtest(rs,warm)')+section('function csvRows(s)','const current=')+section('function monthStart38(','function resolve(h,a,cut)')+';return {importCSV,patterns38,rolling38,monthStart38}')();
const today=new Date(Date.now()+9*3600000).toISOString().slice(0,10),start=api.monthStart38(today,3),now=new Date().toISOString();
const codes=['E0','SP1','D1','I1','F1'];
const sy=d=>Number(d.slice(0,4))-(Number(d.slice(5,7))<7?1:0);
const seasons=[...new Set([sy(start),sy(today)])].map(y=>String(y%100).padStart(2,'0')+String((y+1)%100).padStart(2,'0'));
const write=(p,v)=>{let f=path.join(dir,p);fs.writeFileSync(f+'.tmp',JSON.stringify(v));fs.renameSync(f+'.tmp',f)};
fs.mkdirSync(dir,{recursive:true});
let summary={},evaluatedRows=[],total=0,counts=[0,0,0],sources=[];
for(const league of codes){
 let raw=[];
 for(const season of seasons){const file=path.join(root,season,league+'.csv');try{raw.push(...api.importCSV(fs.readFileSync(file,'utf8')).records);sources.push({league,season,state:'ok'})}catch(e){sources.push({league,season,state:'unavailable'})}}
 const rs=api.rolling38([...new Map(raw.map(r=>[[r.date,r.home,r.away].join('|'),r])).values()],today,3);let n=0,correct=0,brier=0;const c=[1,2,3].map(m=>api.rolling38(rs,today,m).length);c.forEach((v,i)=>counts[i]+=v);total+=rs.length;
 for(const g of rs){const m=api.patterns38(rs,g.home,g.away,g.date);if(!m)continue;const actual=g.hg>g.ag?0:g.hg===g.ag?1:2,p=m.p,hit=p.indexOf(Math.max(...p))===actual;n++;correct+=+hit;brier+=p.reduce((a,v,i)=>a+(v-+(i===actual))**2,0);evaluatedRows.push({league,date:g.date,home:g.home,away:g.away,p:p.map(v=>+v.toFixed(5)),actual,correct:hit,model:m.source});}
 summary[league]={records:rs.length,counts:c,first:rs[0]?.date,last:rs.at(-1)?.date,evaluated:n,correct,accuracy:n?correct/n:null,brier:n?brier/n:null};
}
if(!total)throw Error('no rolling source records');
const out={version:'maru-rolling-38',source:'Existing Football-Data personal-use cache; derived model statistics',cut:today,start,updated:now,method:'1/2/3 calendar month rolling ensemble, date strictly before prediction, weights .5/.3/.2, renormalized for available windows',counts,summary,records:total,evaluated:evaluatedRows.length,correct:evaluatedRows.filter(r=>r.correct).length,sources};
write('summary.json',out);write('backtest.json',{method:out.method,start,cut:today,rows:evaluatedRows});
// Keep only current three-month CC0 source archive; do not copy additional third-party raw data.
try{let existing=JSON.parse(fs.readFileSync(path.join(dir,'records.json'),'utf8'));existing.rows=existing.rows.filter(r=>r.date>=start&&r.date<today);write('records.json',existing)}catch{}
write('forecasts.json',{state:'live_app_model_separate',updated:now,rows:[]});
try{let log=JSON.parse(fs.readFileSync(path.join(dir,'forecast-log.json'),'utf8'));log.rows=log.rows.filter(r=>r.date>=start);write('forecast-log.json',log)}catch{}
console.log(JSON.stringify(out));
