"""Read-only public metadata source. Never import downloads, images or formulas."""
import csv
import hashlib
import io
import re
from collections import Counter, defaultdict
from datetime import datetime
import discovery

BASE="https://docs.google.com/spreadsheets/d/1lgQD8o7qhdWmrwdJjbRv3u_bwdrXmpOzaixWFzLR8r4/"
GIDS=("0",)
LIMIT=2*1024**2
HEADER=["Name","Logo","Download","","Author(s)/Team","Genre","Focus","Description","Length","Status","Additional Notes","Release Date"]

def clean(text,n):
    return " ".join(text.split())[:n]

def parse(data,gid):
    if len(data)>LIMIT or b"\0" in data:raise ValueError("CSV invalide / Invalid CSV")
    try:
        table=csv.reader(io.StringIO(data.decode("utf-8-sig"),newline=""),strict=True)
        if next(table,None)!=HEADER:raise ValueError("Colonnes inattendues / Unexpected columns")
        records=[]
        for i,row in enumerate(table,2):
            if i>2501:raise ValueError("CSV trop long / CSV too long")
            if not row or not row[0].strip():continue
            if len(row)!=12:raise ValueError("CSV incomplet / Incomplete CSV")
            title=clean(row[0],250)
            if not discovery.norm(title) or len(row[0])>250 or re.fullmatch(r"\(.*\)",title):continue
            info={"description":clean(row[7],4000),"notes":clean(row[10],2000),"focus":clean(row[6],200)}
            if info["focus"] in ("None","N/A"):info["focus"]=""
            try:info["release_date"]=datetime.strptime(row[11].strip(),"%m/%d/%Y").date().isoformat()
            except ValueError:pass
            status=clean(row[9],80)
            if status in ("In-Development","Active Development"):status="In Development"
            status={"Demo":"Demo Release","Banned":"Unavailable","Demo (Discontinued)":"Discontinued Demo"}.get(status,status)
            size=clean(row[8],40)
            if size=="Extremely Short":size="Very Short"
            fields={"author":clean(row[4],250),"length":size if size in discovery.DURATIONS else "","status":status}
            entry={k:v for k,v in fields.items() if v}
            entry["sheet_info"]={k:v for k,v in info.items() if v}
            genres=[discovery.GENRES.get(g.strip().lower(),"Parodie" if g.strip()=="Meme" else "") for g in row[5].split("/")]
            chars=[c for c in ("Natsuki","Monika","Yuri","Sayori") if c in info["focus"] or info["focus"]=="All"]
            extra={"title":title,"catalog_source":BASE+"edit","source_row":i,"characters":chars,"genres":list(dict.fromkeys(filter(None,genres)))[:12]}
            extra["sheet_info"]={"source_url":BASE+f"edit#gid={gid}&range=A{i}:L{i}","android":row[3].strip()=="Android"}
            records.append((discovery.norm(title),entry,extra))
        if not records:raise ValueError("Catalogue vide / Empty catalog")
        return records
    except csv.Error as exc:raise ValueError("CSV invalide / Invalid CSV") from exc

def merge(state,records):
    rows=discovery.catalog(state)
    index=defaultdict(set)
    lookup={r["id"]:r for r in rows}
    for r in rows:
        for name in (r["title"],*r.get("aliases",[])):
            index[discovery.norm(name)].add(r["id"])
    counts=Counter(r[0] for r in records)
    matches=Counter(next(iter(index[k])) for k,_,_ in records if len(index[k])==1)
    private={r["id"] for r in state.get("catalog_extra",[])}
    cache=dict(state.get("sheet_cache",{}))
    added=updated=0
    for key,fields,extra in records:
        if counts[key]!=1 or len(index[key])>1:continue
        if not index[key]:
            mid="sync-"+hashlib.sha256(key.encode()).hexdigest()[:24]
            if mid in lookup or len(cache)>=2500:continue
            cache[mid]={**extra,**fields,"id":mid,"sheet_info":{**extra["sheet_info"],**fields["sheet_info"]}}
            added+=1
            continue
        mid=next(iter(index[key]))
        if matches[mid]!=1 or mid in private:continue
        old=lookup[mid]
        info=old.get("sheet_info",{})
        diff={k:v for k,v in fields.items() if k!="sheet_info" and v!=old.get(k)}
        changes={k:v for k,v in fields["sheet_info"].items() if v!=clean(str(info.get(k,"")),10000)}
        if not diff and not changes:continue
        previous=cache.get(mid,{})
        cache[mid]={**previous,**diff,"sheet_info":{**previous.get("sheet_info",{}),**changes}}
        updated+=1
    return cache,{"added":added,"updated":updated}

def sync(shelf):
    state=shelf.state
    if state.get("journal3",{}).get("offline"):raise ValueError("Mode hors ligne / Offline")
    records=[]
    for gid in GIDS:
        with discovery.open_public(BASE+"export?format=csv&gid="+gid,timeout=15) as response:
            if response.status!=200:raise ValueError("CSV indisponible / CSV unavailable")
            records.extend(parse(response.read(LIMIT+1),gid))
    with shelf.lock:
        if shelf.state is not state or state.get("journal3",{}).get("offline"):raise ValueError("Profil ou mode modifié / Profile or mode changed")
        cache,result=merge(state,records)
        if any(result.values()):
            old=state.get("sheet_cache")
            state["sheet_cache"]=cache
            try:shelf.save()
            except Exception:
                if old is None:state.pop("sheet_cache",None)
                else:state["sheet_cache"]=old
                raise
        return result
