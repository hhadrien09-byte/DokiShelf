"""Appearance, attributed community scores, and local completed-mod quizzes."""
import datetime as dt
import hashlib
import math
import random
import re
import secrets
import time
import urllib.parse as u
from html.parser import HTMLParser
import discovery

THEMES=('sayori','yuri','monika','just','paper','midnight','sakura','festival','rain','oled','contrast',"default","natsuki","christmas","halloween","valentine")
LIBRARY_LAYOUTS=("list","grid","posters","books")
LIBRARY_SORTS=("default","title","added","time","rating","recent","language")
DEFAULT_APPEARANCE={"theme":"default","seasonal":False,"animations":True,"library_layout":"list","library_sort":"recent"}

def appearance(data):
    data=data if isinstance(data,dict) else {}
    return {"theme":data.get("theme") if data.get("theme") in THEMES else "default","seasonal":data.get("seasonal") is True,"animations":data.get("animations") is not False,"library_layout":data.get("library_layout") if data.get("library_layout") in LIBRARY_LAYOUTS else "list","library_sort":data.get("library_sort") if data.get("library_sort") in LIBRARY_SORTS else DEFAULT_APPEARANCE["library_sort"]}

def appearance_update(old,fields):
    if not isinstance(fields,dict):raise ValueError("Réglages d'apparence invalides.")
    result=appearance(old)
    if "theme" in fields:
        if fields["theme"] not in THEMES:raise ValueError("Thème inconnu.")
        result["theme"]=fields["theme"]
    for k in ("seasonal","animations"):
        if k in fields:
            if type(fields[k]) is not bool:raise ValueError("Réglage invalide.")
            result[k]=fields[k]
    for key,choices in (("library_layout",LIBRARY_LAYOUTS),("library_sort",LIBRARY_SORTS)):
        if key in fields:
            if fields[key] not in choices:raise ValueError("Préférence de bibliothèque invalide.")
            result[key]=fields[key]
    return result

# Public site snapshots checked on 2026-12-21; values are observed cached
# figures, not a live census. The scale is stars out of five.
SEED=[
    ("exit-music-redux","Exit Music Redux","doki-doki-exit-music-redux",3.8,41,["Doki Doki Exit Music: Redux"]),
    ("exit-music","Exit Music","doki-doki-exit-music",3.6,89,["Doki Doki Exit Music"]),
    ("blue-skies","Blue Skies","doki-doki-blue-skies",3.9,42,["Doki Doki Blue Skies"]),
    ("amor-fati","Amor Fati","doki-doki-amor-fati",2.0,7,["Doki Doki: Amor Fati"]),
    ("pink-eyes","Pink Eyes","doki-doki-pink-eyes",1.2,8,["Doki Doki Pink Eyes"]),
    ("purist","Purist","doki-doki-literature-club-purist-mod",3.3,22,["Purist Mod","Doki Doki Literature Club: Purist Mod"]),
    ("fallen-angel","Fallen Angel","doki-doki-fallen-angel",3.6,19,["Doki Doki Fallen Angel"]),
    ("salvation","Salvation","doki-doki-salvation",3.4,27,["Doki Doki Salvation"]),
    ("salvation-remake","Salvation Remake","doki-doki-salvation-remake",4.2,14,["Doki Doki Salvation Remake!"]),
    ("switcheroo","Switcheroo","doki-doki-switcheroo",4.0,5,["Doki Doki Switcheroo"]),
]
SEED_ROWS=[{"id":i,"title":t,"aliases":a,"url":"https://backloggd.com/games/"+slug+"/","stars":s,"votes":n,"observed":"2026-12-21","origin":"snapshot"} for i,t,slug,s,n,a in SEED]
def title_keys(value):
    keys=discovery.title_variants(value)
    return keys|{x[:-3] for x in keys if x.endswith("mod")}
def match_keys(names,other):
    a=set().union(*(title_keys(n) for n in names))
    b=set().union(*(title_keys(n) for n in other))
    return bool(a & b)
