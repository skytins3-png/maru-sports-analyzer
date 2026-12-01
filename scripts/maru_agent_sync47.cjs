const fs=require('node:fs'),path=require('node:path');const m=require('./maru_agent47.cjs');
const dir='maru-agents',root='maru-toto-public-cache';fs.mkdirSync(dir,{recursive:true});
const read=(p,f)=>{try{return JSON.parse(fs.readFileSync(p,'utf8'))}catch{return f}};
const write=(p,v)=>{fs.writeFileSync(p+'.tmp',JSON.stringify(v,null,2));fs.renameSync(p+'.tmp',p)};
const now=Date.now(),today=new Date(now+9*3600000).toISOString().slice(0,10),api=m.engine(fs.readFileSync('maru-toto-webapp/index.html','utf8')),start=api.monthStart38(today,3);
const season=d=>{let y=+d.slice(0,4)-(+d.slice(5,7)<7?1:0);return String(y%100).padStart(2,'0')+String((y+1)%100).padStart(2,'0')};
const history={};for(const league of m.codes){let a=[];for(const y of new Set([season(start),season(today)])){try{a.push(...api.importCSV(fs.readFileSync(path.join(root,y,league+'.csv'),'utf8')).records)}catch{}}history[league]=api.rolling38([...new Map(a.map(r=>[[r.date,r.home,r.away].join('|'),r])).values()],today,3);api.history[league]=history[league]}
const report=m.train(api,history,today);if(!report.records)throw Error('No valid records');
const feed=read(path.join(root,'feed33.json'),{}),prior=read(path.join(dir,'ledger.json'),{rows:[]}),live=m.reconcile(api,history,feed,prior.rows,report,now);
const output={...report,updated:new Date(now).toISOString(),live:{...live,ledger:undefined},sourcesPolicy:'Existing personal-use cache only; no new restricted source scraping'};
write(path.join(dir,'report.json'),output);write(path.join(dir,'ledger.json'),{rows:live.ledger});
let journal=read(path.join(dir,'decisions.json'),{rows:[]});journal.rows=journal.rows.filter(x=>x.today!==today&&x.today>=start);journal.rows.push({today,choice:report.choice,decision:report.decision,selected:report.selected,baseline:report.baseline,live:output.live,updated:output.updated});write(path.join(dir,'decisions.json'),journal);
console.log(JSON.stringify({records:report.records,choice:report.choiceName,fit:report.fitCount,holdout:report.holdoutCount,live:output.live}));
