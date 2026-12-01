// Independent MARU learning agents: chronological tests, controlled model promotion.
const names=['리그 기준','Elo 전력','최근 경기 흐름','포아송 득점','홈·원정 전력','기존 앙상블'];
names.push('득점 중심 혼합','Elo·득점 혼합','최근 흐름 혼합','득점 강화','균형 보정','최근 흐름 강화','학습 가중치 앙상블');
const weights48=[[0,.15,.15,.55,.15,0],[.05,.35,.10,.45,.05,0],[.10,.15,.35,.30,.10,0],[0,.10,.10,.80,0,0],[.15,.15,.15,.40,.15,0],[0,.20,.40,.20,.20,0]];
function expand48(ps){return ps.concat(weights48.map(w=>norm([0,1,2].map(i=>w.reduce((s,v,j)=>s+v*ps[j][i],0)))))}
const codes=['E0','SP1','D1','I1','F1'];
const version='maru-agent-48';
const norm=p=>{let t=p.reduce((a,b)=>a+b,0);return p.map(v=>v/t)};
const actual=r=>r.hg>r.ag?0:r.hg===r.ag?1:2;
function engine(html){
 function section(a,b){let i=html.indexOf(a),j=html.indexOf(b,i);if(i<0||j<0)throw Error('app engine section '+a);return html.slice(i,j)}
 const round=html.match(/const round72=[^;\n]+;/)?.[0];if(!round)throw Error('team table missing');
 return new Function('norm','actual',section('const clamp=(x,a,b)','function backtest(rs,warm)')+section('function csvRows(s)','const current=')+round+';let history={};const normp=norm;'+section('const teamKey=','function validProto(')+';return {importCSV,makeModel,probs,rolling38,monthStart38,resolve,history};')(norm,actual);
}
function candidates(api,rows,h,a,cut){
 let cs=[];for(let i=0;i<3;i++){let rs=api.rolling38(rows,cut,i+1);if(rs.length<20)continue;
 let hc=rs.filter(r=>r.home===h||r.away===h).length,ac=rs.filter(r=>r.home===a||r.away===a).length;if(Math.min(hc,ac)<4)continue;
 let v=api.probs(api.makeModel(rs),h,a);cs.push({v,w:[.5,.3,.2][i]});}
 if(!cs.length)return null;let total=cs.reduce((s,v)=>s+v.w,0);
 return expand48(names.slice(0,6).map((_,j)=>norm([0,1,2].map(k=>cs.reduce((s,c)=>s+c.w*c.v.p[j][k],0)/total))));
}
function metric(rows,k){let n=rows.length,brier=0,logloss=0,correct=0;for(const r of rows){let p=r.p[k],a=r.actual;brier+=p.reduce((s,v,i)=>s+(v-Number(i===a))**2,0);logloss-=Math.log(Math.max(1e-9,p[a]));correct+=Number(p.indexOf(Math.max(...p))===a);}
 return {n,correct,accuracy:n?correct/n:null,brier:n?brier/n:null,logloss:n?logloss/n:null};}

function learnedMix48(ps,w){return norm([0,1,2].map(i=>w.reduce((s,v,j)=>s+v*ps[j][i],0)))}
function fitWeights48(rows){
 // Optimize regularized Brier loss only on chronological fitting partition.
 let w=Array(6).fill(1/6),prior=[.05,.30,.20,.30,.15,0];
 if(rows.length<60)return prior;
 for(let epoch=0;epoch<180;epoch++){
  let grad=Array(6).fill(0);
  for(const r of rows){let p=learnedMix48(r.p,w);for(let j=0;j<6;j++)for(let i=0;i<3;i++)grad[j]+=2*(p[i]-Number(i===r.actual))*r.p[j][i]/rows.length;}
  w=norm(w.map((v,j)=>Math.max(1e-7,v*Math.exp(-.35*(grad[j]+.04*(v-prior[j]))))));
 }
 return w;
}

function scoreMarkets48(api,history,today,split){
 const specs=[['핸디캡 -1',-1],['핸디캡 -2',-2],['언더오버 2.5',2.5],['홀짝',null]],out=specs.map(([name])=>({name,n:0,correct:0,brier:0,logloss:0}));
 for(const l of codes){let rs=api.rolling38(history[l]||[],today,3);for(const r of rs){if(r.date<split)continue;let parts=[];for(let i=0;i<3;i++){let z=api.rolling38(rs,r.date,i+1);if(z.length<20||[r.home,r.away].some(t=>z.filter(v=>v.home===t||v.away===t).length<4))continue;let v=api.probs(api.makeModel(z),r.home,r.away);parts.push({w:[.5,.3,.2][i],lh:v.lh,la:v.la});}if(!parts.length)continue;let w=parts.reduce((s,v)=>s+v.w,0);
 const dist=mu=>{let a=[Math.exp(-mu)];for(let i=1;i<=20;i++)a.push(a[i-1]*mu/i);return norm(a)};
 for(let k=0;k<specs.length;k++){let line=specs[k][1],p=k<2?[0,0,0]:[0,0];let cat=(h,a)=>k<2?(h+line>a?0:h+line===a?1:2):k===2?(h+a<line?0:1):((h+a)%2?0:1);
 for(const part of parts){let ph=dist(part.lh),pa=dist(part.la);for(let i=0;i<ph.length;i++)for(let j=0;j<pa.length;j++)p[cat(i,j)]+=part.w/w*ph[i]*pa[j];}let y=cat(r.hg,r.ag),o=out[k];o.n++;o.correct+=Number(p.indexOf(Math.max(...p))===y);o.brier+=p.reduce((s,v,i)=>s+(v-Number(i===y))**2,0);o.logloss-=Math.log(Math.max(1e-9,p[y]));}
 }}
 return out.map(v=>({...v,accuracy:v.n?v.correct/v.n:null,brier:v.n?v.brier/v.n:null,logloss:v.n?v.logloss/v.n:null}));
}