def rating_url(value):
    p=u.urlsplit(discovery.clean_url(value))
    if p.hostname not in ("backloggd.com","www.backloggd.com") or not re.fullmatch(r"/games/[a-zA-Z0-9-]+/?",p.path) or p.query or p.fragment:
        raise ValueError("Colle une fiche de jeu Backloggd (https://backloggd.com/games/…).")
    return "https://backloggd.com"+p.path.rstrip("/")+"/"
def rating_record(row):
    if not isinstance(row,dict):return None
    s=row.get("stars");n=row.get("votes")
    if type(s) not in (int,float) or not math.isfinite(s) or not 0<=s<=5 or type(n) is not int or n<1:return None
    try:url=rating_url(row["url"])
    except (ValueError,KeyError):return None
    return {"source":"Backloggd","stars":float(s),"score":round(s*2,2),"votes":n,"url":url,"observed":str(row.get("observed",""))[:20],"origin":"live" if row.get("origin")=="live" else "snapshot","low_sample":n<10}
def seed_for(mod):
    # Exact canonical match only; distinguish original/remake and demo/full.
    keys=[mod.get("title",""),mod.get("source","")]
    metadata=mod.get("metadata",{})
    cid=metadata.get("catalog_id",mod.get("id",""))
    if metadata.get("release_status")=="Demo Release" or mod.get("status")=="Demo Release":return None
    choices=[r for r in SEED_ROWS if cid==r["id"] or match_keys(keys,[r["title"],*r["aliases"]])]
    return choices[0] if len(choices)==1 else None
def community_for(mod,state):
    saved=state.get("community_ratings",{})
    record=saved.get(mod.get("id",""))
    if record and record.get("bound_title")==mod.get("title"):return rating_record(record)
    seed=seed_for(mod)
    return rating_record(seed) if seed else None

class RatingsPage(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True);self.hidden=0;self.tokens=[];self.h1=[];self.in_h1=0;self.title=""
    def handle_starttag(self,tag,attrs):
        if tag in ("script","style","noscript","template"):self.hidden+=1
        if tag=="h1":self.in_h1+=1
        if tag=="meta":
            a=dict(attrs)
            if a.get("property")=="og:title":self.title=a.get("content","")
    def handle_endtag(self,tag):
        if tag in ("script","style","noscript","template"):self.hidden=max(0,self.hidden-1)
        if tag=="h1":self.in_h1=max(0,self.in_h1-1)
    def handle_data(self,data):
        if self.hidden:return
        t=" ".join(data.split())
        if not t:return
        self.tokens.append(t)
        if self.in_h1:self.h1.append(t)

def parse_ratings(html,expected_titles):
    p=RatingsPage();p.feed(html)
    if not any(match_keys([title],expected_titles) for title in [p.title,*p.h1] if title):
        raise ValueError("Le titre de la fiche ne correspond pas à ce mod.")
    # Only explicitly labeled average score and rating count. Never derive from
    # popularity, plays, likes, individual reviews or unknown page content.
    tokens=p.tokens;avg=None;count=None
    for i,t in enumerate(tokens):
        if t.casefold()=="avg rating" and i+1<len(tokens):
            nextval=tokens[i+1].strip()
            if re.fullmatch(r"[0-5](?:\.\d{1,2})?",nextval):
                v=float(nextval)
                if 0<=v<=5:avg=v
            break
        m=re.fullmatch(r"Avg Rating\s+([0-5](?:\.\d{1,2})?)",t,re.I)
        if m and float(m[1])<=5:avg=float(m[1]);break
    for i,t in enumerate(tokens):
        if t.casefold()=="ratings" and i+1<len(tokens) and re.fullmatch(r"\d[\d, ]*",tokens[i+1]):
            count=int(re.sub(r"[, ]","",tokens[i+1]));break
        m=re.fullmatch(r"Ratings\s+(\d[\d, ]*)",t,re.I)
        if m:count=int(re.sub(r"[, ]","",m[1]));break
    if avg is None or count is None or count<1 or count>100_000_000:raise ValueError("Aucune moyenne et aucun nombre de votes exploitables sur cette page.")
    return avg,count

