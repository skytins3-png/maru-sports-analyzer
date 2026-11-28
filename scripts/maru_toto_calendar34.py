"""Read-only published game calendar. Preserve unknowns; never invent markets."""
import datetime as dt, json, pathlib, re, os
from maru_toto_public_feed33 import page, ROOT, TZ
SOURCE="https://todaylotto.kr/toto/games"
CATS={"프로토":"record","축구토토":"soccer","야구토토":"base","농구토토":"basket","배구토토":"volley","골프토토":"golf","토토 언더오버":"ou","토토U/O":"ou"}
def local_date(month,day,clock,now):
    dates=[]
    for year in [now.year-1,now.year,now.year+1]:
        try: dates.append(dt.datetime.fromisoformat(f"{year:04d}-{int(month):02d}-{int(day):02d}T{clock}:00+09:00"))
        except ValueError: pass
    if not dates: raise ValueError("invalid date")
    return min(dates,key=lambda d:abs((d-now).total_seconds()))
def parse(soup,now):
    # Flatten public text, but require explicit section, round, open status and deadline.
    text=" ".join(soup.stripped_strings)
    text=re.sub(r"\s+"," ",text)
    sections=list(re.finditer(r"(?:🎯|⚽|⚾|🏀|🏐|⛳|↕️?)\s*(프로토|축구토토|야구토토|농구토토|배구토토|골프토토|토토 언더오버|토토U/O)(?=\s)",text))
    rounds=[]
    for i,s in enumerate(sections):
        cat=s[1]; body=text[s.end():sections[i+1].start() if i+1<len(sections) else len(text)]
        # Require a game type from the displayed round header.
        matches=list(re.finditer(r"(승무패|승1패|승5패|스페셜N|스페셜\+|스페셜|W매치|매치|기록식|승부식|토토U/O)\s+(\d{1,3})회차\s*(발매중|마감|발매예정)",body))
        for j,m in enumerate(matches):
            if m[3]!="발매중": continue
            chunk=body[m.end():matches[j+1].start() if j+1<len(matches) else len(body)]
            close=re.search(r"^\s*(\d{1,2})\.(\d{1,2})\s*\([월화수목금토일]\)\s*(\d{2}:\d{2})\s*마감",chunk)
            if not close: continue
            end=local_date(*close.groups(),now)
            if not now<end<=now+dt.timedelta(days=10): continue
            fixtures=[]
            pat=r"(?<!\d)(\d{1,2})\s+(\d{1,2})\.(\d{1,2})\s*\([월화수목금토일]\)\s*(\d{2}:\d{2})\s*경기전\s+([A-Za-z가-힣0-9 /·.-]{1,35}?)\s+(.{1,100}?)\s+vs\s+(.{1,100}?)(?=\s+\d{1,2}\s+\d{1,2}\.\d{1,2}\s*\(|\s+\d+경기\s*모두 보기|$)"
            for f in re.finditer(pat,chunk,re.I):
                no,mo,day,clock,league,h,a=f.groups()
                kick=local_date(mo,day,clock,now)
                if not now<kick<=now+dt.timedelta(days=10): continue
                if re.search(r"회차|마감|발매중|데이터:|공식 발매",h+" "+a): continue
                # Retain raw public labels because abbreviated and full names can coexist.
                fixtures.append(dict(no=no,kickoff=kick.isoformat(),label=(league+" "+h+" vs "+a).strip()))
            rounds.append(dict(category=cat,kind=m[1],round=int(m[2]),closes=end.isoformat(),fixtures=fixtures))
    unique={(r["category"],r["kind"],r["round"]):r for r in rounds}
    if not unique: raise ValueError("no open rounds with explicit deadline")
    return list(unique.values())
def run():
    now=dt.datetime.now(TZ); ROOT.mkdir(exist_ok=True)
    target=ROOT/"calendar34.json"
    try: old=json.loads(target.read_text(encoding="utf-8"))
    except (OSError,ValueError): old={}
    try:
        rounds=parse(page(SOURCE),now)
        result=dict(state="ok",source=SOURCE,last_success=now.isoformat(),last_attempt=now.isoformat(),rounds=rounds)
    except Exception as e:
        result={**old,"state":"error","source":SOURCE,"last_attempt":now.isoformat(),"error":str(e)[:200]}
    tmp=target.with_suffix(".tmp");tmp.write_text(json.dumps(result,ensure_ascii=False,indent=2),encoding="utf-8");os.replace(tmp,target)
if __name__=="__main__":run()
