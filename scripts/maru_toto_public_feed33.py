"""Public read-only sports data collector. No login, payment or purchases."""
import datetime as dt
import json, re, urllib.request, urllib.robotparser, pathlib, os
from bs4 import BeautifulSoup
TZ=dt.timezone(dt.timedelta(hours=9))
UA="MARU-TOTO-public-reader/1.0"
ROOT=pathlib.Path("maru-toto-public-cache")
URL="https://www.zentoto.com/proto/mixer"
ROUND_URL="https://v1.zentoto.com/proto/game"
WDL_URL="https://www.zentoto.com/toto/soccer"
def page(url):
    from urllib.parse import urlsplit
    u=urlsplit(url)
    robots=urllib.robotparser.RobotFileParser(u.scheme+"://"+u.netloc+"/robots.txt")
    robots.read()
    if not robots.can_fetch(UA,url): raise RuntimeError("public automated access not permitted")
    with urllib.request.urlopen(urllib.request.Request(url,headers={"User-Agent":UA}),timeout=25) as r:
        raw=r.read(8000001)
    if len(raw)>8000000: raise ValueError("response too large")
    return BeautifulSoup(raw,"html.parser")
def cells(tr):
    return [" ".join(td.stripped_strings) for td in tr.find_all("td",recursive=False)]
def proto_rows(soup,now):
    rows={}
    for tr in soup.find_all("tr"):
        c=cells(tr)
        if len(c)<9: continue
        no,date,teams=c[0:3]
        if not re.fullmatch(r"\d{1,5}",no): continue
        m=re.fullmatch(r"(\d{4}-\d{2}-\d{2})\s*\([월화수목금토일]\)\s*(\d{2}:\d{2})",date)
        if not m or " vs " not in teams.lower(): continue
        kickoff=dt.datetime.fromisoformat(m[1]+"T"+m[2]+"+09:00")
        if not now<kickoff<=now+dt.timedelta(days=8): continue
        home,away=re.split(r"\s+vs\s+",teams,maxsplit=1,flags=re.I)
        line=re.search(r"\s*\((H[+-]\d+(?:\.\d+)?|U/O\d+(?:\.\d+)?|홀/짝|승1패|승5패|더블찬스)\)$",home)
        market="normal"
        val=""
        if line:
            val=line[1]; home=home[:line.start()].strip()
            market="handicap" if val.startswith("H") else "uo" if val.startswith("U/O") else "sum" if val=="홀/짝" else "special"
        elif re.search(r"\([^)]*\)$",home):
            market="unknown"
        try: odds=[None if v in ("-","") else float(v) for v in c[6:9]]
        except ValueError: continue
        if not home or not away or any(len(x)>100 for x in (home,away)): continue
        if odds[0] is None or odds[2] is None or any(x is not None and not 1<x<=1000 for x in odds): continue
        if market=="unknown" or market=="special": continue
        if market in ("sum","uo") and odds[1] is not None: continue
        row=dict(no=no,kickoff=kickoff.isoformat(),home=home,away=away,market=market,line=val,odds=odds)
        if no in rows and rows[no]!=row: raise ValueError("conflicting duplicate number")
        rows[no]=row
    return sorted(rows.values(),key=lambda r:int(r["no"]))

# Full-time metadata is only accepted from the same explicitly numbered round.
LEAGUES={"EPL":"E0","잉글랜드 프리미어리그":"E0","라리가":"SP1","스페인 라리가":"SP1","분데스리":"D1","독일 분데스리가":"D1","세리에A":"I1","이탈리아 세리에A":"I1","프랑스 리그1":"F1","리그1":"F1"}
def full_time_metadata(soup,rows):
    by={}
    for tr in soup.find_all("tr"):
        c=cells(tr)
        if len(c)<7: continue
        n=re.fullmatch(r"(\d{1,5})(?:\s+\d+)?",c[0])
        if not n: continue
        date=re.fullmatch(r"(\d{2})-(\d{2})\s*\(\s*(\d{2}:\d{2})\s*\)",c[2])
        if not date: continue
        league=LEAGUES.get(c[1])
        period=c[4]
        market=c[5]
        key=n[1]
        value=(date[1]+"-"+date[2]+" "+date[3],league,period,market)
        if key in by and by[key]!=value: by[key]=None
        else: by[key]=value
    for r in rows:
        v=by.get(r["no"])
        if not v: continue
        day=dt.datetime.fromisoformat(r["kickoff"]).strftime("%m-%d %H:%M")
        expected={"normal":"일반","handicap":r["line"],"uo":r["line"],"sum":"홀/짝"}[r["market"]]
        if v[0]==day and v[1] and v[2]=="풀타임" and v[3]==expected:
            r.update(period="full",league=v[1],sport="football")
    return rows

