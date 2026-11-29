const fs=require('node:fs'),path=require('node:path');
const {parse,build,predict,codes}=require('./maru_history_model.cjs');
const dir='maru-history',source='https://raw.githubusercontent.com/openfootball/football.json/master/';
const read=(p,fallback)=>{try{return JSON.parse(fs.readFileSync(path.join(dir,p),'utf8'))}catch{return fallback}};
const write=(p,v)=>{let target=path.join(dir,p);fs.writeFileSync(target+'.tmp',JSON.stringify(v));fs.renameSync(target+'.tmp',target)};
(async()=>{
 fs.mkdirSync(dir,{recursive:true});
 const today=new Date().toISOString().slice(0,10),now=new Date().toISOString(),y=Number(today.slice(0,4))-(Number(today.slice(5,7))<7?1:0);
 const seasons=[y-2,y-1,y].map(v=>v+'-'+String((v+1)%100).padStart(2,'0'));
 const old=read('records.json',{rows:[]}),rows=[...old.rows],sources=[],fixtures=[];
 for(const season of seasons)for(const league of codes){
  const url=source+season+'/'+league+'.json';
  try{const res=await fetch(url,{signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error('HTTP '+res.status);const data=await res.json();if(!Array.isArray(data.matches))throw Error('bad schema');
   const batch=parse(data,season,league,today);if(!batch.length)throw Error('no completed matches');rows.push(...batch);
   sources.push({season,league,rows:batch.length,last:batch.map(r=>r.date).sort().at(-1),state:'ok'});
   if(season===seasons.at(-1))for(const x of data.matches){if(/^\d{4}-\d{2}-\d{2}$/.test(x.date)&&x.date>today&&x.date<=new Date(Date.parse(today)+7*86400000).toISOString().slice(0,10)&&typeof x.team1==='string'&&typeof x.team2==='string'&&x.score==null)fixtures.push({league,date:x.date,home:x.team1,away:x.team2})}
  }catch(e){sources.push({season,league,state:'error',error:String(e.message).slice(0,150)})}
 }
 const b=build(rows,today);if(!b.records)throw Error('no usable history');
 const {rows:records,evaluatedRows,...summary}=b;summary.sources=sources;summary.updated=now;
 const forecasts=[];
 for(const f of fixtures){const status=sources.find(s=>s.season===seasons.at(-1)&&s.league===f.league);if(!status||status.state!=='ok'||Date.parse(today)-Date.parse(status.last)>14*86400000)continue;
 const hist=records.filter(r=>r.league===f.league&&r.date<today);const m=predict(hist,f.home,f.away);
 if(m)forecasts.push({...f,model:m,generatedAt:now,trainingLast:hist.at(-1)?.date,trainingGames:hist.length,version:b.version})}
 const prior=read('forecast-log.json',{rows:[]}).rows,log=new Map(prior.map(r=>[[r.league,r.date,r.home,r.away,r.generatedAt.slice(0,10)].join('|'),r]));
 for(const f of forecasts){let key=[f.league,f.date,f.home,f.away,f.generatedAt.slice(0,10)].join('|');if(!log.has(key))log.set(key,f)}
 const actual=new Map(records.map(r=>[[r.league,r.date,r.home,r.away].join('|'),r]));
 const settled=[...log.values()].map(f=>{let r=actual.get([f.league,f.date,f.home,f.away].join('|'));return r?{...f,actual:r.h>r.a?0:r.h===r.a?1:2,actualScore:[r.h,r.a]}:f});
 write('records.json',{source:b.source,license:b.license,rows:records});write('backtest.json',{method:b.method,rows:evaluatedRows});
 write('forecasts.json',{updated:now,state:forecasts.length?'ok':'no_fresh_verified_fixtures',rows:forecasts});write('forecast-log.json',{rows:settled});summary.forecasts=forecasts.length;write('summary.json',summary);console.log(JSON.stringify(summary));
})().catch(e=>{console.error(e);process.exitCode=1});
