"""Profile-local reading journal. Only accept documented scalar preferences and marks."""
import re, time, copy
from datetime import date

LANGUAGES = ("fr","en","es","ja","zh","ru","pt","ko","tr","pl","id","vi","mn","th","de","it","other","")

def observe(s,rows):
    j=s.state.setdefault("journal3",{})
    first="history" not in j
    history=j.setdefault("history",{})
    news=j.setdefault("news",[])
    if first:j.setdefault("invite13",True)
    changed=first
    for m in rows:
        key=m["id"]
        v=[str(m.get("version") or ""),str(m.get("status") or ""),str(m.get("sheet_info",{}).get("release_date") or "")]
        old=history.setdefault(key,[])
        if not old or old[-1]["value"]!=v:
            # Historical imports belong in the catalogue, not the release feed.
            if not first and (old or not m.get("batch")):
                news.insert(0,dict(id=key,new=not old,at=int(time.time())))
            old.append(dict(value=v,at=int(time.time())))
            changed=True
    if changed:
        del news[150:]
        s.save()
    return j

def patch(s,d,error):
    j=copy.deepcopy(s.state.get("journal3",{}))
    k=d.get("key")
    v=d.get("value")
    if k in ("offline","auto","tour","updates","installUpdates","sync") and type(v)==bool:j[k]=v
    elif k=="invite13" and v is False:j[k]=False
    elif k=="lang" and v in ("fr","en"):j[k]=v
    elif k=="batchTags" and isinstance(v,dict):
        marks=j.setdefault("marks",{})
        if len(set(marks)|set(v))>5000:raise error("5000 max")
        for mid,tags in v.items():
            if not re.fullmatch(r"[a-zA-Z0-9_-]{1,160}",mid) or mid in ("constructor","__proto__","prototype") or not isinstance(tags,str) or len(tags)>300:raise error("Tag invalide / Invalid tag")
            marks.setdefault(mid,{})["tags"]=tags
    elif k=="merge" and isinstance(v,dict):
        marks=j.setdefault("marks",{})
        if len(set(marks)|set(v))>5000:raise error("5000 max")
        for mid,fields in v.items():
            if not re.fullmatch(r"[a-zA-Z0-9_-]{1,160}",mid) or mid in ("constructor","__proto__","prototype") or not isinstance(fields,dict):raise error("ID")
            existing=marks.setdefault(mid,{})
            for name,value in fields.items():
                if name in existing:continue
                if name in ("wish","fav") and type(value)==bool:existing[name]=value
                if name in ("tags","content","language","date") and isinstance(value,str) and len(value)<=300:
                    if name=="language" and value not in LANGUAGES:raise error("Language")
                    if name=="date" and value:date.fromisoformat(value)
                    existing[name]=value
    elif k=="read":j["news"]=[]
    elif k in ("fav","wish","compare","tags","language","date","content","check"):
        key=d.get("id")
        if not isinstance(key,str) or not re.fullmatch(r"[a-zA-Z0-9_-]{1,160}",key) or key in ("constructor","__proto__","prototype"):raise error("ID")
        marks=j.setdefault("marks",{})
        if key not in marks and len(marks)>=5000:raise error("Limite atteinte")
        m=marks.setdefault(key,{})
        if k in ("fav","wish","compare") and type(v)==bool:
            if k=="compare" and v and sum(bool(x.get(k)) for x in marks.values())>=5:raise error("Maximum 5 mods")
        elif k=="language" and v in LANGUAGES:pass
        elif k=="check" and v in ("reachable","unavailable","missing","unknown"):m["checked"]=int(time.time())
        elif k in ("tags","content","date") and isinstance(v,str) and len(v)<=300:
            if k=="date" and v:date.fromisoformat(v)
        else:raise error("Valeur invalide")
        m[k]=v
    else:raise error("Option inconnue")
    s.state["journal3"]=j
    s.save()
    return j