function train(api,history,today){
 const start=api.monthStart38(today,3);let records=0,source=[],tests=[];
 for(const l of codes){let rs=api.rolling38(history[l]||[],today,3);records+=rs.length;source.push({league:l,records:rs.length,last:rs.at(-1)?.date||null});for(const r of rs){let p=candidates(api,rs,r.home,r.away,r.date);if(p)tests.push({league:l,date:r.date,actual:actual(r),p});}}
 tests.sort((a,b)=>a.date.localeCompare(b.date));let split=tests[Math.floor(tests.length*.65)]?.date||today;
 let fit=tests.filter(r=>r.date<split),hold=tests.filter(r=>r.date>=split);
 const learnedWeights=fitWeights48(fit);for(const r of tests)r.p.push(learnedMix48(r.p,learnedWeights));
 let fitting=names.map((name,k)=>({name,k,...metric(fit,k)}));let validation=names.map((name,k)=>({name,k,...metric(hold,k)}));
 let challenger=fitting.filter(v=>v.n>=60).sort((a,b)=>a.brier-b.brier||a.logloss-b.logloss)[0]?.k??5,base=validation[5],test=validation[challenger];
 let promoted=challenger!==5&&hold.length>=40&&test.brier<=base.brier-.005&&test.logloss<=base.logloss&&test.accuracy>=base.accuracy;
 let choice=promoted?challenger:5;
 return {version,today,start,records,source,split,fitCount:fit.length,holdoutCount:hold.length,choice,choiceName:names[choice],challenger,decision:promoted?'promoted':'baseline_retained',criteria:'>=60 fitting and >=40 holdout; Brier improves >=0.005; log loss and accuracy no worse; 12 fixed strategies + 1 fitted mixture; chronological holdout (rolling, not prospective)',learnedWeights,marketValidation:scoreMarkets48(api,history,today,split),fitting,validation,baseline:base,selected:validation[choice]};
}
function localDay(ts,league){let zone=league==='E0'?'Europe/London':league==='SP1'?'Europe/Madrid':league==='D1'?'Europe/Berlin':league==='I1'?'Europe/Rome':'Europe/Paris';let p=new Intl.DateTimeFormat('en-CA',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(new Date(ts));let f=k=>p.find(x=>x.type===k)?.value;return f('year')+'-'+f('month')+'-'+f('day');}
function reconcile(api,history,feed,prior,report,now){
 let stamp=new Date(now).toISOString(),cut=report.today;let kept=new Map();
 for(const p of prior||[]){if(p&&typeof p.id==='string'&&p.localDay>=report.start&&Date.parse(p.createdAt)<Date.parse(p.kickoff)&&Array.isArray(p.p)&&p.p.length===3)kept.set(p.id,p);}
 let saved=0,g=feed?.games?.proto,age=now-Date.parse(g?.last_success),fresh=g?.state==='ok'&&Number.isFinite(age)&&age>=-300000&&age<=90*60000;
 if(fresh)for(const r of g.rows||[]){if(r.market!=='normal'||r.period!=='full'||r.sport!=='football'||!codes.includes(r.league)||!Number.isFinite(Date.parse(r.kickoff))||Date.parse(r.kickoff)<=now)continue;
 let a=api.resolve(r.home,r.away,cut);if(!a||a[3]!==r.league)continue;let p=candidates(api,a[0],a[1],a[2],cut);if(!p)continue;p.push(learnedMix48(p,report.learnedWeights));
 let day=localDay(r.kickoff,r.league),id=[r.league,day,a[1],a[2]].join('|');
 if(kept.has(id))continue;kept.set(id,{id,league:r.league,localDay:day,home:a[1],away:a[2],kickoff:r.kickoff,createdAt:stamp,sourceAt:g.last_success,version,choice:report.choice,p:p[report.choice],baseline:p[5],candidateProbabilities:p,market:'normal',state:'pending'});saved++;}
 let ledger=[...kept.values()];for(const f of ledger){if(f.state==='settled'||Date.parse(f.createdAt)>=Date.parse(f.kickoff)||now<=Date.parse(f.kickoff))continue;
 let found=(history[f.league]||[]).filter(r=>r.date===f.localDay&&r.home===f.home&&r.away===f.away);if(found.length!==1)continue;
 let r=found[0];f.state='settled';f.actual=actual(r);f.score=[r.hg,r.ag];f.settledAt=stamp;}
 let settled=ledger.filter(r=>r.state==='settled'&&Date.parse(r.createdAt)<Date.parse(r.kickoff)).map(r=>({actual:r.actual,p:[r.p,r.baseline]}));
 const current=ledger.filter(r=>r.state==='settled'&&r.version===version&&Array.isArray(r.candidateProbabilities)&&r.candidateProbabilities.length===names.length).map(r=>({actual:r.actual,p:r.candidateProbabilities}));return {ledger,saved,settled:settled.length,pending:ledger.filter(r=>r.state==='pending').length,liveSelected:metric(settled,0),liveBaseline:metric(settled,1),liveCandidates:names.map((name,k)=>({name,k,...metric(current,k)})),fixtureFresh:fresh};
}
module.exports={engine,candidates,train,reconcile,metric,codes,names,version,scoreMarkets48,expand48,fitWeights48,learnedMix48};
