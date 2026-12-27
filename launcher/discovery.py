"""DokiShelf 1.9: spoiler-free catalog, personal stats and optional public downloads."""
import datetime as dt
import base64
import hashlib
import ipaddress
import http.cookiejar
import http.client
from contextlib import contextmanager
import json
import math
import os
import re
import shutil
import socket
import tempfile
import threading
import time
import unicodedata
import urllib.parse as u
import urllib.request as req
import urllib.error as urlerror
import uuid
import zipfile
from html.parser import HTMLParser
from pathlib import Path
from statistics import median
from functools import lru_cache

HERE=Path(__file__).resolve().parent
MAX_DOWNLOAD=12*1024**3
# DokiMods publishes duration categories, not exact estimates. These are our approximate ranges.
DURATIONS={"Very Short":(10,60),"Short":(60,120),"Medium":(120,240),"Long":(240,480),"Very Long":(480,960)}
GENRES={"romance":"Romance","drama":"Drame","comedy":"Comédie","horror":"Horreur","thriller":"Thriller","other":"Autre","mystery":"Mystère","action":"Action","adventure":"Aventure","fantasy":"Fantasy","slice of life":"Vie quotidienne","psychological":"Psychologique","sci-fi":"Science-fiction","parody":"Parodie"}
ID=re.compile(r"^[a-zA-Z0-9_-]{1,160}$")

def load_json(path, default):
    try:
        if path.stat().st_size>4*1024**2:return default
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError,ValueError):return default

# Catalog listings remain searchable and usable for local imports.
_MANUAL_TITLES = {
    "infinity pens demo", "tenshi", "natsukis expanded story", "natsuki s expanded story",
    "summertime", "not oki doki a lost chapter", "true world", "coldest summer",
    "the perfect story", "poems and promises", "one last memory", "anomaly",
    "mc before rewind", "donkey kong deluxe", "emerald heart", "koi ga kirei",
    "sweet dreams", "nightmare", "president natsuki", "monika before story",
    "fantasia", "just yuri", "our castle walls", "triple trouble",
}
_MANUAL_IDS = {
    "sheet-donkey-kong-deluxe", "sheet-just-yuri", "sheet-one-last-memory",
    "sheet-summertime", "sheet-triple-trouble", "ddmc-ourcastlewallsver117", "ddmc-tenshi",
}

def manual_only(row):
    title = re.sub(r"[^a-z0-9]+", " ", str(row.get("title") or "").lower()).strip()
    title = re.sub(r"^(?:doki doki literature club|doki doki|ddlc) ", "", title)
    title = re.sub(r" (?:ver |version |v ?)?[0-9]+(?: [0-9]+)*$", "", title)
    return row.get("id") in _MANUAL_IDS or title in _MANUAL_TITLES

def filter_catalog_links(row):
    if not manual_only(row):
        return row
    clean = dict(row, manual_only=True, pc_unavailable=True, page="")
    for key in ("download", "download_alternatives", "download_note", "listing", "source_url",
                "link_updated_at", "endings_source", "android", "url"):
        clean.pop(key, None)
    if "sheet_info" in clean:
        clean["sheet_info"] = {k:v for k,v in (clean["sheet_info"] or {}).items()
                               if k not in ("android", "source_url", "download", "page") and "http" not in str(v)}
    return clean

def catalog(state=None):
    rows=load_json(HERE/"catalog.json",[])
    rows={r["id"]:r for r in rows if isinstance(r,dict) and r.get("id")}
    for mid,delta in (state or {}).get("sheet_cache",{}).items():
        if mid in rows:
            old=rows[mid]
            rows[mid]={**old,**{k:delta[k] for k in ("author","length","status") if k in delta},
                       "sheet_info":{**old.get("sheet_info",{}),**delta.get("sheet_info",{})}}
        elif mid.startswith("sync-") and delta.get("id")==mid:
            rows[mid]=delta
    for row in (state or {}).get("catalog_extra",[]):
        if isinstance(row,dict) and row.get("id"):
            previous=rows.get(row["id"],{});combined={**previous,**row}
            if previous.get("catalog_source"):
                for key in ("download","download_alternatives","download_note","catalog_source","source_row","pc_unavailable","sheet_info","sheet_image"):
                    if key in previous:combined[key]=previous[key]
            rows[row["id"]]=combined
    return [filter_catalog_links(row) for row in rows.values()]

@lru_cache(maxsize=1)
def sheet_art_pack():
    path=HERE/"web"/"catalog-art.json"
    try:
        if path.stat().st_size>12*1024**2:return {}
        pack=json.loads(path.read_text(encoding="utf-8"))
        return pack if isinstance(pack,dict) else {}
    except (OSError,ValueError):return {}

def sheet_art_bytes(key):
    if not isinstance(key,str) or not re.fullmatch(r"[a-f0-9]{32}",key):raise ValueError("Illustration introuvable.")
    value=sheet_art_pack().get(key)
    if not isinstance(value,str) or len(value)>150000:raise ValueError("Illustration introuvable.")
    try:data=base64.b64decode(value,validate=True)
    except ValueError as e:raise ValueError("Illustration invalide.") from e
    if len(data)>100000 or len(data)<12 or data[:4]!=b"RIFF" or data[8:12]!=b"WEBP":raise ValueError("Illustration invalide.")
    return data

def norm(s):
    s=unicodedata.normalize("NFKD",str(s).lower())
    return "".join(c for c in s if c.isalnum())

@lru_cache(maxsize=8192)
def title_variants(value):
    s=str(value).strip()
    s=re.sub(r"(?i)\.(?:zip|rar)$","",s)
    s=re.sub(r"(?i)[-_. ]*(?:renpy[-_ ]?\d+(?:mod)?|windows|win64|win|pc|ddlcmod|mod)$","",s)
    s=re.sub(r"(?i)[-_. ]*(?:v(?:ersion)?[-_ ]*)?\d+(?:\.\d+){1,4}(?:[-_ ]*(?:patch|patched|demo|beta|release|deux))*$","",s)
    s=re.sub(r"(?i)[-_. ]*(?:patched[-_ ]*deux|patched|demo|release)$","",s)
    variants={norm(s),norm(value)}
    for prefix in ("dokidokiliteratureclub","dokidoki","ddlc"):
        for k in list(variants):
            if k.startswith(prefix):variants.add(k[len(prefix):])
    return frozenset(variants-{""})

def match_mod(mod, rows):
    keys=title_variants(mod.get("title",""))|title_variants(mod.get("source",""))
    if mod.get("metadata",{}).get("catalog_id"):
        chosen=next((x for x in rows if x["id"]==mod["metadata"]["catalog_id"]),None)
        if chosen:return chosen
    matches=[]
    for row in rows:
        names=[row["title"],row["id"],*row.get("aliases",[])]
        if any(keys & title_variants(n) for n in names):matches.append(row)
    return matches[0] if len(matches)==1 else None

def catalog_metadata(row):
    d={"catalog_id":row["id"],"author":row.get("author",""),"characters":row.get("characters",[]),
       "genres":row.get("genres",[]),"length":row.get("length",""),"release_status":row.get("status",""),"page":row.get("page",""),"art_url":row.get("art_url","")}
    if type(row.get("endings_total")) is int:d["endings_total"]=row["endings_total"]
    if row.get("endings_source"):d["endings_source"]=row["endings_source"]
    return {k:v for k,v in d.items() if v not in ("",None,[])}

def clean_list(v, limit=12):
    if isinstance(v,str):v=v.split(",")
    if not isinstance(v,list):return []
    return list(dict.fromkeys(str(x).strip()[:60] for x in v if str(x).strip()))[:limit]

def clean_url(value):
    value=str(value or "").strip()
    if len(value)>8192 or any(ord(c)<32 for c in value):return ""
    try:
        a=u.urlsplit(value)
        if a.scheme=="https" and a.hostname and a.username is None and a.password is None and not any(c in a.netloc for c in "\\% ") and a.port in (None,443):return value
    except ValueError:pass
    return ""

def validate_metadata(data):
    if not isinstance(data,dict):raise ValueError("Métadonnées invalides.")
    out={}
    for k in ("author","version","release_status","endings_source","catalog_id"):
        if k in data:out[k]=str(data[k] or "").strip()[:250]
    for k in ("characters","genres"):
        if k in data:out[k]=clean_list(data[k])
    if "length" in data:out["length"]=data["length"] if str(data["length"]) in DURATIONS else ""
    for k in ("page","art_url"):
        if k in data:
            out[k]=clean_url(data[k])
            if data[k] and not out[k]:raise ValueError("La page source ou l’image doit être une URL HTTPS valide.")
    for k,cap in (("estimate_minutes",100000),("endings_total",100)):
        if k in data:
            v=data[k]
            if v is None or v=="":out[k]=None
            elif type(v) is int and 1<=v<=cap:out[k]=v
            else:raise ValueError("Durée ou nombre de fins invalide.")
    return out

def validate_personal(data, total=None):
    if not isinstance(data,dict):raise ValueError("Fiche personnelle invalide.")
    p={}
    if "favorite" in data:p["favorite"]=str(data["favorite"])[:4000]
    if "review" in data:p["review"]=str(data["review"])[:4000]
    if "completed_date" in data:
        value=str(data["completed_date"] or "")
        if value:
            try:dt.date.fromisoformat(value)
            except ValueError:raise ValueError("Date de fin invalide.")
        p["completed_date"]=value
    if "endings_seen" in data:
        if not isinstance(data["endings_seen"],list):raise ValueError("Fins invalides.")
        maximum=total if type(total) is int else 100
        p["endings_seen"]=sorted({n for n in data["endings_seen"] if type(n) is int and 1<=n<=maximum})
    return p

