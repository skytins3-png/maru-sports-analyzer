const fs=require('node:fs'),path=require('node:path');const m=require('./maru_agent47.cjs');
const dir='maru-agents';fs.mkdirSync(dir,{recursive:true});const now=Date.now(),today=new Date(now+9*3600000).toISOString().slice(0,10);
const app=m.engine(fs.readFileSync('maru-toto-webapp/index.html','utf8')),start=app.monthStart38(today,3);
const pairs={E0:'en.1',SP1:'es.1',D1:'de.1',I1:'it.1',F1:'fr.1'};
const season=d=>{let y=+d.slice(0,4)-(+d.slice(5,7)<7?1:0);return y+'-'+String((y+1)%100).padStart(2,'0')};
function write(file,v){let p=path.join(dir,file);fs.writeFileSync(p+'.tmp',JSON.stringify(v,null,2));fs.renameSync(p+'.tmp',p)}
(async()=>{
let rows=[],checks=[];let old=[];try{old=JSON.parse(fs.readFileSync(path.join(dir,'cc0-results.json'),'utf8')).rows||[]}catch{}
for(const [league,code] of Object.entries(pairs))for(const y of new Set([season(start),season(today)])){
 const url='https://raw.githubusercontent.com/openfootball/football.json/master/'+y+'/'+code+'.json';
 try{const res=await fetch(url,{signal:AbortSignal.timeout(20000)});if(!res.ok)throw Error('HTTP '+res.status);let data=await res.json();if(!Array.isArray(data.matches))throw Error('schema');
 const found=data.matches.filter(v=>typeof v.team1==='string'&&typeof v.team2==='string'&&v.team1!==v.team2&&/^\d{4}-\d{2}-\d{2}$/.test(v.date)&&v.date>=start&&v.date<today).flatMap(v=>{let s=v.score?.ft||v.score;return Array.isArray(s)&&s.length===2&&s.every(n=>Number.isInteger(n)&&n>=0&&n<=40)?[{league,date:v.date,home:v.team1,away:v.team2,hg:s[0],ag:s[1]}]:[]});
 rows.push(...found);let last=found.map(r=>r.date).sort().at(-1)||null;let age=last?(Date.parse(today)-Date.parse(last))/86400000:null;
 checks.push({league,season:y,state:age===null?'empty':age>14?'stale':'recent',rows:found.length,last,ageDays:age,url});
 }catch(e){checks.push({league,season:y,state:'error',error:String(e.message).slice(0,120),url})}
}
const by=new Map();for(const r of [...old,...rows])if(r.date>=start&&r.date<today)by.set([r.league,r.date,r.home,r.away].join('|'),r);
const records=[...by.values()].sort((a,b)=>a.date.localeCompare(b.date));
write('cc0-results.json',{source:'https://github.com/openfootball/football.json',license:'CC0-1.0',start,today,rows:records});
write('source-check.json',{updated:new Date(now).toISOString(),start,today,records:records.length,checks,policy:'Do not merge stale or unmatched sources into current forecast. Other sites require permission.'});
console.log(JSON.stringify({records:records.length,checks}));
})().catch(e=>{console.error(e);process.exitCode=1});