def wdl_rows(soup,now):
    txt=" ".join(soup.stripped_strings)
    m=re.search(r"발행\s*기간\s*(\d{4}-\d{2}-\d{2})\s*\([ ]*(\d{2}:\d{2})[ ]*\)\s*~\s*(\d{4}-\d{2}-\d{2})\s*\([ ]*(\d{2}:\d{2})[ ]*\)",txt)
    if not m: raise ValueError("publication period unavailable")
    start=dt.datetime.fromisoformat(m[1]+"T"+m[2]+"+09:00")
    end=dt.datetime.fromisoformat(m[3]+"T"+m[4]+"+09:00")
    if not start<=now<end: raise ValueError("round closed or not yet open")
    rounds=set()
    for sel in soup.select("select option[selected]"):
        v=sel.get("value","")
        if re.fullmatch(r"\d{6}",v): rounds.add(v)
    if len(rounds)!=1: raise ValueError("round number not explicitly identified")
    rows={}
    for tr in soup.find_all("tr"):
        c=cells(tr)
        if len(c)<16 or not re.fullmatch(r"(?:[1-9]|1[0-4])",c[0]): continue
        if not re.search(r"VS",c[7],re.I): continue
        h,a=c[6],c[8]
        try: votes=[float(v.replace("%","").strip()) for v in c[14:17]]
        except ValueError: continue
        if len(votes)!=3 or not all(0<=v<=100 for v in votes) or abs(sum(votes)-100)>.2 or not h or not a: continue
        rows[int(c[0])]=dict(no=c[0],home=h,away=a,votes=votes)
    if sorted(rows)!=list(range(1,15)): raise ValueError("14 complete games required")
    return dict(round=rounds.pop(),closes=end.isoformat(),rows=list(rows.values()))
def run():
    now=dt.datetime.now(TZ)
    ROOT.mkdir(exist_ok=True)
    path=ROOT/"feed33.json"
    try: old=json.loads(path.read_text(encoding="utf-8"))
    except (ValueError,FileNotFoundError): old={}
    out={"last_attempt":now.isoformat(),"games":old.get("games",{})}
    for key,source in [("proto",URL),("wdl",WDL_URL)]:
        previous=out["games"].get(key,{})
        try:
            soup=page(source)
            if key=="proto":
                rows=proto_rows(soup,now)
                if not rows: raise ValueError("no eligible rows")
                rpage=page(ROUND_URL)
                title=rpage.title.get_text(" ",strip=True) if rpage.title else ""
                m=re.search(r"프로토\s*(\d{6})\s*회차",title)
                if not m: raise ValueError("round number unavailable")
                # Require current round page to contain same game number and exact date.
                t=" ".join(rpage.stripped_strings)
                matched=[]
                for r in rows:
                    d=dt.datetime.fromisoformat(r["kickoff"])
                    p=re.escape(d.strftime("%Y-%m-%d"))+r"\s*\([월화수목금토일]\)\s*"+re.escape(d.strftime("%H:%M"))+r"\s+"+re.escape(r["no"])+r"\s+경기전"
                    if re.search(p,t): matched.append(r)
                if not matched: raise ValueError("cross-check failed")
                try:
                    full_time_metadata(page("https://www.zentoto.com/proto/"+m[1]),matched)
                except Exception:
                    pass  # Keep odds but never infer an unconfirmed period.
                data=dict(round=m[1],rows=matched)
            else: data=wdl_rows(soup,now)
            out["games"][key]={**data,"state":"ok","source":source,"last_success":now.isoformat(),"last_attempt":now.isoformat()}
        except Exception as e:
            out["games"][key]={**previous,"source":source,"state":"error","error":str(e)[:240],"last_attempt":now.isoformat()}
    tmp=path.with_suffix(".tmp"); tmp.write_text(json.dumps(out,ensure_ascii=False,indent=2),encoding="utf-8"); os.replace(tmp,path)
if __name__=="__main__": run()