def local_metadata(root,source):
    out={}
    # Read only small explicit metadata/manifest files and simple literal version declarations.
    for folder in (root,root/"game"):
        for n in ("mod.json","metadata.json","mod_info.json"):
            d=load_json(folder/n,{})
            if isinstance(d,dict):
                data={k:d[k] for k in ("author","version","genres","characters","length","release_status","estimate_minutes","endings_total","page") if k in d}
                try:out.update({k:v for k,v in validate_metadata(data).items() if v not in ("",[],None)})
                except ValueError:pass
        f=folder/"options.rpy"
        try:
            if f.stat().st_size<256*1024:
                t=f.read_text(encoding="utf-8",errors="replace")
                m=re.search(r'^\s*define\s+config\.version\s*=\s*["\']([^"\'\r\n]{1,60})["\']',t,re.M)
                if m:out.setdefault("version",m.group(1))
        except OSError:pass
    m=re.search(r"(?i)(?:^|[-_ v])(\d+\.\d+(?:\.\d+){0,3})(?:[-_ .]|$)",source)
    if m:out.setdefault("version",m.group(1))
    return out

def enrich(mod, rows, payload=None):
    d=mod.get("metadata",{})
    if not isinstance(d,dict):d={}
    # Explicitly edited empty fields stay unknown; never overwrite user metadata.
    new={}
    hit=match_mod(mod,rows)
    if hit:new.update(catalog_metadata(hit))
    if payload is not None:new.update(local_metadata(payload,mod.get("source","")))
    new.update(d)
    if new!=d:mod["metadata"]=new;return True
    return False

