// MARU historical football model - openfootball CC0.
const codes=['en.1','es.1','de.1','it.1','fr.1'];
const version='maru-history-1';
function parse(data,season,league,cut){
 const out=[];for(const x of data.matches||[]){
 const s=Array.isArray(x.score)?x.score:x.score?.ft;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(x.date)||typeof x.team1!=='string'||typeof x.team2!=='string'||x.team1===x.team2)continue;
 const valid=Array.isArray(s)&&s.length===2&&s.every(v=>Number.isInteger(v)&&v>=0&&v<=40);
 if(valid&&x.date<cut)out.push({season,league,date:x.date,home:x.team1,away:x.team2,h:s[0],a:s[1]});
 }return out;
}
function predict(hist,h,a){
 if(hist.length<30)return null;
 const recent=hist.slice(-380);
 const avgH=recent.reduce((s,r)=>s+r.h,0)/recent.length,avgA=recent.reduce((s,r)=>s+r.a,0)/recent.length;
 const home=hist.filter(r=>r.home===h).slice(-12),away=hist.filter(r=>r.away===a).slice(-12);
 if(home.length<5||away.length<5)return null;
 const mean=(rows,k,prior)=>(rows.reduce((s,r)=>s+r[k],0)+5*prior)/(rows.length+5);
 const lh=Math.max(.15,Math.min(5,mean(home,'h',avgH)*mean(away,'h',avgH)/Math.max(.2,avgH)));
 const la=Math.max(.15,Math.min(5,mean(away,'a',avgA)*mean(home,'a',avgA)/Math.max(.2,avgA)));
 function dist(l){let p=[Math.exp(-l)];for(let i=1;i<18;i++)p.push(p[i-1]*l/i);let sum=p.reduce((s,v)=>s+v,0);return p.map(v=>v/sum)}
 const ph=dist(lh),pa=dist(la);let p=[0,0,0],over=0;
 for(let i=0;i<ph.length;i++)for(let j=0;j<pa.length;j++){let v=ph[i]*pa[j];p[i>j?0:i===j?1:2]+=v;if(i+j>2)over+=v}
 return {p,over,lh,la,homeN:home.length,awayN:away.length};
}
function build(rows,cut){
 let by=new Map();for(const r of rows)by.set([r.league,r.date,r.home,r.away].join('|'),r);
 rows=[...by.values()].sort((a,b)=>a.date.localeCompare(b.date)||a.league.localeCompare(b.league)||a.home.localeCompare(b.home));
 let evaluated=[],summary={};
 for(const league of codes){
 const rs=rows.filter(r=>r.league===league);let hist=[],n=0,correct=0,brier=0,baseCorrect=0,baseBrier=0,counts=[0,0,0];
 for(let i=0;i<rs.length;){let j=i+1;while(j<rs.length&&rs[j].date===rs[i].date)j++;
 for(const r of rs.slice(i,j)){const m=predict(hist,r.home,r.away),actual=r.h>r.a?0:r.h===r.a?1:2;if(!m)continue;let p=m.p,baseline=counts.map(v=>(v+1)/(hist.length+3));let pick=p.indexOf(Math.max(...p)),bp=baseline.indexOf(Math.max(...baseline));n++;correct+=+(pick===actual);baseCorrect+=+(bp===actual);brier+=p.reduce((s,v,k)=>s+(v-+(k===actual))**2,0);baseBrier+=baseline.reduce((s,v,k)=>s+(v-+(k===actual))**2,0);evaluated.push({league,date:r.date,home:r.home,away:r.away,p:p.map(v=>+v.toFixed(5)),actual,correct:pick===actual,trainingGames:hist.length});}
 for(const r of rs.slice(i,j))counts[r.h>r.a?0:r.h===r.a?1:2]++;hist.push(...rs.slice(i,j));i=j;}
 summary[league]={records:rs.length,first:rs[0]?.date,last:rs.at(-1)?.date,evaluated:n,correct,accuracy:n?correct/n:null,brier:n?brier/n:null,baselineAccuracy:n?baseCorrect/n:null,baselineBrier:n?baseBrier/n:null};
 }
 return {version,source:'https://github.com/openfootball/football.json',license:'CC0-1.0',cut,method:'walk-forward by date, Poisson venue-specific form with 5-match prior; no odds or future results',summary,records:rows.length,evaluated: evaluated.length,correct:evaluated.filter(r=>r.correct).length,rows,evaluatedRows:evaluated};
}
if(typeof module!=='undefined')module.exports={parse,predict,build,codes};
