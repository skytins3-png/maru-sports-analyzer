"""Read-only basketball results cache for analysis; no purchases."""
import json, re, datetime as dt, urllib.request, urllib.robotparser, pathlib, os, time
from urllib.parse import urljoin
from concurrent.futures import ThreadPoolExecutor
from maru_toto_public_feed33 import page, ROOT, TZ
UA="MARU-TOTO-public-reader/1.0"
def wkbl(now):
    year=now.year-(now.month<7)
    season=f"{year-1979:03d}"
    url="https://wkbl.win/games?season="+season
    soup=page(url)
    rows=[]
    links=[]
    for tr in soup.find_all("tr"):
        c=[" ".join(x.stripped_strings) for x in tr.find_all("td",recursive=False)]
        if len(c)!=5 or not re.fullmatch(r"\d{4}-\d{2}-\d{2}",c[0]):continue
        score=re.fullmatch(r"(\d+)\s*[-:]\s*(\d+)",c[2])
        if not score or c[0]>=now.date().isoformat():continue
        h,a=c[1].replace(" ",""),c[3].replace(" ","")
        if h not in ("삼성생명","신한은행","우리은행","하나은행","KB스타즈","BNK썸") or a not in ("삼성생명","신한은행","우리은행","하나은행","KB스타즈","BNK썸") or h==a:continue
        row=dict(date=c[0],home=h,away=a,hs=int(score[1]),as_=int(score[2]))
        link=tr.find("a",href=re.compile(r"^/boxscore/"))
        if link:links.append((row,urljoin(url,link["href"])))
        rows.append(row)
    if len(rows)<5:raise ValueError("insufficient results")
    def half(item):
        r,u=item
        try:
            s=page(u)
            for tr in s.find_all("tr"):
                c=[" ".join(x.stripped_strings) for x in tr.find_all("td",recursive=False)]
                if len(c)>=4 and c[0]=="2Q" and c[2]=="vs" and c[1].isdigit() and c[3].isdigit():
                    h,a=int(c[1]),int(c[3])
                    if h<=r["hs"] and a<=r["as_"]:r.update(hh=h,ah=a)
                    return
        except Exception:pass
    # At most 25 recently completed box scores. Respect public access checks.
    with ThreadPoolExecutor(max_workers=3) as pool:list(pool.map(half,sorted(links,key=lambda x:x[0]["date"],reverse=True)[:25]))
    return url,rows
def nba(now):
    base="https://site.api.espn.com/apis/site/v2/sports/basketball/nba/scoreboard"
    robot=urllib.robotparser.RobotFileParser("https://site.api.espn.com/robots.txt");robot.read()
    if not robot.can_fetch(UA,base):raise ValueError("automated access disallowed")
    def fetch(d):
        u=base+"?dates="+d.strftime("%Y%m%d")+"&limit=100"
        with urllib.request.urlopen(urllib.request.Request(u,headers={"User-Agent":UA}),timeout=12) as r:
            obj=json.loads(r.read(6000000))
        out=[]
        for e in obj.get("events",[]):
            if e.get("season",{}).get("type")!=2:continue
            for c in e.get("competitions",[]):
                if not c.get("status",{}).get("type",{}).get("completed"):continue
                sides={x["homeAway"]:x for x in c.get("competitors",[])}
                if set(sides)!={"home","away"}:continue
                h,a=sides["home"],sides["away"]
                try:
                    date=dt.datetime.fromisoformat(e["date"].replace("Z","+00:00")).astimezone(TZ).date().isoformat()
                    hs,as_=int(h["score"]),int(a["score"])
                    if date>=now.date().isoformat() or not 40<=min(hs,as_)<=max(hs,as_)<=220:continue
                    out.append(dict(id=e["id"],date=date,home=h["team"]["abbreviation"],away=a["team"]["abbreviation"],hs=hs,as_=as_))
                except (ValueError,KeyError):continue
        return out
    rows=[];fail=0
    with ThreadPoolExecutor(max_workers=3) as p:
        fs=[p.submit(fetch,now.date()-dt.timedelta(days=i)) for i in range(1,29)]
        for f in fs:
            try:rows+=f.result()
            except Exception:fail+=1
    if fail>3 or len(rows)<40:raise ValueError("incomplete NBA feed")
    return base,list({r["id"]:r for r in rows}.values())
def run():
    now=dt.datetime.now(TZ);ROOT.mkdir(exist_ok=True)
    path=ROOT/"basket_master.json"
    try:old=json.loads(path.read_text())
    except (OSError,ValueError):old={}
    out={"last_attempt":now.isoformat(),"leagues":old.get("leagues",{})}
    for name,fn in [("WKBL",wkbl),("NBA",nba)]:
        prev=out["leagues"].get(name,{})
        try:
            source,rows=fn(now)
            out["leagues"][name]=dict(source=source,rows=rows,state="ok",last_success=now.isoformat())
        except Exception as e:out["leagues"][name]={**prev,"state":"error","error":str(e)[:200]}
    tmp=path.with_suffix(".tmp");tmp.write_text(json.dumps(out,ensure_ascii=False),encoding="utf-8");os.replace(tmp,path)
if __name__=="__main__":run()