def estimate(meta):
    m=meta.get("estimate_minutes")
    if type(m) is int and m>0:return {"minutes":m,"low":m,"high":m,"source":"Durée renseignée"}
    key=meta.get("length")
    if key in DURATIONS:
        low,high=DURATIONS[key]
        return {"minutes":(low+high)//2,"low":low,"high":high,"source":"Ordre de grandeur du catalogue"}
    return None

def tier_score(tier,tiers):
    order={t["id"]:10-8*i/max(1,len(tiers)-1) for i,t in enumerate(tiers)}
    return order.get(tier)

def evaluated_score(mod,tiers):
    n=mod.get("rating")
    if type(n) in (int,float) and 0<=n<=10:return float(n),"note"
    n=tier_score(mod.get("tier"),tiers)
    return (n,"tier") if n is not None else (None,None)

def attributes(mod):
    d=mod.get("metadata",mod) or {}
    def labels(v):
        return {str(x).strip() for x in v if str(x).strip()} if isinstance(v,list) else set()
    return {"genres":labels(d.get("genres",[])),"characters":labels(d.get("characters",[])),
            "length":{d["length"]} if d.get("length") in DURATIONS else set(),
            "author":{str(d["author"])} if d.get("author") and str(d["author"]).lower() not in ("various artists","unknown","inconnu") else set()}

def prediction(target, mods, tiers, history=None):
    a=attributes(target)
    target_key=target.get("id")
    target_catalog=(target.get("metadata",target) or {}).get("catalog_id",target.get("id") if "page" in target else None)
    scores=[]
    def weight_for(b):
        total=0;reasons=set()
        for kind,importance in (("genres",1.3),("characters",1.0),("length",.4),("author",.7)):
            matched=a[kind]&b[kind]
            if matched:
                total+=importance*len(matched)/max(1,len(a[kind]|b[kind]))
                reasons.update(matched)
        return total,reasons
    for m in mods:
        if m["id"]==target_key or (target_catalog and (m.get("metadata") or {}).get("catalog_id")==target_catalog):continue
        n,source=evaluated_score(m,tiers)
        if n is None:continue
        w,matched=weight_for(attributes(m))
        scores.append((n,w*(1 if source=="note" else .75),matched))
    if len(scores)<2:return None
    avg=sum(n for n,_,_ in scores)/len(scores)
    close=[(n,w,i) for n,w,i in scores if w>0]
    if not close:return None
    weight=sum(w for _,w,_ in close)
    score=(sum(n*w for n,w,_ in close)+avg*.85)/(weight+.85)
    # Learn from genuine forecasts saved before the user's score was known.
    residuals=[]
    for mid,record in (history or {}).items():
        if mid==target_key:continue
        if type(record.get("actual")) in (int,float) and type(record.get("predicted")) in (int,float):
            residuals.append(record["actual"]-record["predicted"])
    correction=max(-1.25,min(1.25,sum(residuals)/(len(residuals)+4))) if len(residuals)>=3 else 0
    score+=correction
    reasons=sorted(set().union(*(i for _,_,i in close)))
    return {"score":round(max(0,min(10,score)),1),"samples":len(close),"confidence":"modérée" if len(close)>=4 else "faible","similar":reasons[:6],"calibrated":len(residuals)>=3,"correction":round(correction,2)}

def taste_analysis(mods,tiers,history):
    group={k:{} for k in ("genres","characters","length","author")}
    explicit=0;ranked=0
    for m in mods:
        score,kind=evaluated_score(m,tiers)
        if score is None:continue
        explicit+=kind=="note";ranked+=kind=="tier"
        for dimension,labels in attributes(m).items():
            for label in labels:
                row=group[dimension].setdefault(label,{"label":label,"scores":[],"notes":0,"tier_count":0,"seconds":0})
                row["scores"].append(score);row["notes"]+=kind=="note";row["tier_count"]+=kind=="tier";row["seconds"]+=max(0,m.get("play_seconds",0))
    groups={}
    for dimension,items in group.items():
        result=[]
        for row in items.values():
            values=row.pop("scores")
            row["count"]=len(values);row["mean"]=round(sum(values)/len(values),1)
            result.append(row)
        groups[dimension]=sorted(result,key=lambda r:(-r["mean"],-r["count"],r["label"]))[:20]
    actual=[]
    byid={m["id"]:m for m in mods}
    for mid,r in history.items():
        if type(r.get("predicted")) not in (int,float):continue
        entry={"id":mid,"title":byid.get(mid,{}).get("title",r.get("title","Mod")),"predicted":r["predicted"],"at":r.get("at",0),"samples":r.get("samples",0)}
        if type(r.get("actual")) in (int,float):
            entry.update(actual=r["actual"],actual_at=r.get("actual_at",0),error=round(r["actual"]-r["predicted"],1))
        actual.append(entry)
    compared=sorted([r for r in actual if "actual" in r],key=lambda r:r["actual_at"],reverse=True)
    mae=round(sum(abs(r["error"]) for r in compared)/len(compared),2) if compared else None
    return {"groups":groups,"explicit":explicit,"tier_count":ranked,"predictions":sorted(actual,key=lambda r:r["at"],reverse=True)[:150],"compared":compared[:150],"mae":mae,"comparison_count":len(compared),
            "average_error":round(sum(r["error"] for r in compared)/len(compared),2) if compared else None}

def analytics(mods,tiers,sessions):
    distribution=[0]*11
    for m in mods:
        n=m.get("rating")
        if type(n) in (int,float) and 0<=n<=10:distribution[min(10,int(n))]+=1
    months={}
    def month(key):return months.setdefault(key,{"seconds":0,"sessions":0,"finished":0,"mods":{}})
    for r in sessions:
        if not r.get("started"):continue
        try:
            start=float(r["started"]);end=start+max(0,int(r.get("seconds",0)))
            key=dt.datetime.fromtimestamp(start).strftime("%Y-%m")
            month(key)["sessions"]+=1
            cursor=start
            while cursor<end:
                local=dt.datetime.fromtimestamp(cursor)
                year=local.year+(local.month==12);mo=local.month%12+1
                boundary=dt.datetime(year,mo,1).timestamp()
                cutoff=min(end,boundary)
                amount=max(0,int(cutoff-cursor));entry=month(local.strftime("%Y-%m"))
                entry["seconds"]+=amount;mid=r["mod_id"];entry["mods"][mid]=entry["mods"].get(mid,0)+amount
                if cutoff<=cursor:break
                cursor=cutoff
        except (ValueError,TypeError,OverflowError,OSError):continue
    for m in mods:
        date=m.get("personal",{}).get("completed_date","")
        if m.get("status")=="Terminé" and re.fullmatch(r"\d{4}-\d{2}-\d{2}",date):month(date[:7])["finished"]+=1
    month(dt.date.today().strftime("%Y-%m"))
    byid={m["id"]:m for m in mods}
    for v in months.values():
        top=max(v["mods"],key=v["mods"].get) if v["mods"] else None
        v["top_title"]=byid.get(top,{}).get("title","—")
        v["played"]=len(v["mods"]);del v["mods"]
    totals={"minutes":0,"low":0,"high":0,"known":0,"unknown":0}
    for m in mods:
        if m.get("status")=="Terminé":continue
        e=estimate(m.get("metadata",{}))
        if not e:totals["unknown"]+=1;continue
        totals["known"]+=1
        elapsed=m.get("play_seconds",0)//60 if m.get("status")=="En cours" else 0
        for k in ("minutes","low","high"):totals[k]+=max(0,e[k]-elapsed)
    return {"distribution":distribution,"months":months,"remaining":totals}

# Public download transport: HTTPS only, no cookies, credentials, proxy or local network.
def validate_public_url(url):
    url=clean_url(url)
    if not url:raise ValueError("Utilise un lien HTTPS public.")
    host=u.urlsplit(url).hostname
    if host.lower().endswith((".local",".localhost")) or host.lower()=="localhost":raise ValueError("Les liens locaux sont refusés.")
    public_addresses(host)
    return url

def public_addresses(host):
    try:
        addr=socket.getaddrinfo(host,443,type=socket.SOCK_STREAM)
    except OSError as e:raise ValueError("Le domaine est inaccessible.") from e
    ips=[ipaddress.ip_address(a[4][0].split("%")[0]) for a in addr]
    if not ips or any(not ip.is_global or ip.is_multicast or getattr(ip,"ipv4_mapped",None) for ip in ips):
        raise ValueError("Les adresses privées ou locales sont refusées.")
    return addr

def public_socket(address,timeout,source_address=None):
    """Connect only to a validated sockaddr, preserving hostname for TLS/SNI."""
    host,port=address
    if port!=443 or source_address:raise ValueError("Port ou interface non autorisé.")
    failure=None
    for family,kind,proto,_,endpoint in public_addresses(host):
        sock=socket.socket(family,kind,proto)
        try:
            sock.settimeout(timeout)
            sock.connect(endpoint)
            return sock
        except OSError as exc:
            sock.close()
            failure=exc
    raise failure

class PublicConnection(http.client.HTTPSConnection):
    def __init__(self,*args,**kwargs):
        super().__init__(*args,**kwargs)
        self._create_connection=public_socket

class PublicHTTPS(req.HTTPSHandler):
    def https_open(self,request):
        return self.do_open(PublicConnection,request)

class PublicRedirect(req.HTTPRedirectHandler):
    def redirect_request(self,r,fp,code,msg,headers,newurl):
        redirected=super().redirect_request(r,fp,code,msg,headers,validate_public_url(newurl))
        if redirected and r.get_method()=="HEAD":redirected.method="HEAD"
        return redirected

def open_public(url,timeout=25,cookies=None,extra_headers=None,method="GET"):
    handlers=[req.ProxyHandler({}),PublicRedirect(),PublicHTTPS()]
    if cookies is not None:handlers.append(req.HTTPCookieProcessor(cookies))
    opener=req.build_opener(*handlers)
    return opener.open(req.Request(validate_public_url(url),method=method,headers={"User-Agent":"Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 DokiShelf/3.0.0-beta.1","Accept-Language":"en-US,en;q=0.9",**(extra_headers or {})}),timeout=timeout)

_probes=threading.BoundedSemaphore(2)

def check_link(row):
    # A missing primary must not hide a working download mirror.
    candidates=[row.get('download'),*(row.get('download_alternatives') or [])]
    urls=list(dict.fromkeys(filter(None,map(clean_url,candidates))))
    if not urls:return _check_one("")
    fallback=None
    for url in urls:
        result=_check_one(url)
        if result['status'] in ('reachable','busy'):return result
        if fallback is None or result['status']=='unknown':fallback=result
    return fallback

def _check_one(url):
    # A reachable landing page is not proof of a usable archive.
    result={"url":url,"checked":int(time.time()),"code":0,"status":"missing"}
    if not url:return result
    if not _probes.acquire(False):return dict(result,status="busy")
    try:
        for method in ("HEAD","GET"):
            try:
                with open_public(url,timeout=6,method=method,extra_headers={"Range":"bytes=0-0"} if method=="GET" else {}) as response:
                    return dict(result,code=response.status,status="reachable" if 200<=response.status<300 else "unknown")
            except urlerror.HTTPError as exc:
                exc.close()
                if method=="HEAD" and exc.code in (403,404,405,410,501):continue
                return dict(result,code=exc.code,status="unavailable" if exc.code in (404,410) else "unknown")
            except (OSError,ValueError,http.client.HTTPException):
                return dict(result,status="unknown")
    finally:_probes.release()

class Page(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True);self.links=[];self.blocks=[];self.images=[];self.og_image="";self.anchor=None;self.stack=[];self.skip=0
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag=="meta" and (a.get("property") or a.get("name")) in ("og:image","twitter:image") and a.get("content"):self.og_image=a["content"]
        if tag=="img":
            for k in ("src","data-src"):
                if a.get(k):self.images.append((a[k],a.get("alt","")))
        if tag in ("script","style"):self.skip+=1
        if tag=="a" and a.get("href"):
            self.anchor=[a.get("href"),a.get("id","")," ".join(str(a.get(k) or "") for k in ("aria-label","title","class"))]
        if tag=="img" and self.anchor:self.anchor[2]+=" "+str(a.get("alt") or "")
        if tag in ("h1","h2","h3","h4","h5","h6","p","span","div","li","dt","dd"):
            self.stack.append([tag,[]])
    def handle_data(self,data):
        if self.skip:return
        if self.anchor:self.anchor[2]+=" "+data
        if data.strip():
            for block in self.stack[-15:]:
                if len(block[1])<150:block[1].append(data)
    def handle_endtag(self,tag):
        if tag in ("script","style"):self.skip=max(0,self.skip-1)
        if tag=="a" and self.anchor:self.links.append(self.anchor);self.anchor=None
        for i in range(len(self.stack)-1,-1,-1):
            if self.stack[i][0]==tag:
                entry=self.stack[i]
                t=" ".join(" ".join(entry[1]).split())
                if t and len(t)<300:self.blocks.append((tag,t))
                del self.stack[i:];break

def html_page(url):
    with open_public(url) as r:
        raw=r.read(3*1024**2+1)
        if len(raw)>3*1024**2:raise ValueError("Page trop volumineuse.")
        p=Page();p.feed(raw.decode("utf-8",errors="replace"));return p,r.geturl()

def archive_kind(first):
    if first.startswith((b"PK\x03\x04",b"PK\x05\x06",b"PK\x07\x08")):return "zip"
    if first.startswith((b"Rar!\x1a\x07\x00",b"Rar!\x1a\x07\x01\x00")):return "rar"
    return ""

def drive_folder_id(url):
    a=u.urlsplit(url)
    m=re.fullmatch(r"/drive/(?:u/[0-9]+/)?folders/([A-Za-z0-9_-]{8,160})/?",a.path)
    if a.hostname=="drive.google.com" and m:return m[1]
    return ""

def download_option(url):
    """Classify public links without contacting the provider. Never bypass sign-in or bot checks."""
    url=clean_url(url)
    if not url:return None
    a=u.urlsplit(url);host=a.hostname.lower();path=u.unquote(a.path);query=u.parse_qs(a.query)
    if re.search(r"\.(?:apk|exe|7z|dmg|msi)(?:/|$)",path,re.I):return None
    mode="integrated";label=host
    if host in ("mediafire.com","www.mediafire.com"):
        if path.startswith("/folder/"):mode="browser";label="MediaFire (dossier)"
        elif re.match(r"^/(?:file|file_premium|download)/[^/]+",path) or (path=="/" and re.fullmatch(r"[A-Za-z0-9]+",a.query)):label="MediaFire"
        else:return None
    elif re.fullmatch(r"download[0-9]*\.mediafire\.com",host):label="MediaFire (archive)"
    elif host in ("drive.google.com","drive.usercontent.google.com"):
        label="Google Drive"
        m=re.match(r"^/file/d/([A-Za-z0-9_-]+)(?:/|$)",path)
        fid=m[1] if m else (query.get("id") or [""])[0]
        if drive_folder_id(url):label="Google Drive (dossier public)"
        elif "/folders/" in path or not re.fullmatch(r"[A-Za-z0-9_-]{8,160}",fid):mode="browser";label="Google Drive (page)"
    elif host in ("reddit.com","www.reddit.com","docs.google.com","gamebanana.com","www.gamebanana.com","steamcommunity.com","sites.google.com","1drv.ms","www.monikaafterstory.com","mega.nz","mega.co.nz","www.mega.nz","www.mega.co.nz","nexusmods.com","www.nexusmods.com","itch.io","www.itch.io") or host.endswith(".itch.io"):
        mode="browser";label=host
    elif host in ("dropbox.com","www.dropbox.com","dl.dropboxusercontent.com"):label="Dropbox"
    elif host=="github.com" and "/releases/download/" not in path:
        mode="browser";label="GitHub (page)"
    elif host in ("dokimods.me","www.dokimods.me","ddmc.site","www.ddmc.site") and valid_catalog_page(a):
        mode="browser";label="Page du mod"
    filename=next((part for part in reversed(path.split("/")) if part.lower().endswith((".zip",".rar"))),"")
    return {"url":url,"label":label,"mode":mode,"filename":filename[:160]}

def mediafire_direct(p,final):
    # Ignore advertising, diagnostic and repair links. Use the actual public file button only.
    candidates=[]
    for href,id,title in p.links:
        link=clean_url(u.urljoin(final,href))
        if not link:continue
        parsed=u.urlsplit(link)
        if not re.fullmatch(r"download[0-9]*\.mediafire\.com",parsed.hostname or ""):continue
        if id=="downloadButton" or (re.search(r"\bdownload\b",title,re.I) and not re.search(r"repair|diagnostic|faster|ultra",title,re.I)):
            if download_option(link):candidates.append((id!="downloadButton",link))
    return sorted(candidates)[0][1] if candidates else ""

def public_page_links(url):
    """Find explicit public download buttons; support archive and provider links in mod pages."""
    p,final=html_page(url)
    if u.urlsplit(final).hostname in ("mediafire.com","www.mediafire.com"):
        direct=mediafire_direct(p,final)
        return [direct] if direct else []
    result=[]
    for href,id,title in p.links:
        link=clean_url(u.urljoin(final,href));opt=download_option(link)
        if not opt or link==final:continue
        parsed=u.urlsplit(link);path=u.unquote(parsed.path)
        explicit=id=="downloadButton" or bool(re.search(r"\b(download|télécharger|telecharger|descargar)\b",title,re.I))
        recognizable=bool(re.search(r"\.(?:zip|rar)$",path,re.I)) or (opt["label"] in ("MediaFire","Google Drive","Google Drive (dossier/page)","Dropbox") and valid_catalog_page(u.urlsplit(final)))
        if (explicit or recognizable) and not re.search(r"diagnostic|repair|faster|ultra|download app|download ddlc",title,re.I) and link not in result:result.append(link)
    return result[:12]

def catalog_download_options(row):
    if manual_only(row):return {"links":[],"warning":"Manual ZIP import only."}
    # Keep known working public landing links even when the catalog page is temporarily unavailable.
    links=[];warning=""
    if row.get("download"):links.append(row["download"])
    links.extend(row.get("download_alternatives") or [])
    # The spreadsheet supplies its own file links. Only parse known mod listings,
    # never unrelated posts or the full spreadsheet as if they were file pages.
    if row.get("page") and valid_catalog_page(u.urlsplit(row["page"])):
        try:links.extend(public_page_links(row["page"]))
        except (OSError,ValueError) as e:warning="La page source n’a pas pu être lue : "+download_error(e)
    options=[];seen=set()
    for link in links:
        opt=download_option(link)
        if opt and opt["url"] not in seen:options.append(opt);seen.add(opt["url"])
    for opt in options:
        opt["platform"]=drive_platform(opt.get("filename") or u.unquote(u.urlsplit(opt["url"]).path))
        if opt["platform"] in ("mobile","other"):opt["mode"]="browser"
    options.sort(key=lambda opt:(opt["mode"]!="integrated",_pc_rank(opt.get("filename",""),opt["platform"])))
    if options and options[0]["mode"]=="integrated" and options[0]["platform"]=="pc":
        options[0]["recommended"]=True
    return {"links":[x["url"] for x in options],"options":options,"warning":warning,"note":row.get("download_note","")}

def direct_file_url(url):
    opt=download_option(url)
    if not opt:raise ValueError("Lien invalide ou format non pris en charge (ZIP ou RAR uniquement).")
    if opt["mode"]=="browser":raise ValueError("Cette page doit être ouverte dans le navigateur. Télécharge l’archive ZIP ou RAR, puis importe-la dans DokiShelf.")
    a=u.urlsplit(url)
    if a.hostname=="drive.google.com":
        if drive_folder_id(url):raise ValueError("Un dossier Drive doit être téléchargé fichier par fichier.")
        m=re.match(r"^/file/d/([A-Za-z0-9_-]+)(?:/|$)",a.path)
        query=u.parse_qs(a.query);fid=m[1] if m else query["id"][0]
        params={"export":"download","id":fid}
        if query.get("resourcekey"):params["resourcekey"]=query["resourcekey"][0]
        return "https://drive.google.com/uc?"+u.urlencode(params)
    if a.hostname in ("dropbox.com","www.dropbox.com"):
        query=u.parse_qsl(a.query,keep_blank_values=True);query=[(k,v) for k,v in query if k not in ("dl","raw")];query.append(("dl","1"))
        return u.urlunsplit(a._replace(query=u.urlencode(query),fragment=""))
    return url

class DriveSizeConfirmation(Exception):pass

class DriveForm(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.form=None;self.fields={};self.text=[];self.in_form=False;self.skip=0;self.invalid=False
    def handle_starttag(self,tag,attrs):
        a=dict(attrs)
        if tag in ("script","style","noscript","template"):self.skip+=1;return
        if self.skip:return
        if tag=="form" and a.get("id")=="download-form" and a.get("method","get").lower()=="get":
            if self.form is not None:self.invalid=True
            self.form=a.get("action","");self.in_form=True
        if tag=="input" and self.in_form and a.get("type","").lower()=="hidden" and a.get("name") and a.get("value") is not None:
            if a["name"] in self.fields:self.invalid=True
            self.fields[a["name"]]=a["value"]
    def handle_endtag(self,tag):
        if tag in ("script","style","noscript","template"):self.skip=max(0,self.skip-1);return
        if not self.skip and tag=="form":self.in_form=False
    def handle_data(self,data):
        if not self.skip:self.text.append(data)

def google_size_confirmation(raw,final,original):
    final_host=u.urlsplit(final).hostname
    if final_host not in ("drive.google.com","drive.usercontent.google.com"):return ""
    first=u.urlsplit(original);match=re.match(r"^/file/d/([A-Za-z0-9_-]+)(?:/|$)",first.path)
    fid=match[1] if match else (u.parse_qs(first.query).get("id") or [""])[0]
    if first.hostname not in ("drive.google.com","drive.usercontent.google.com") or not re.fullmatch(r"[A-Za-z0-9_-]{8,160}",fid):return ""
    p=DriveForm();p.feed(raw.decode("utf-8","replace"))
    text=" ".join(" ".join(p.text).casefold().split()).replace("’","'")
    # Scripts/styles may contain unrelated UI strings about abuse and viruses.
    # Only normal visible size-warning text is considered; never approve actual
    # malware/abuse, access restrictions, CAPTCHA, quota or a login.
    en=("scan" in text and "virus" in text and ("too large" in text or "maximum size" in text))
    fr=("analys" in text and "antivirus" in text and ("taille maximale" in text or "trop volumineux" in text))
    if not (en or fr) or p.invalid:return ""
    if any(w in text for w in ("malware","violation","abuse","infected","dangerous file","access denied","captcha","quota exceeded","logiciel malveillant","fichier infecté","accès refusé","quota dépassé","abus signalé")):return ""
    action=clean_url(u.urljoin(final,p.form or ""));target=u.urlsplit(action)
    if target.hostname!="drive.usercontent.google.com" or target.path!="/download" or target.query or target.fragment:return ""
    if p.fields.get("id")!=fid or not p.fields.get("confirm") or set(p.fields)-{"id","export","confirm","uuid","resourcekey","authuser"}:return ""
    if p.fields.get("export","download")!="download" or p.fields.get("authuser") not in (None,"","0"):return ""
    if any(len(v)>1024 or any(ord(c)<32 for c in v) for v in p.fields.values()):return ""
    return action+"?"+u.urlencode(p.fields)

@contextmanager
def archive_response(url,allow_drive_size=False,event=None,raw_file=False):
    """Resolve public hosting pages without treating HTML as an archive."""
    original=url;url=direct_file_url(url);cookies=http.cookiejar.CookieJar();seen=set()
    for _ in range(4):
        if event and event.is_set():raise InterruptedError()
        if url in seen:raise ValueError("La page de téléchargement tourne en boucle. Utilise le navigateur.")
        seen.add(url)
        # For MediaFire, get the actual public file button in the same unauthenticated session.
        with open_public(url,35,cookies) as r:
            first=r.read(8);kind=archive_kind(first)
            if kind:
                yield r,first,kind
                return
            # Loose files in a listed public folder are accepted only from a
            # genuine HTTP attachment, never a provider HTML page.
            disposition=r.headers.get("Content-Disposition","").lower()
            ctype=r.headers.get("Content-Type","").lower()
            if raw_file and disposition.startswith("attachment") and "text/html" not in ctype and "application/xhtml" not in ctype and not first.lstrip().startswith(b"<"):
                yield r,first,"file"
                return
            if "html" not in r.headers.get("Content-Type","").lower() and not first.lstrip().startswith(b"<"):
                raise ValueError("Le fichier n’est pas une archive ZIP ou RAR. Vérifie le format et le lien.")
            raw=first+r.read(3*1024**2)
            if len(raw)>3*1024**2:raise ValueError("Page de téléchargement trop volumineuse.")
            final=r.geturl();host=u.urlsplit(final).hostname
            if host in ("mediafire.com","www.mediafire.com"):
                p=Page();p.feed(raw.decode("utf-8","replace"));direct=mediafire_direct(p,final)
                if direct:url=direct;continue
                raise ValueError("MediaFire ne fournit pas de lien d’archive accessible. Ouvre la page du fichier dans le navigateur.")
            direct=google_size_confirmation(raw,final,original)
            if direct:
                if not allow_drive_size:raise DriveSizeConfirmation("Google Drive ne peut pas analyser ce gros fichier. Confirme seulement si tu fais confiance à l’auteur ; le fichier ne sera pas lancé automatiquement.")
                notice=getattr(event,"drive_notice",None)
                if notice:notice()
                url=direct;allow_drive_size=False;continue
            if host in ("drive.google.com","drive.usercontent.google.com","accounts.google.com"):
                raise ValueError("Google Drive exige une permission ou une autre confirmation. Ouvre le lien dans le navigateur et importe l’archive obtenue.")
            raise ValueError("L’hébergeur renvoie une page au lieu de l’archive. Ouvre le lien dans le navigateur, puis importe le ZIP ou RAR obtenu.")
    raise ValueError("Impossible de résoudre le lien d’archive. Utilise le navigateur.")


MAX_FOLDER_ENTRIES=49
MAX_FOLDER_FILES=1000
MAX_FOLDER_DIRS=150

class DriveFolderPage(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True);self.stack=[];self.entries=[];self.current=None;self.list_seen=False;self.bad=False
    def handle_starttag(self,tag,attrs):
        a=dict(attrs);classes=set(a.get("class","").split())
        if a.get("id")=="flip-contents" or "flip-contents" in classes:self.list_seen=True
        if tag=="div":
            if "flip-entry" in classes:
                if self.current:self.bad=True
                self.current={"id":a.get("id",""),"url":"","title":"","modified":""}
                self.stack.append("entry")
            elif self.current:self.stack.append("title" if "flip-entry-title" in classes else "modified" if "flip-entry-last-modified" in classes else "div")
        if tag=="a" and self.current and a.get("href"):
            if self.current["url"]:self.bad=True
            self.current["url"]=a["href"]
    def handle_data(self,data):
        if self.current and "title" in self.stack:self.current["title"]+=data
        if self.current and "modified" in self.stack:self.current["modified"]+=data
    def handle_endtag(self,tag):
        if tag=="div" and self.current and self.stack:
            kind=self.stack.pop()
            if kind=="entry":self.entries.append(self.current);self.current=None
    def finish(self,browse_only=False):
        limit=1000 if browse_only else MAX_FOLDER_ENTRIES
        if not self.list_seen or self.current or self.bad or not self.entries or len(self.entries)>limit:
            raise ValueError("La liste publique Drive est vide, inaccessible ou trop grande pour être vérifiée. Ouvre le dossier dans le navigateur.")
        return self.entries

def safe_drive_name(name):
    name=name.strip()
    if not name or name in (".","..") or len(name)>240 or name.endswith(("."," ")) or re.search(r'[<>:"/\\|?*\x00-\x1f]',name) or re.fullmatch(r"(?i)(?:CON|PRN|AUX|NUL|COM[1-9]|LPT[1-9])(?:\..*)?",name):
        raise ValueError("Nom incompatible dans le dossier Drive ; import interrompu.")
    return name

def drive_folder_entries(url,browse_only=False):
    url=clean_url(url)
    fid=drive_folder_id(url)
    if not fid:raise ValueError("Lien de dossier Google Drive invalide.")
    query={"id":fid}
    key=(u.parse_qs(u.urlsplit(url).query).get("resourcekey") or [""])[0]
    if key:query["resourcekey"]=key
    with open_public("https://drive.google.com/embeddedfolderview?"+u.urlencode(query),35) as r:
        if u.urlsplit(r.geturl()).hostname!="drive.google.com" or u.urlsplit(r.geturl()).path!="/embeddedfolderview":
            raise ValueError("Le dossier Drive n’est pas accessible publiquement.")
        raw=r.read(3*1024**2+1)
        if len(raw)>3*1024**2:raise ValueError("Liste Drive trop volumineuse.")
    p=DriveFolderPage();p.feed(raw.decode("utf-8","replace"))
    rows=p.finish(browse_only);seen=set();out=[]
    for row in rows:
        href=clean_url(row["url"]);a=u.urlsplit(href)
        folder=drive_folder_id(href)
        match=re.fullmatch(r"/file/d/([A-Za-z0-9_-]{8,160})/view/?",a.path)
        item_id=folder or (match[1] if match else "")
        if a.hostname!="drive.google.com" or not item_id or row["id"]!="entry-"+item_id:
            if browse_only:
                out.append((str(row["title"])[:240] or "Fichier non pris en charge","",False,str(row["modified"]).strip()[:40]));continue
            raise ValueError("Type de fichier Drive non reconnu ; import interrompu.")
        try:name=safe_drive_name(row["title"])
        except ValueError:
            if browse_only:
                out.append((str(row["title"])[:240],"",False,str(row["modified"]).strip()[:40]));continue
            raise
        ident=name.casefold()
        if ident in seen and not browse_only:raise ValueError("Noms de fichiers Drive en double.")
        seen.add(ident);out.append((name,href,bool(folder),str(row["modified"]).strip()[:40]) if browse_only else (name,href,bool(folder)))
    return out

def drive_platform(name):
    """Hints from filenames only, never infer an archive's actual platform."""
    low=unicodedata.normalize("NFKC",name).casefold()
    pc=bool(re.search(r"(?:windows|renpy[78]mod|(?<![a-z])(?:pc|win(?:32|64)?)(?![a-z]))",low))
    mobile=bool(re.search(r"(?:android|mobile|\.apk$|(?<![a-z])ios(?![a-z]))",low))
    other=bool(re.search(r"(?<![a-z])(?:macos|mac|osx|linux)(?![a-z])|\.dmg$",low))
    if mobile and not pc:return "mobile"
    if other and not pc:return "other"
    if pc:return "pc"
    return "unknown"

def _pc_rank(name,platform):
    """Use explicit filename hints only. Prefer stable Windows builds to patches."""
    title=unicodedata.normalize("NFKC",name).casefold()
    unstable=bool(re.search(r"(?:^|[^a-z])(?:patch|update|hotfix|beta|alpha|demo|preview|android|mobile)(?:[^a-z]|$)",title))
    version=re.search(r"(?:^|[^a-z0-9])v?(\d{1,4})\.(\d{1,4})(?:\.(\d{1,4}))?(?:[^0-9]|$)",title)
    numbers=tuple(-int(x or 0) for x in version.groups()) if version else (0,0,0)
    return ({"pc":0,"unknown":1,"other":2,"mobile":3}.get(platform,1),unstable,numbers)


def archive_size(url):
    """A metadata-only request. Do not fetch a body, page, or confirmation form."""
    link=Downloads._url(url)
    opt=download_option(link)
    if not opt or opt["mode"]!="integrated" or drive_folder_id(link):return None
    if not _probes.acquire(False):return None
    try:
        try:
            with open_public(direct_file_url(link),timeout=7,method="HEAD") as response:
                if response.status!=200:return None
                headers=response.headers
                ctype=headers.get("Content-Type","").lower().split(";")[0].strip()
                if ctype.startswith("text/") or ctype in ("application/json","application/xhtml+xml"):return None
                if headers.get("Content-Encoding","identity").lower()!="identity":return None
                archive=ctype in ("application/zip","application/x-zip-compressed","application/x-rar-compressed",
                                  "application/vnd.rar","application/octet-stream")
                filename=u.unquote(u.urlsplit(response.geturl()).path).lower()
                if not archive and not filename.endswith((".zip",".rar")) and not re.search(
                    r"\.(?:zip|rar)\b",headers.get("Content-Disposition",""),re.I):return None
                length=int(headers.get("Content-Length","0"))
                if 0<length<2**53:return length
        except (OSError,ValueError,TypeError,http.client.HTTPException):pass
    finally:_probes.release()
    return None


def drive_browse(url):
    """List a single public Drive directory; the user decides which child to import."""
    url=clean_url(url)
    if not drive_folder_id(url):raise ValueError("Lien de dossier Google Drive public invalide.")
    entries=drive_folder_entries(url,browse_only=True)
    rows=[]
    for name,href,folder,modified in entries:
        platform=drive_platform(name)
        kind="folder" if folder and href else "archive" if href and name.lower().endswith((".zip",".rar")) else "file"
        rows.append({"name":name,"url":href,"kind":kind,"platform":platform,"modified":modified,
                     "selectable":kind=="archive" and platform not in ("mobile","other")})
    archives=[r for r in rows if r["kind"]=="archive" or r["name"].lower().endswith((".apk",".7z",".dmg"))]
    folders=[r for r in rows if r["kind"]=="folder"]
    game=any(r["name"].lower()=="game" for r in folders)
    scripts=any(r["kind"]=="file" and r["url"] and r["name"].lower().endswith((".rpa",".rpy",".rpyc")) for r in rows)
    # A direct game folder or loose scripts are plausible mod roots. Never
    # auto-select a parent with multiple archives; let the user pick one.
    partial=len(rows)>MAX_FOLDER_ENTRIES
    distinct=len({r["name"].casefold() for r in rows})==len(rows)
    can_import=not partial and distinct and not archives and (game or scripts)
    rows.sort(key=lambda r:(0 if r["selectable"] else 1 if r["kind"]=="folder" else 2,
                           _pc_rank(r["name"],r["platform"]),r["name"].casefold()))
    if rows and rows[0]["selectable"] and rows[0]["platform"]=="pc" and not partial:
        rows[0]["recommended"]=not _pc_rank(rows[0]["name"],"pc")[1]
    return {"url":url,"entries":rows,"can_import_folder":can_import,"partial":partial}

def drive_folder_manifest(url,event):
    files=[];seen=set()
    def walk(link,parts):
        if event.is_set():raise InterruptedError()
        fid=drive_folder_id(link)
        if fid in seen or len(seen)>=MAX_FOLDER_DIRS or len(parts)>8:raise ValueError("Dossier Drive trop complexe ; import manuel nécessaire.")
        seen.add(fid)
        for name,href,folder in drive_folder_entries(link):
            if event.is_set():raise InterruptedError()
            path=parts+(name,)
            if folder:walk(href,path)
            else:
                files.append(("/".join(path),href))
                if len(files)>MAX_FOLDER_FILES:raise ValueError("Trop de fichiers dans le dossier Drive.")
    walk(url,())
    if not files:raise ValueError("Aucun fichier trouvé dans ce dossier Drive.")
    # Do not guess which version to use if the folder contains several mods,
    # bundles or mobile versions. A single archive plus documentation is fine.
    archives=[(name,href) for name,href in files if name.lower().endswith((".zip",".rar",".7z",".apk",".dmg"))]
    if archives:
        if len(archives)==1 and archives[0][0].lower().endswith((".zip",".rar")) and all((name,href)==archives[0] or name.lower().endswith((".txt",".md",".pdf")) for name,href in files):
            return ("archive",archives[0])
        raise ValueError("Ce dossier contient plusieurs archives ou versions. Choisis le lien exact de la version PC.")
    game_roots=set()
    for name,_ in files:
        parts=name.lower().split("/")
        if "game" in parts[:-1]:game_roots.add(tuple(parts[:parts.index("game")]))
    if len(game_roots)>1:raise ValueError("Plusieurs installations du jeu dans le dossier Drive. Choisis le dossier PC exact.")
    if not game_roots and not any(name.lower().endswith((".rpa",".rpy",".rpyc")) for name,_ in files):
        raise ValueError("Aucun fichier de mod Ren’Py trouvé dans ce dossier public.")
    return ("files",files)

def download_drive_folder(url,path,event,allow_drive_size,change,title):
    mode,items=drive_folder_manifest(url,event)
    if mode=="archive":
        name,href=items
        change(phase="Dossier Drive : archive PC détectée")
        with archive_response(href,allow_drive_size,event) as (r,first,kind):
            if kind not in ("zip","rar"):raise ValueError("Archive non reconnue.")
            count=0;length=int(r.headers.get("Content-Length","0") or "0")
            if length<0 or length>MAX_DOWNLOAD:raise ValueError("Archive trop volumineuse.")
            change(total=length)
            with path.open("wb") as out:
                count=stream_drive_file(r,first,out,event,count,length,change,path.parent)
        return Path(name).name,kind
    count=0;total=len(items)
    with zipfile.ZipFile(path,"w",compression=zipfile.ZIP_STORED,allowZip64=True) as z:
        for i,(name,href) in enumerate(items,1):
            if event.is_set():raise InterruptedError()
            change(phase=f"Dossier Drive : fichier {i}/{total} — {Path(name).name[:75]}",total=0)
            try:
                with archive_response(href,allow_drive_size,event,raw_file=True) as (r,first,kind):
                    length=int(r.headers.get("Content-Length","0") or 0)
                    if length<0 or count+length>MAX_DOWNLOAD:raise ValueError("Dossier trop volumineux (12 Go maximum).")
                    with z.open(name,"w",force_zip64=True) as out:
                        count=stream_drive_file(r,first,out,event,count,length,change,path.parent)
            except DriveSizeConfirmation as e:
                raise DriveSizeConfirmation(f"{Path(name).name} : {e}") from e
            except (ValueError,OSError) as e:
                raise ValueError(f"{Path(name).name} : {download_error(e)}") from e
    return (re.sub(r'[^\w .&()\-]+','_',title or "Mod")[:145]+".zip","zip")

def stream_drive_file(r,first,out,event,count,length,change,root):
    file_count=0;last=0;b=first
    if length and shutil.disk_usage(root).free<length+32*1024**2:raise ValueError("Espace disque insuffisant.")
    while b:
        if event.is_set():raise InterruptedError()
        count+=len(b);file_count+=len(b)
        if count>MAX_DOWNLOAD:raise ValueError("Dossier trop volumineux (12 Go maximum).")
        if file_count-last>=16*1024**2:
            if shutil.disk_usage(root).free<64*1024**2:raise ValueError("Espace disque insuffisant.")
            last=file_count
        out.write(b);change(bytes=count)
        b=r.read(1024*1024)
    if length and length!=file_count:raise ValueError("Téléchargement Drive incomplet.")
    return count

def download_error(e):
    if isinstance(e,urlerror.HTTPError):
        if e.code in (401,403,429):return "Le site bloque ou limite le téléchargement intégré (HTTP %s). Ouvre le lien dans le navigateur et importe le ZIP ou RAR."%e.code
        if e.code in (404,410):return "Lien supprimé ou expiré (HTTP %s). Cherche un autre lien sur la page du mod."%e.code
        return "Serveur indisponible (HTTP %s). Réessaie plus tard."%e.code
    if isinstance(e,(TimeoutError,socket.timeout)):return "Délai de connexion dépassé. Réessaie ou utilise le navigateur."
    if isinstance(e,urlerror.URLError):return "Connexion au site impossible. Vérifie Internet ou utilise le navigateur."
    return str(e)[:400] or "Erreur inconnue."

def valid_catalog_page(parsed):
    return ((parsed.hostname in ("dokimods.me","www.dokimods.me") and bool(re.fullmatch(r"/mods/[A-Za-z0-9_-]+/?",parsed.path))) or
            (parsed.hostname in ("ddmc.site","www.ddmc.site") and bool(re.fullmatch(r"/pages/mods/standard/[A-Za-z0-9_-]+/?",parsed.path))))
def artwork_from_page(page_parser,final,title):
    # Prefer the exact mod thumbnail/preview, not the site banner or screenshot.
    for src,alt in page_parser.images:
        if norm(title) in norm(alt) and re.search(r"thumbnail|preview|logo",alt,re.I):
            result=clean_url(u.urljoin(final,src))
            if result and "nothumbnail" not in result.lower():return result
    if page_parser.og_image:
        result=clean_url(u.urljoin(final,page_parser.og_image))
        if result and ("thumbnail" in result.lower() or "/mod_prevs/" in result or "/thumbs/" in result):return result
    return ""

def lookup_page(url):
    initial=u.urlsplit(url)
    if not valid_catalog_page(initial):raise ValueError("Utilise une page de mod DokiMods ou DDMC (PC).")
    p,final=html_page(url)
    parsed=u.urlsplit(final)
    if not valid_catalog_page(parsed):raise ValueError("Utilise la page publique d’un mod DokiMods ou DDMC (PC).")
    # Parse headlines directly using a dedicated lightweight parser when the page is server-rendered.
    title=next((t for tag,t in p.blocks if tag=="h1"),"")
    if not title or len(title)>150 or title.lower() in ("not found","404","mods","doki doki mods","page not found"):raise ValueError("Cette page n’expose pas ses métadonnées. Utilise le catalogue ou renseigne-les manuellement.")
    text=[t for _,t in p.blocks]
    length=next((d for d in DURATIONS if d in text),"")
    genres=[v for k,v in GENRES.items() if any(t.lower()==k for t in text)]
    status=next((x for x in ["Full Release","Demo Release","In Development","Cancelled"] if x in text),"")
    author=""
    for i,t in enumerate(text[:-1]):
        if t.lower() in ("created by","author","authors") and len(text[i+1])<150:
            author=text[i+1];break
    row={"id":("ddmc-" if parsed.hostname.endswith("ddmc.site") else "")+parsed.path.strip("/").split("/")[-1],"title":title,"author":author,"length":length,"status":status,"genres":genres,"characters":[],"page":final,"art_url":artwork_from_page(p,final,title)}
    versions=set()
    for i,t in enumerate(text):
        match=re.fullmatch(r"(?i)(?:current |latest )?version\s*:?\s*v?(\d+\.\d+(?:\.\d+){0,2})",t)
        if match:versions.add(match[1])
        elif t.lower().rstrip(":") in ("version","latest version","current version") and i+1<len(text) and re.fullmatch(r"v?\d+\.\d+(?:\.\d+){0,2}",text[i+1],re.I):
            versions.add(text[i+1].lstrip("vV"))
    if len(versions)==1:row["version"]=versions.pop()
    return row

class Downloads:
    """One bounded FIFO per profile. No worker starts from restored queue data."""
    live=("queued","downloading","paused","importing","confirm_required")
    terminal=("done","error","cancelled")
    retry_delays=(1,3)
    checkpoint_bytes=16*1024**2

    @staticmethod
    def _checkpoint_size(meta,size):
        # Old, orderly pauses hashed the entire file. A crash can leave a
        # newer uncommitted tail after the last durable checkpoint.
        n=meta.get("verified_bytes",size)
        digest=meta.get("sha256")
        if (type(n) is not int or not 0<n<=size or not isinstance(digest,str)
                or not re.fullmatch("[a-f0-9]{64}",digest)):return 0
        return n

    @staticmethod
    def _commit(side,meta):
        tmp=side.with_suffix("."+uuid.uuid4().hex+".tmp")
        try:
            with tmp.open("x",encoding="utf-8") as f:
                json.dump(meta,f,ensure_ascii=True)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp,side)
        finally:tmp.unlink(missing_ok=True)

    def __init__(self,shelf):
        self.shelf=shelf
        self.lock=threading.RLock()
        self.import_lock=threading.Lock()
        self.jobs={}
        self.cancel={}
        self.order=[]
        self.finalizing=set()
        self.queue_file=shelf.root/"download-queue.json"
        self._restore()

    def _offline(self):
        return bool(self.shelf.state.get("journal3",{}).get("offline"))

    @staticmethod
    def _url(value):
        # Syntax checks only. DNS resolution and address pinning remain in open_public.
        url=clean_url(value) if isinstance(value,str) else ""
        if not url or re.search(r"\s",url):raise ValueError("Colle un lien HTTPS de téléchargement.")
        host=u.urlsplit(url).hostname.lower().rstrip(".")
        if not host or host=="localhost" or host.endswith((".localhost",".local")):
            raise ValueError("Lien local refusé / Local URL blocked")
        try:ip=ipaddress.ip_address(host)
        except ValueError:pass
        else:
            if not ip.is_global or ip.is_multicast:raise ValueError("Lien local refusé / Local URL blocked")
        return url

    @staticmethod
    def _plain(path):
        try:info=path.lstat()
        except FileNotFoundError:return
        if path.is_symlink() or getattr(info,"st_file_attributes",0)&1024 or path.is_file() and info.st_nlink!=1:
            raise ValueError("Lien ou jonction refusé / Unsupported link")

    @staticmethod
    def _row(key,url,title,catalog_id,source):
        name=re.sub(r"[^\w .&()\-]+","_",str(source or ""))[:145].strip(" .")
        return dict(id=key,url=url,title=str(title or "Nouveau mod")[:150],
                    source_name=name,catalog_id=str(catalog_id or "")[:160],
                    status="queued",bytes=0,total=0,speed=0,resumed=0,retries=0,
                    phase="En attente",stopping=False,cached=False,resumable=False)

    def _restore(self):
        try:
            self._plain(self.queue_file)
            data=load_json(self.queue_file,{})
        except (ValueError,OSError):return
        if not isinstance(data,dict) or data.get("format")!=1 or not isinstance(data.get("jobs"),list):return
        urls=set()
        for item in data["jobs"][:20]:
            if not isinstance(item,dict):continue
            key=item.get("id")
            if not isinstance(key,str) or not re.fullmatch("[a-f0-9]{32}",key) or key in self.jobs:continue
            try:url=self._url(item.get("url"))
            except ValueError:continue
            if url in urls:continue
            if manual_only({"title":item.get("title"),"id":item.get("catalog_id")}):continue
            row=self._row(key,url,item.get("title"),item.get("catalog_id"),item.get("source_name"))
            row.update(status="paused",phase="En pause",restored=True)
            try:
                path,side=self.cache_paths(url,create=False)
                meta=load_json(side,{})
                if isinstance(meta,dict) and meta.get("url")==url and path.is_file():
                    size=self._checkpoint_size(meta,path.stat().st_size)
                    total=meta.get("size")
                    if type(total)==int and 0<size<=total<=MAX_DOWNLOAD:
                        row.update(bytes=size,total=total,cached=bool(meta.get("complete") and size==total),
                                   resumable=bool(meta.get("validator") and size<total))
            except (ValueError,OSError):pass
            self.jobs[key]=row
            self.cancel[key]=threading.Event()
            self.order.append(key)
            urls.add(url)

    def _persist(self):
        # Persist only user requests. Never persist Drive size consent, cookies,
        # temporary redirect URLs or the authority to perform a future import.
        rows=[]
        for key in self.order:
            row=self.jobs[key]
            if row["status"] in self.live and row["status"]!="importing" and row.get("_intent")!="cancelled":
                rows.append({k:row[k] for k in ("id","url","title","catalog_id","source_name")})
        self._plain(self.queue_file)
        if not rows:
            self.queue_file.unlink(missing_ok=True)
            return
        tmp=self.queue_file.with_suffix("."+uuid.uuid4().hex+".tmp")
        try:
            with tmp.open("x",encoding="utf-8") as f:
                json.dump({"format":1,"jobs":rows},f,ensure_ascii=True)
                f.flush()
                os.fsync(f.fileno())
            os.replace(tmp,self.queue_file)
        finally:tmp.unlink(missing_ok=True)

    def list(self):
        with self.lock:
            result=[];pos=0;now=time.monotonic()
            keys=[key for key in self.order if self.jobs[key]["status"] in ("downloading","importing")]
            keys+=[key for key in self.order if self.jobs[key]["status"]=="queued"]
            keys+=[key for key in self.order if self.jobs[key]["status"] in ("paused","confirm_required")]
            keys+=[key for key in reversed(self.jobs) if self.jobs[key]["status"] in self.terminal]
            for key in keys:
                raw=self.jobs[key]
                row={k:v for k,v in raw.items() if not k.startswith("_")}
                if row["status"]=="queued":pos+=1
                row["size"]=row["total"]
                row["position"]=pos if row["status"]=="queued" else 0
                if row["status"]!="downloading" or now-raw.get("_tick",0)>4:row["speed"]=0
                result.append(row)
            return result

    def change(self,id,**kw):
        with self.lock:
            row=self.jobs[id]
            event=self.cancel[id]
            if row["status"]=="downloading" and (event.is_set() or self._offline()):raise InterruptedError()
            limit=self.shelf.state.get("care",{}).get("limit",0)
            delta=kw.get("bytes",0)-row["bytes"]
            previous=row.get("_tick")
            row.update(kw)
        if limit in (1,2,5,10,20,50) and previous and delta>0 and "total" not in kw:
            wait=min(2,delta/(limit*1024**2)-(time.monotonic()-previous))
            if wait>0 and event.wait(wait):raise InterruptedError()
        if "bytes" in kw:
            now=time.monotonic()
            with self.lock:
                if delta>0 and previous:
                    instant=delta/max(.001,now-previous)
                    row["speed"]=int(.7*row["speed"]+.3*instant if row["speed"] else instant)
                row["_tick"]=now

    def _drop(self,key):
        self.jobs.pop(key)
        self.cancel.pop(key,None)
        self.order.remove(key)

    def _dispatch(self):
        # Only the FIFO head can claim a free slot. Callers hold self.lock.
        for key in self.order:
            row=self.jobs[key]
            if row["status"]!="queued":continue
            if self._offline():
                row.update(status="paused",phase="En pause")
                continue
            if len(self.finalizing)>=3:return
            event=threading.Event()
            self.cancel[key]=event
            row.update(status="downloading",phase="Recherche du fichier",stopping=False)
            self.finalizing.add(row["url"])
            try:
                threading.Thread(target=self.run,args=(key,row["url"],row["title"],row["catalog_id"],
                                 event,row.get("_drive",False),row["source_name"]),daemon=True).start()
            except RuntimeError as exc:
                self.finalizing.discard(row["url"])
                row.update(status="paused",phase="En pause",error=str(exc))

    def _capacity(self,url):
        if self._offline():raise ValueError("Mode hors ligne / Offline")
        live=[r for r in self.jobs.values() if r["status"] in self.live]
        if url in self.finalizing or any(r["url"]==url for r in live):raise ValueError("Ce téléchargement est déjà en cours.")
        if len(live)>=20:raise ValueError("File pleine / Queue full")

    def start(self,url,title="",catalog_id="",allow_drive_size=False,source_name=""):
        if manual_only({"id":catalog_id,"title":title}):raise ValueError("Manual ZIP import only.")
        url=self._url(url)
        with self.lock:
            self._capacity(url)
            for key in list(self.jobs):
                if len(self.jobs)<40:break
                if self.jobs[key]["status"] in self.terminal:self._drop(key)
            key=uuid.uuid4().hex
            self.jobs[key]=self._row(key,url,title,catalog_id,source_name)
            self.jobs[key]["_drive"]=bool(allow_drive_size)
            self.order.append(key)
            self.cancel[key]=threading.Event()
            try:self._persist()
            except Exception:
                self._drop(key)
                raise
            self._dispatch()
            return key

    def _queue(self,key,drive=False):
        row=self.jobs[key]
        for k in ("_intent","_tick","error","restored"):row.pop(k,None)
        row.update(status="queued",phase="En attente",speed=0,resumed=0,retries=0,
                   stopping=False,_drive=drive or row.get("_drive",False))

    def _interrupt(self,key,goal):
        row=self.jobs[key]
        if row["status"]=="downloading":
            row.update(stopping=True,_intent=goal)
            self.cancel[key].set()
        else:
            row.update(status=goal,speed=0,phase="En pause" if goal=="paused" else "Annulé")
            self.cancel[key].set()

    def stop(self,id):
        with self.lock:
            if id not in self.jobs:raise ValueError("Téléchargement introuvable.")
            if self.jobs[id]["status"] in ("queued","paused","downloading","confirm_required"):
                self._interrupt(id,"cancelled")
                self._persist()
                self._dispatch()

    def control(self,action,id=""):
        with self.lock:
            if action in ("resume","resume_all","retry") and self._offline():raise ValueError("Mode hors ligne / Offline")
            if action not in ("clear","pause_all","resume_all"):
                row=self.jobs.get(id)
                if row is None:raise ValueError("Téléchargement introuvable.")
                status=row["status"]
            if action=="clear":
                for key in list(self.order):
                    if self.jobs[key]["status"] in self.terminal:self._drop(key)
            elif action=="pause_all":
                for key in self.order:
                    r=self.jobs[key]
                    if r["status"] in ("downloading","queued") and not r["stopping"]:self._interrupt(key,"paused")
            elif action=="resume_all":
                for key in self.order:
                    if self.jobs[key]["status"]=="paused":self._queue(key)
            elif action=="pause" and status in ("queued","downloading") and not row["stopping"]:
                self._interrupt(id,"paused")
            elif action=="resume" and status=="paused":
                self._queue(id)
                self.order.remove(id);self.order.append(id)
            elif action=="retry" and status in ("error","cancelled"):
                self._capacity(self._url(row["url"]))
                self._queue(id)
                self.order.remove(id);self.order.append(id)
            elif action=="first" and status=="queued":
                self.order.remove(id)
                idx=next((i for i,k in enumerate(self.order) if self.jobs[k]["status"]=="queued"),len(self.order))
                self.order.insert(idx,id)
            elif action=="remove" and status in (*self.terminal,"paused","confirm_required"):
                self._drop(id)
            else:raise ValueError("Action indisponible / Action unavailable")
            self._persist()
            self._dispatch()
            return {"ok":True,"id":id}

    def confirm(self,id):
        with self.lock:
            if self._offline():raise ValueError("Mode hors ligne / Offline")
            row=self.jobs.get(id)
            if not row or row["status"]!="confirm_required":raise ValueError("Cette confirmation n’est plus disponible.")
            self._queue(id,True)
            self.order.remove(id);self.order.append(id)
            self._persist()
            self._dispatch()
            return id

    def cache_paths(self,url,create=True):
        root=self.shelf.root/"download-cache"
        self._plain(root)
        if create:root.mkdir(exist_ok=True)
        key=hashlib.sha256(url.encode()).hexdigest()
        paths=(root/(key+".part"),root/(key+".json"))
        for path in paths:self._plain(path)
        return paths

    def trim_cache(self):
        with self.lock:
            root=self.shelf.root/"download-cache"
            self._plain(root)
            if not root.is_dir():return
            active={hashlib.sha256(r["url"].encode()).hexdigest() for r in self.jobs.values() if r["status"] in self.live}
            entries=sorted((p for p in root.glob("*.part") if re.fullmatch("[a-f0-9]{64}",p.stem) and p.stem not in active),key=lambda p:p.stat().st_mtime,reverse=True)
            total=0
            for i,p in enumerate(entries):
                self._plain(p)
                self._plain(p.with_suffix(".json"))
                total+=p.stat().st_size
                if i>=8 or total>24*1024**3 or time.time()-p.stat().st_mtime>30*86400:
                    p.unlink(missing_ok=True);p.with_suffix(".json").unlink(missing_ok=True)
    @staticmethod
    def _checksum(path):
        h=hashlib.sha256()
        with path.open("rb") as src:
            for chunk in iter(lambda:src.read(1024**2),b""):h.update(chunk)
        return h.hexdigest()

    @staticmethod
    def _transient(exc):
        if isinstance(exc,urlerror.HTTPError):return exc.code in (408,500,502,503,504)
        if isinstance(exc,urlerror.URLError):exc=exc.reason
        return isinstance(exc,(TimeoutError,ConnectionError,http.client.IncompleteRead))

    def run(self,id,url,title,catalog_id,event,allow_drive_size=False,source_name=""):
        with self.lock:
            if self.cancel.get(id) is not event or self.jobs[id]["status"]!="downloading":return
        result=dict(status="error",phase="Erreur")
        try:
            if u.urlsplit(url).hostname in ("drive.google.com","drive.usercontent.google.com"):
                # Only google_size_confirmation can recognise a size-only notice.
                allow_drive_size=True
                event.drive_notice=lambda:self.change(id,drive_unscanned=True)
            for attempt in range(len(self.retry_delays)+1):
                try:
                    if event.is_set() or self._offline():raise InterruptedError()
                    mod=self._transfer(id,url,title,catalog_id,event,allow_drive_size,source_name)
                    result=dict(status="done",phase="Importé",mod_id=mod["id"])
                    break
                except Exception as exc:
                    if (self.jobs[id]["status"]=="importing" or not self._transient(exc)
                            or attempt>=len(self.retry_delays)):raise
                    self.change(id,retries=attempt+1,speed=0,phase="Nouvelle tentative")
                    if event.wait(self.retry_delays[attempt]):raise InterruptedError()
        except DriveSizeConfirmation as exc:
            result=dict(status="confirm_required",phase="Confirmation requise",error=str(exc))
        except Exception as exc:
            result.update(error=download_error(exc))
        finally:
            with self.lock:
                row=self.jobs[id]
                if row["status"]!="importing" and (event.is_set() or self._offline()):
                    intent=row.get("_intent","paused")
                    result=dict(status=intent,phase="En pause" if intent=="paused" else "Annulé")
                row.update(result,stopping=False,speed=0)
                row.pop("_intent",None)
                self.finalizing.discard(url)
                try:self._persist()
                except (ValueError,OSError) as exc:row["queue_error"]=str(exc)[:300]
                self._dispatch()
            try:self.trim_cache()
            except (OSError,ValueError):pass

    def _transfer(self,id,url,title,catalog_id,event,allow_drive_size,source_name):
        path,side=self.cache_paths(url)
        metadata=load_json(side,{})
        if not isinstance(metadata,dict):metadata={}
        if metadata.get("url")!=url or not path.is_file():
            metadata={};path.unlink(missing_ok=True);side.unlink(missing_ok=True)
        changed=False
        keep=bool(metadata.get("validator") and path.is_file())
        self.change(id,bytes=0,total=0,resumed=0,cached=False,resumable=False,phase="Recherche du fichier")
        try:
            if drive_folder_id(url):
                keep=False
                path.unlink(missing_ok=True);side.unlink(missing_ok=True)
                self.change(id,phase="Lecture des fichiers du dossier Drive")
                filename,kind=download_drive_folder(url,path,event,allow_drive_size,lambda **kw:self.change(id,**kw),source_name or title)
                if kind=="rar" and not filename.lower().endswith(".rar"):filename=Path(filename).stem+".rar"
                if kind=="zip" and not filename.lower().endswith(".zip"):filename=Path(filename).stem+".zip"
            else:
                with archive_response(url,allow_drive_size,event) as (r,first,kind):
                    try:length=int(r.headers.get("Content-Length","0") or 0)
                    except ValueError:length=0
                    if length<0 or length>MAX_DOWNLOAD:raise ValueError("Archive trop volumineuse (12 Go maximum).")
                    if event.is_set() or self._offline():raise InterruptedError()
                    raw_name=u.unquote(u.urlsplit(r.geturl()).path.rsplit("/",1)[-1])
                    header=r.headers.get("Content-Disposition","")
                    match=re.search(r'filename\*?=(?:UTF-8\x27\x27)?["\']?([^;"\']+)',header,re.I)
                    if match:raw_name=u.unquote(match.group(1).strip())
                    filename=re.sub(r'[^\w .&()\-]+','_',Path(raw_name).name)[:160]
                    if not filename.lower().endswith("."+kind):
                        filename=re.sub(r'[^\w .&()\-]+','_',re.sub(r"(?i)\.(?:zip|rar)$","",source_name or title or "Mod"))[:145]+"."+kind
                    validator=r.headers.get("ETag","")
                    # An HTTP date alone cannot identify two same-size releases.
                    if not re.fullmatch(r'"[^"\x00-\x20\x7f]{1,512}"',validator):validator=""
                    offset=self._checkpoint_size(metadata,path.stat().st_size) if path.is_file() else 0
                    resource=hashlib.sha256(r.geturl().encode()).hexdigest()
                    same=(validator and length and 0<offset<=length and metadata.get("validator")==validator
                          and metadata.get("field")=="ETag" and metadata.get("size")==length
                          and metadata.get("kind")==kind and metadata.get("resource")==resource
                          and r.headers.get("Content-Encoding","identity").lower()=="identity")
                    digest=hashlib.sha256()
                    if same:
                        self.change(id,phase="Vérification de la reprise")
                        with path.open("rb") as src:
                            left=offset
                            while left:
                                if event.is_set() or self._offline():raise InterruptedError()
                                chunk=src.read(min(left,1024**2))
                                if not chunk:break
                                digest.update(chunk)
                                left-=len(chunk)
                        same=not left and digest.hexdigest()==metadata["sha256"]
                    resume=None
                    if same and offset<length:
                        if event.is_set() or self._offline():raise InterruptedError()
                        try:
                            candidate=open_public(r.geturl(),35,None,{"Range":f"bytes={offset}-","If-Range":validator})
                            if (getattr(candidate,"status",None)==206 and candidate.headers.get("Content-Range")==f"bytes {offset}-{length-1}/{length}"
                                and candidate.headers.get("ETag")==validator and candidate.geturl()==r.geturl()
                                and candidate.headers.get("Content-Encoding","identity").lower()=="identity"
                                and candidate.headers.get("Content-Length",str(length-offset))==str(length-offset)):
                                resume=candidate
                            else:candidate.close()
                        except (OSError,ValueError,TypeError,http.client.IncompleteRead) as exc:
                            # Retry temporary range failures with the verified prefix
                            # intact. Unsupported ranges still use the full response.
                            if self._transient(exc):raise
                    try:
                        # The user can pause while the range request is in flight.
                        # Check before a full-response fallback truncates the file.
                        if event.is_set() or self._offline():raise InterruptedError()
                        cached=bool(same and offset==length and metadata.get("complete") and path.stat().st_size==length)
                        if not resume and not cached:offset=0
                        if length and shutil.disk_usage(self.shelf.root).free<length-offset+32*1024**2:raise ValueError("Espace disque insuffisant.")
                        self.change(id,total=length,bytes=offset,resumed=offset,
                                    phase="Archive en cache" if cached else ("Reprise du téléchargement" if resume else "Téléchargement de l’archive"))
                        if not cached:
                            metadata={"url":url,"filename":filename,"title":title,"catalog_id":catalog_id,"kind":kind,
                                      "size":length,"validator":validator,"field":"ETag","resource":resource,"complete":False}
                            keep=bool(validator and length)
                            if not resume:
                                digest=hashlib.sha256()
                                self._commit(side,metadata)
                            count=last=saved=offset
                            with path.open("r+b" if resume else "wb") as out:
                                if resume:
                                    out.seek(offset)
                                    out.truncate()
                                changed=True
                                if not resume:
                                    out.write(first);count=len(first)
                                    digest.update(first)
                                self.change(id,bytes=count)
                                stream=resume or r
                                while True:
                                    if event.is_set() or self._offline():raise InterruptedError()
                                    b=stream.read(1024*1024)
                                    if event.is_set() or self._offline():raise InterruptedError()
                                    if not b:break
                                    count+=len(b)
                                    if count>MAX_DOWNLOAD or (length and count>length):
                                        keep=False;raise ValueError("Archive trop volumineuse ou taille incohérente.")
                                    if count-last>16*1024**2 and shutil.disk_usage(self.shelf.root).free<64*1024**2:raise ValueError("Espace disque insuffisant.")
                                    if count-last>16*1024**2:last=count
                                    out.write(b)
                                    digest.update(b)
                                    if keep and count<length and count-saved>=self.checkpoint_bytes:
                                        out.flush()
                                        os.fsync(out.fileno())
                                        metadata.update(verified_bytes=count,sha256=digest.hexdigest())
                                        self._commit(side,metadata)
                                        saved=count
                                    self.change(id,bytes=count)
                            if length and length!=count:raise ConnectionError("Téléchargement incomplet.")
                    finally:
                        if resume:resume.close()
            if kind=="zip" and not zipfile.is_zipfile(path):
                keep=False;raise ValueError("Le fichier reçu n’est pas un ZIP valide.")
            if kind=="rar":
                with path.open("rb") as f:
                    if archive_kind(f.read(8))!="rar":keep=False;raise ValueError("Le fichier reçu n’est pas un RAR valide.")
            metadata.update(url=url,filename=filename,title=title,catalog_id=catalog_id,kind=kind,
                            size=path.stat().st_size,complete=True,sha256=self._checksum(path))
            metadata["verified_bytes"]=metadata["size"]
            self._commit(side,metadata)
            keep=True
            self.change(id,phase="En attente d’import")
            with self.import_lock:
                with self.lock:
                    if event.is_set() or self._offline():raise InterruptedError()
                    self.jobs[id].update(status="importing",phase="Extraction et import",speed=0)
                    # Exit the recovery queue before handing off to the library.
                    self._persist()
                mod=self.shelf.import_mod(path,filename,catalog_id=catalog_id)
                keep=False
                return mod
        finally:
            try:
                if not keep:
                    path.unlink(missing_ok=True);side.unlink(missing_ok=True)
                elif path.is_file():
                    size=path.stat().st_size
                    if changed and not metadata.get("complete"):
                        if size==count:
                            metadata.update(verified_bytes=size,sha256=digest.hexdigest())
                            self._commit(side,metadata)
                    with self.lock:
                        saved=self._checkpoint_size(metadata,size)
                        total=metadata.get("size")
                        if type(total)==int and 0<saved<=total<=MAX_DOWNLOAD:
                            self.jobs[id].update(bytes=saved,total=total,
                                cached=bool(metadata.get("complete") and saved==size==total),
                                resumable=bool(metadata.get("validator") and saved<total))
            except (ValueError,OSError,TypeError):pass