def fetch_rating(url,mod):
    url=rating_url(url)
    seed=seed_for(mod)
    names=[mod.get("title",""),mod.get("source","")]
    if seed:names.extend([seed["title"],*seed["aliases"]])
    # User-triggered fetch only. No account or review text retained.
    with discovery.open_public(url,timeout=12) as res:
        final=rating_url(res.geturl())
        content=res.read(2*1024**2+1)
        if len(content)>2*1024**2:raise ValueError("Page trop volumineuse.")
    stars,votes=parse_ratings(content.decode("utf-8","replace"),names)
    return {"url":final,"stars":stars,"votes":votes,"observed":dt.date.today().isoformat(),"origin":"live","bound_title":mod["title"]}

DIFFICULTY={"easy":3,"normal":4,"hard":5}
SPEAKERS={"n":"Natsuki","natsuki":"Natsuki","s":"Sayori","sayori":"Sayori","y":"Yuri","yuri":"Yuri","m":"Monika","monika":"Monika","mc":"MC","player":"MC"}
CAST=list(dict.fromkeys(SPEAKERS.values()))
# Select short, non-graphic, non-explicit excerpts. No scripts or quoted game
# material are distributed with the application; questions are local.
BLOCKED=re.compile(r"\b(?:suicid\w*|kill\w*|die|dead|death|knife|gun|shoot\w*|blood\w*|hang\w*|stab\w*|hurt|cut(?:ting)?|self.harm|murder\w*|sex\w*|nude|naked|rape\w*|fuck\w*|shit|slut|bitch|penis|breast\w*|vagin\w*|tuer|mort\w*|sang|couteau|pendr\w*|viol\w*|sexe|nu[e]?s?|pute|merde)\b",re.I)
def safe_excerpt(text):
    if not isinstance(text,str) or len(text)>150 or "[" in text or "{" in text:return ""
    t=" ".join(text.split())
    words=t.split()
    if not 4<=len(words)<=17 or len(t)<18 or BLOCKED.search(t):return ""
    return t[:150]
def sample_line(section,text,speaker):
    name=SPEAKERS.get(str(speaker).casefold())
    if not name or len(section.get("quiz_lines",[]))>=24:return
    q=safe_excerpt(text)
    if q:
        lines=section.setdefault("quiz_lines",[])
        if not any(x["text"]==q for x in lines):lines.append({"speaker":name,"text":q})
def question_id(kind,question,answer):
    return hashlib.sha256((kind+"\0"+question+"\0"+str(answer)).encode("utf-8")).hexdigest()[:24]
def qrow(kind,question,answer,options,quote=None):
    if answer not in options or len(options)!=len(set(options)):return None
    return {"id":question_id(kind,quote or question,answer),"kind":kind,"question":question,"quote":quote,"correct":options.index(answer),"options":options}
def quiz_pool(analysis,difficulty,rng=None):
    rng=rng or random.SystemRandom();size=DIFFICULTY[difficulty]
    sections=analysis.get("sections",[]);summary=analysis.get("summary",{})
    pool=[];quotes={}
    for section in sections:
        for x in section.get("quiz_lines",[]):
            t=safe_excerpt(x.get("text"));speaker=x.get("speaker")
            if t and speaker in CAST:quotes.setdefault(t,set()).add(speaker)
    for t,speakers in quotes.items():
        if len(speakers)!=1:continue
        speaker=next(iter(speakers))
        options=[speaker]+rng.sample([c for c in CAST if c!=speaker],size-1);rng.shuffle(options)
        pool.append(qrow("dialogue","Qui prononce cette réplique ?",speaker,options,t))
    # Prefer real dialogue questions. Supplement short scripts with honest
    # questions about their detected structure; never invent plot facts.
    rng.shuffle(pool)
    if len(pool)<10:
        stats=[("choices","Combien de menus de choix ont été détectés ?"),("chapters","Combien de chapitres nommés ont été identifiés ?"),("branches","Combien de réponses de choix ont été détectées ?")]
        for key,prompt in stats:
            n=summary.get(key)
            if not isinstance(n,int) or n<1:continue
            nearest=[x for x in range(max(0,n-size),n+size+1) if x!=n]
            options=[str(n),*(str(x) for x in rng.sample(nearest,size-1))];rng.shuffle(options)
            pool.append(qrow("analysis",prompt,str(n),options))
    return [q for q in pool if q][:10]

class Quizzes:
    def __init__(self,shelf):self.shelf=shelf;self.active={}
    def stats(self,mod):
        r=self.shelf.state.get("quiz_records",{}).get(mod["id"],{})
        return {"attempts":r.get("attempts",0),"best":r.get("best",{}),"xp":min(50,5*len(r.get("mastered",[])))}
    def start(self,id,difficulty):
        if difficulty not in DIFFICULTY:raise ValueError("Difficulté invalide.")
        with self.shelf.lock:
            mod=self.shelf.record(id)
            if mod["status"]!="Terminé":raise PermissionError("Termine ce mod avant son quiz.")
            analysis=self.shelf.extras.cached(id)
            if not analysis:
                self.shelf.extras.queue_scan([id]);raise ValueError("Attends la fin de l’analyse des scripts.")
            questions=quiz_pool(analysis,difficulty)
            if not questions:raise ValueError("Pas assez de dialogues ou d’informations lisibles pour créer un quiz fiable.")
            now=time.time()
            self.active={k:v for k,v in self.active.items() if now-v["created"]<1800 and v["mod_id"]!=id}
            if len(self.active)>=32:raise ValueError("Trop de quiz ouverts.")
            token=secrets.token_hex(16)
            run={"mod_id":id,"difficulty":difficulty,"questions":questions,"index":0,"correct":0,"mastered":[],"created":now}
            self.active[token]=run
            return self.public(token,run)
    def public(self,token,r):
        q=r["questions"][r["index"]]
        return {"token":token,"index":r["index"],"total":len(r["questions"]),"score":r["correct"],"difficulty":r["difficulty"],"question":{k:q[k] for k in ("kind","question","quote","options")}}
    def answer(self,token,index,option):
        with self.shelf.lock:
            r=self.active.get(token)
            if not r or time.time()-r["created"]>1800 or type(index) is not int or r["index"]!=index:raise ValueError("Quiz expiré ou réponse déjà enregistrée.")
            mod=self.shelf.record(r["mod_id"])
            if mod["status"]!="Terminé":raise PermissionError("Quiz verrouillé.")
            q=r["questions"][index]
            if type(option) is not int or not 0<=option<len(q["options"]):raise ValueError("Réponse invalide.")
            hit=option==q["correct"];r["correct"]+=int(hit)
            if hit:r["mastered"].append(q["id"])
            r["index"]+=1
            reply={"correct":hit,"answer":q["options"][q["correct"]],"score":r["correct"],"total":len(r["questions"])}
            if r["index"]<len(r["questions"]):
                reply["next"]=self.public(token,r);return reply
            self.active.pop(token,None)
            records=self.shelf.state.setdefault("quiz_records",{})
            record=records.setdefault(mod["id"],{"attempts":0,"best":{},"mastered":[]})
            mastered=set(record.get("mastered",[]));old=len(mastered)
            for x in r["mastered"]:
                if len(mastered)>=10:break
                mastered.add(x)
            record["mastered"]=sorted(mastered)
            record["attempts"]=record.get("attempts",0)+1
            score=r["correct"];total=len(r["questions"]);best=record["best"].get(r["difficulty"],{})
            if not best or score*best["total"]>best["score"]*total or (score*best["total"]==best["score"]*total and total>best["total"]):
                record["best"][r["difficulty"]]={"score":score,"total":total,"at":int(time.time())}
            self.shelf.save()
            reply.update({"done":True,"xp":5*(len(mastered)-old),"record":self.stats(mod)})
            return reply
