"""Read-only local mod inspection and personal progression. Standard library only."""
import ast
from collections import Counter, OrderedDict
import hashlib
import json
import math
import os
import pickletools
import re
import struct
import threading
import time
import zlib
from pathlib import Path, PurePosixPath
from doki_v22 import sample_line

SCHEMA=2
RATINGS={"story":"Scénario","characters":"Personnages","music":"Musique","visuals":"Graphismes","emotion":"Émotions","ending":"Qualité de la fin","pace":"Rythme"}
IMAGE={".png":"image/png",".jpg":"image/jpeg",".jpeg":"image/jpeg",".webp":"image/webp"}
AUDIO={".ogg":"audio/ogg",".oga":"audio/ogg",".opus":"audio/ogg",".mp3":"audio/mpeg",".wav":"audio/wav",".flac":"audio/flac",".m4a":"audio/mp4",".aac":"audio/aac"}
SKIP={"lib","renpy","saves","cache","characters","python-packages","__macosx",".git","tl","translations","translate"}
LIMIT_SCRIPT=12*1024**2
LIMIT_RAW=32*1024**2
LIMIT_MEDIA=256*1024**2
MAX_RESOURCES=40000
MAX_SECTIONS=2500
MAX_CHOICES=3000

def validate_scores(data):
    if not isinstance(data,dict):raise ValueError("Notes détaillées invalides.")
    out={}
    for k in RATINGS:
        v=data.get(k)
        if v is None or v=="":continue
        if type(v) not in (int,float) or not math.isfinite(v) or not 0<=v<=10:raise ValueError("Les notes doivent être comprises entre 0 et 10.")
        out[k]=round(v,1)
    return out

def average(scores):
    return round(sum(scores.values())/len(scores),2) if scores else None

def progression(state,stats,achievements):
    mods=state["mods"]; completed=[m for m in mods if m.get("status")=="Terminé"]
    rated=[m for m in mods if type(m.get("rating")) in (int,float)]
    detailed=[m for m in mods if len(m.get("detail_scores",{}))==len(RATINGS)]
    def tags(m,key):return {str(x).casefold() for x in m.get("metadata",{}).get(key,[])}
    counters={"ratings":len(rated),"detailed":len(detailed),"perfect":sum(m["rating"]==10 for m in rated),
        "endings":sum(len(set(m.get("personal",{}).get("endings_seen",[]))) for m in mods),
        "complete_routes":sum(type(m.get("metadata",{}).get("endings_total")) is int and m["metadata"]["endings_total"]>0 and len(set(m.get("personal",{}).get("endings_seen",[])))>=m["metadata"]["endings_total"] for m in mods),
        "tragic":sum(bool(tags(m,"genres") & {"tragedy","tragédie","tragique","tragic"}) for m in completed),
        "ranked":sum(m.get("tier") is not None for m in mods),
        "played":sum(m.get("play_seconds",0)>0 for m in mods),
        "imported":len(mods)}
    for char in ("natsuki","sayori","yuri","monika"):
        counters[char]=sum(char in tags(m,"characters") for m in completed)
    entries=list(state.get("journal3",{}).get("marks",{}).values())
    counters.update(bookmarks=sum(bool(m.get("wish")) for m in entries),annotations=sum(bool(m.get("tags")) for m in entries))
    metrics={**stats,**counters}
    rules=[]
    def add(key,title,desc,metric,target,rarity="Commun",secret=False):rules.append((key,title,desc,metric,target,rarity,secret))
    for n in (5,25,50,100):add("rated_"+str(n),"Critique "+str(n),"Noter "+str(n)+" mods","ratings",n,"Rare" if n>=25 else "Commun")
    for n in (1,10,25,50):add("detail_"+str(n),"Œil critique "+str(n),"Remplir les 7 critères de "+str(n)+" mod(s)","detailed",n,"Épique" if n>=25 else "Commun")
    add("first_list","Marque-page","Ajouter trois souhaits","bookmarks",3)
    add("archivist","Archiviste","Étiqueter dix fiches","annotations",10,"Rare")
    add("perfect_10","La perfection","Attribuer une note de 10/10","perfect",1,"Rare",True)
    for n in (5,25,50,100):add("endings_"+str(n),"Toutes les possibilités "+str(n),"Renseigner "+str(n)+" fins obtenues","endings",n,"Rare" if n>=25 else "Commun")
    for n in (1,5,10,25):add("completion_"+str(n),"Completionniste "+str(n),"Compléter toutes les fins renseignées de "+str(n)+" mod(s)","complete_routes",n,"Épique" if n>=10 else "Rare")
    for c,t in [("natsuki","Petits cupcakes"),("sayori","Rayon de soleil"),("yuri","Encre et thé"),("monika","Présidente du club")]:
        for n in (5,10,25,50):add(c+"_"+str(n),t+" "+str(n),"Terminer "+str(n)+" mods associés à "+c.title(),c,n,"Épique" if n>=25 else "Rare")
    add("tragic10","Cœur brisé","Terminer 10 mods étiquetés tragédie","tragic",10,"Épique")
    for n in (25,50,100):add("ranked_"+str(n),"Tier list "+str(n),"Classer "+str(n)+" mods","ranked",n,"Rare")
    for n in (200,500,1000):add("time_"+str(n),"Lecteur infatigable "+str(n),"Jouer "+str(n)+" heures","hours",n*3600,"Légendaire" if n>=500 else "Épique")
    for n in (50,100,250):add("sessions_"+str(n),"Fidèle au club "+str(n),"Lancer "+str(n)+" sessions","sessions",n,"Rare")
    unlocked=dict(state.get("achievements",{}));now=time.time()
    for key,t,desc,metric,target,rarity,secret in rules:
        amt=max(0,metrics.get(metric,0))
        if amt>=target:unlocked.setdefault(key,now)
        hide=secret and key not in unlocked
        achievements.append({"id":key,"title":"Succès secret" if hide else t,"description":"Condition cachée" if hide else desc,"metric":metric,"value":0 if hide else min(target,amt),"target":target,"unlocked":unlocked.get(key),"rarity":rarity,"secret":hide})
    changed=unlocked!=state.get("achievements",{})
    if changed:state["achievements"]=unlocked
    return {"metrics":counters},changed

def ident(*pieces):
    return hashlib.sha256("\0".join(str(x) for x in pieces).encode("utf-8","replace")).hexdigest()[:24]

def clean_text(s):
    if not isinstance(s,str):return ""
    return re.sub(r"[\x00-\x1f\x7f]"," ",s).strip()[:300]

def is_code_file(name):
    p=PurePosixPath(name.lower())
    if any(x in SKIP for x in p.parts):return False
    return not re.match(r"^(?:screens?|gui|options|definitions?|transforms?|animations?|splash|credits|poem(?:game|words)?|console|doki_shelf|_?dokishelf)(?:[_.-]|$)",p.stem)

def is_cg(name):
    p=PurePosixPath(name.lower())
    if any(x in {"gui","bg","backgrounds","sprites","icons","menu","menus","characters","effects","fonts","logo","logos","splash"} for x in p.parts):return False
    return any(re.fullmatch(r"(?:cgs?|cutscenes?|illustrations?|events?|gallery|scenes?|artwork|event[_ -]?cg)",x) for x in p.parts[:-1]) or bool(re.search(r"(?:^|[_-])cg(?:[_-]|\d|$)",p.stem))

class Inert:
    __slots__=("cls","attrs","args")
    def __init__(self,cls,args=()):self.cls=cls;self.attrs={};self.args=args

def inert_pickle(raw):
    """Symbolic pickle interpreter: never imports a class, invokes a callable, or unpickles arbitrary code."""
    stack=[];memo={};marks=[]
    def popmark():
        if not marks:raise ValueError("mark")
        pos=marks.pop();items=stack[pos:];del stack[pos:];return items
    def pairs(xs):
        if len(xs)%2:raise ValueError("pairs")
        return zip(xs[::2],xs[1::2])
    def key(x):
        if type(x) not in (str,int,bytes,bool,type(None)):raise ValueError("key")
        return x
    def put(obj,items):
        if type(obj) is not dict:raise ValueError("dict")
        for k,v in pairs(items):obj[key(k)]=v
    for i,(op,a,_) in enumerate(pickletools.genops(raw)):
        if i>750000 or len(stack)>150000 or len(memo)>250000:raise ValueError("complexité")
        n=op.name
        if n in ("PROTO","FRAME"):continue
        if n=="STOP":
            if not stack:raise ValueError("stop")
            return stack[-1]
        if n=="MARK":marks.append(len(stack));continue
        if n in ("NONE","NEWTRUE","NEWFALSE"):stack.append({"NONE":None,"NEWTRUE":True,"NEWFALSE":False}[n]);continue
        if n in ("BINUNICODE","SHORT_BINUNICODE","UNICODE","BINUNICODE8","STRING","BINSTRING","SHORT_BINSTRING","BINBYTES","SHORT_BINBYTES","BINBYTES8","BYTEARRAY8","BININT","BININT1","BININT2","INT","LONG","LONG1","LONG4","FLOAT","BINFLOAT"):stack.append(a);continue
        if n=="EMPTY_LIST":stack.append([])
        elif n=="EMPTY_DICT":stack.append({})
        elif n=="EMPTY_TUPLE":stack.append(())
        elif n=="EMPTY_SET":stack.append([])
        elif n in ("LIST","TUPLE","DICT","FROZENSET"):
            xs=popmark()
            if n=="DICT":d={};put(d,xs);stack.append(d)
            else:stack.append(tuple(xs) if n in ("TUPLE","FROZENSET") else xs)
        elif n in ("TUPLE1","TUPLE2","TUPLE3"):
            k=int(n[-1]);v=tuple(stack[-k:]);del stack[-k:];stack.append(v)
        elif n=="APPEND":
            v=stack.pop()
            if type(stack[-1]) is not list:raise ValueError("list")
            stack[-1].append(v)
        elif n in ("APPENDS","ADDITEMS"):
            v=popmark()
            if type(stack[-1]) is not list:raise ValueError("list")
            stack[-1].extend(v)
        elif n=="SETITEM":
            v=stack.pop();k=stack.pop();put(stack[-1],[k,v])
        elif n=="SETITEMS":v=popmark();put(stack[-1],v)
        elif n in ("PUT","BINPUT","LONG_BINPUT"):memo[a]=stack[-1]
        elif n=="MEMOIZE":memo[len(memo)]=stack[-1]
        elif n in ("GET","BINGET","LONG_BINGET"):stack.append(memo[a])
        elif n=="GLOBAL":stack.append(Inert(str(a).replace(" ",".")))
        elif n=="STACK_GLOBAL":
            name=stack.pop();module=stack.pop()
            if not isinstance(name,str) or not isinstance(module,str):raise ValueError("global")
            stack.append(Inert(module+"."+name))
        elif n in ("NEWOBJ","NEWOBJ_EX","REDUCE"):
            if n=="NEWOBJ_EX":stack.pop()
            args=stack.pop();cls=stack.pop()
            name=cls.cls if isinstance(cls,Inert) else ""
            if name in ("copy_reg._reconstructor","copyreg._reconstructor") and isinstance(args,(list,tuple)) and args and isinstance(args[0],Inert):name=args[0].cls
            stack.append(Inert(name,args))
        elif n=="BUILD":
            value=stack.pop();obj=stack[-1]
            if isinstance(obj,Inert):
                pieces=value if isinstance(value,tuple) else (value,)
                for d in pieces:
                    if type(d) is dict:obj.attrs.update(d)
        elif n=="INST":stack.append(Inert(str(a).replace(" ","."),tuple(popmark())))
        elif n=="OBJ":
            xs=popmark();stack.append(Inert(xs[0].cls if xs and isinstance(xs[0],Inert) else "",tuple(xs[1:])))
        elif n=="POP":stack.pop()
        elif n=="POP_MARK":popmark()
        elif n=="DUP":stack.append(stack[-1])
        else:raise ValueError("opcode non pris en charge")
    raise ValueError("pickle incomplet")

def compiled_ast(data):
    if data.startswith(b"RENPY RPC2"):
        pos=10;payload=None
        while pos+12<=min(len(data),1024):
            slot,begin,length=struct.unpack_from("<III",data,pos);pos+=12
            if slot==0:break
            if slot==1 and 0<length<=len(data)-begin:payload=data[begin:begin+length];break
        if payload is None:raise ValueError("slot absent")
    else:payload=data
    d=zlib.decompressobj();raw=d.decompress(payload,LIMIT_RAW+1)
    if len(raw)>LIMIT_RAW or not d.eof or d.unconsumed_tail:raise ValueError("script trop volumineux")
    root=inert_pickle(raw)
    if isinstance(root,(tuple,list)) and len(root)>=2 and isinstance(root[1],(tuple,list)):return root[1]
    if isinstance(root,list):return root
    raise ValueError("format de script inconnu")

def val(v):
    if isinstance(v,str):return v
    if isinstance(v,bytes):return v.decode("utf-8","replace")
    if isinstance(v,Inert) and isinstance(v.args,(tuple,list)) and v.args and isinstance(v.args[0],str):return v.args[0]
    return ""

def name_of(obj):
    return obj.cls.split(".")[-1] if isinstance(obj,Inert) and obj.cls.startswith("renpy.ast.") else ""

def attr(obj,k,default=None):
    if not isinstance(obj,Inert):return default
    return obj.attrs.get(k,obj.attrs.get(k.encode(),default))

def new_section(name):
    return {"name":clean_text(name),"menus":[],"jumps":[],"words":0,"dialogues":0}

def add_say(sec,text,speaker=None):
    if not text:return
    sec["dialogues"]+=1
    if speaker:sample_line(sec,text,speaker)
    text=re.sub(r"\{[^}]*\}|\[[^]]*\]"," ",text)
    sec["words"]+=len(re.findall(r"[^\W_]+(?:['’-][^\W_]+)*",text,re.UNICODE))

def add_jump(sec,target):
    target=clean_text(target)
    if re.fullmatch(r"[\w.]{1,200}",target) and target not in sec["jumps"]:sec["jumps"].append(target)

def parse_compiled(data):
    sections=[];visited=set();total=[0];sec=new_section("Script")
    def walk(block,s,branch=None,depth=0):
        if depth>50 or not isinstance(block,(list,tuple)):return
        for obj in block:
            if not isinstance(obj,Inert) or id(obj) in visited:continue
            visited.add(id(obj));total[0]+=1
            if total[0]>150000:raise ValueError("script trop complexe")
            kind=name_of(obj)
            if kind=="Label":
                name=val(attr(obj,"name"))
                if not name:continue
                s=new_section(name);sections.append(s);walk(attr(obj,"block"),s,None,depth+1)
            elif kind=="Say":add_say(s,val(attr(obj,"what")),val(attr(obj,"who")))
            elif kind=="Jump":
                if not attr(obj,"expression",False):
                    target=val(attr(obj,"target"));add_jump(branch if branch is not None else s,target)
            elif kind=="Menu":
                menu=[];s["menus"].append(menu)
                for item in attr(obj,"items",[]) or []:
                    if not isinstance(item,(tuple,list)) or len(item)<3 or not isinstance(item[2],(tuple,list)):continue
                    opt={"text":clean_text(val(item[0])),"jumps":[]};menu.append(opt)
                    walk(item[2],s,opt,depth+1)
                if not menu:s["menus"].pop()
            elif kind=="If":
                for item in attr(obj,"entries",[]) or []:
                    if isinstance(item,(tuple,list)) and len(item)>1:walk(item[1],s,branch,depth+1)
            elif kind=="While":walk(attr(obj,"block"),s,branch,depth+1)
            # Init, Python, Translate, screens and calls are not executed or interpreted.
    nodes=compiled_ast(data)
    if nodes and not any(name_of(obj) for obj in nodes):raise ValueError("AST non reconnu")
    walk(nodes,sec)
    if sec["dialogues"] or sec["menus"]:sections.insert(0,sec)
    return sections

LABEL=re.compile(r"^label\s+([\w.]+)(?:\s*\([^)]*\))?\s*:")
QUOTED=re.compile(r'(?:"(?:\\.|[^"\\])*"|\'(?:\\.|[^\'\\])*\')')
def string_literal(line):
    m=QUOTED.search(line)
    if not m:return ""
    try:return ast.literal_eval(m.group())
    except (ValueError,SyntaxError):return m.group()[1:-1]
def parse_source(data):
    sections=[];sec=None;menus=[];ignore_indent=None
    for raw in data.decode("utf-8-sig","replace").splitlines():
        stripped=raw.strip()
        if not stripped or stripped.startswith("#"):continue
        indent=len(raw.expandtabs(4))-len(raw.expandtabs(4).lstrip())
        m=LABEL.match(stripped)
        if m and indent==0:
            sec=new_section(m.group(1));sections.append(sec);menus=[];ignore_indent=None;continue
        if indent==0:sec=None;menus=[];ignore_indent=None;continue
        if sec is None:continue
        if ignore_indent is not None:
            if indent>ignore_indent:continue
            ignore_indent=None
        if re.match(r"^(?:python(?:\s|:)|init\s|screen\s|transform\s|translate\s)",stripped):ignore_indent=indent;continue
        while menus and indent<=menus[-1]["indent"]:menus.pop()
        if re.match(r"^menu(?:\s+[\w.]+)?(?:\s*\([^)]*\))?\s*:",stripped):
            menu=[];sec["menus"].append(menu);menus.append({"indent":indent,"menu":menu,"branch":None,"option_indent":None});continue
        if menus:
            frame=menus[-1]
            if stripped[0] in ('"',"'") and re.match(r"^(?:\"(?:\\.|[^\"\\])*\"|'(?:\\.|[^'\\])*')(?:\s+if\s+.+)?\s*:\s*(?:#.*)?$",stripped) and (frame["option_indent"] is None or indent==frame["option_indent"]):
                opt={"text":clean_text(string_literal(stripped)),"jumps":[]};frame["menu"].append(opt);frame["branch"]=opt;frame["option_indent"]=indent;continue
        j=re.match(r"^jump\s+([\w.]+)\s*(?:#.*)?$",stripped)
        if j:
            branch=next((x["branch"] for x in reversed(menus) if x["branch"] is not None),None);add_jump(branch if branch is not None else sec,j.group(1));continue
        if stripped[0] in ('"',"'") or re.match(r"^[A-Za-z_]\w*(?:\s+[\w]+)*\s+[\"']",stripped):
            if not re.match(r"^(?:show|scene|hide|play|queue|stop|voice|image|define|default|call|jump|pause|window|with|return|extend)\b",stripped):add_say(sec,string_literal(stripped),stripped.split()[0] if stripped[0] not in ("\"","'") else None)
    for s in sections:s["menus"]=[m for m in s["menus"] if m]
    return sections

def summarize(sections,script_count,failed,limited,media):
    chapters=set();ends=set();choices=0;words=0;dialogues=0;branches=0
    for s in sections:
        n=s["name"].lower()
        match=re.match(r"^(ch(?:apter)?|act|day|chapitre|jour)[_ .-]?(\d+)(?:\b|_|[a-z])?",n)
        if match:
            kind=match[1];kind="chapter" if kind in ("ch","chapter","chapitre") else "day" if kind in ("day","jour") else "act"
            chapters.add((kind,int(match[2])))
        if re.search(r"(?:^|[_.-])(?:end(?:ing)?s?|finale?|fin)(?:$|[_.-]|\d)",n) or re.match(r"^(?:good|bad|true|normal|neutral|secret|best|worst)end",n):
            if not re.search(r"(?:credits|endgame|end_of|endday|end_day|end_chapter|endchapter)",n):ends.add(n)
        choices+=len(s["menus"]);branches+=sum(len(m) for m in s["menus"]);words+=s["words"];dialogues+=s["dialogues"]
    # Aggregate text across branches, not a simulated playthrough.
    duration=None
    if words:
        lo=max(1,math.ceil(words/240+dialogues*.3/60));hi=max(lo,math.ceil(words/140+dialogues*.8/60))
        duration={"low":lo,"high":hi,"minutes":round((lo+hi)/2),"source":"Lecture de tous les dialogues détectés (branches comprises)"}
    return {"scripts":script_count,"failed":failed,"partial":bool(failed or limited),"chapters":len(chapters) or None,"sections":len(sections),"choices":choices if script_count else None,"branches":branches if script_count else None,"ending_candidates":len(ends) or None,"words":words,"dialogues":dialogues,"duration":duration,"gallery":sum(x["kind"]=="image" for x in media),"tracks":sum(x["kind"]=="audio" for x in media)}

def safe_path(root,relative):
    if not isinstance(relative,str) or "\\" in relative:raise ValueError("Chemin invalide")
    p=PurePosixPath(relative)
    if p.is_absolute() or any(x in ("..",".") for x in p.parts):raise ValueError("Chemin invalide")
    result=root.joinpath(*p.parts)
    if not result.resolve().is_relative_to(root.resolve()) or any(x.is_symlink() for x in (result,*[q for q in result.parents if q!=root and q.is_relative_to(root)])):raise ValueError("Ressource hors du mod")
    return result

def size_of(entry):
    _,file,parts=entry
    return file.stat().st_size if parts is None else sum(l+len(pre) for _,l,pre in parts)

def resource_name(raw):
    return str(raw).replace("\\","/").lstrip("./").removeprefix("game/")

def inventory(root,index):
    entries={};limited=False
    for dirpath,dirs,files in os.walk(root,followlinks=False):
        dirs[:]=sorted(d for d in dirs if d.lower() not in SKIP and not d.lower().endswith(".app") and not (Path(dirpath)/d).is_symlink())
        for name in sorted(files):
            path=Path(dirpath)/name
            if path.is_symlink():continue
            relative=path.relative_to(root).as_posix()
            if path.suffix.lower()==".rpa":
                try:
                    indexed=index(path)
                    if not indexed:limited=True
                    for raw,parts in indexed.items():
                        name=resource_name(raw)
                        if Path(name).suffix.lower() in ({".rpy",".rpyc"}|IMAGE.keys()|AUDIO.keys()):
                            if len(entries)>=MAX_RESOURCES:limited=True;break
                            entries.setdefault(name.casefold(),(name,path,parts))
                except Exception:limited=True
            elif path.suffix.lower() in ({".rpy",".rpyc"}|IMAGE.keys()|AUDIO.keys()):
                entries[relative.casefold()]=(relative,path,None)
            if len(entries)>=MAX_RESOURCES:return list(entries.values()),True
    return list(entries.values()),limited

def scan(root,index,reader):
    resources,limited=inventory(root,index); scripts={};media=[]
    for entry in resources:
        name,path,parts=entry;suffix=Path(name).suffix.lower()
        if suffix in (".rpy",".rpyc") and is_code_file(name):
            k=str(PurePosixPath(name.casefold()).with_suffix(""))
            if k not in scripts or suffix==".rpy":scripts[k]=entry
        elif suffix in AUDIO or (suffix in IMAGE and is_cg(name)):
            try:
                size=size_of(entry)
                if 0<size<=LIMIT_MEDIA:
                    idx=ident(name,path.relative_to(root).as_posix(),size)
                    media.append({"id":idx,"name":clean_text(PurePosixPath(name).stem),"kind":"audio" if suffix in AUDIO else "image","mime":(AUDIO|IMAGE)[suffix],"size":size,"relative":path.relative_to(root).as_posix(),"archive":name if parts is not None else None})
            except OSError:pass
    sections=[];ok=failed=0;consumed=0
    for key,entry in sorted(scripts.items()):
        if len(sections)>=MAX_SECTIONS or consumed>160*1024**2 or ok+failed>=1500:limited=True;break
        try:
            data=reader(entry,LIMIT_SCRIPT)
            if data is None:raise ValueError("script trop volumineux")
            consumed+=len(data)
            parsed=parse_source(data) if entry[0].lower().endswith(".rpy") else parse_compiled(data)
            for s in parsed:
                s["file"]=key
                s["id"]=ident(key,s["name"])
            sections.extend(parsed);ok+=1
        except (ValueError,TypeError,KeyError,IndexError,OverflowError,OSError,UnicodeError,struct.error,zlib.error,RecursionError):failed+=1
    if len(sections)>MAX_SECTIONS:sections=sections[:MAX_SECTIONS];limited=True
    sections.sort(key=lambda s: s["name"].lower()!="start")
    count=0
    for s in sections:
        for i,m in enumerate(s["menus"]):
            count+=1
            for j,opt in enumerate(m):
                opt["id"]=ident(s["id"],i,j)
        if count>MAX_CHOICES:limited=True;s["menus"]=[]
    summary=summarize(sections,ok,failed,limited,media)
    return {"schema":SCHEMA,"at":int(time.time()),"summary":summary,"sections":sections,"media":media}

# Estimate locally from bounded dialogue samples already collected for the quiz.
_LANGUAGE_WORDS = {
    'en': 'the this with from are have your you what she they that for but can just here would about like there how why want was not really',
    'fr': 'je tu nous vous que pour une pas dans avec mais mon des est elle les suis pourquoi cette aussi veux tout moi sur bien fait',
    'es': 'yo tú nosotros que pero para una con los las estoy como qué eso por muy este aquí porque cuando quiero tengo bien hay ahora',
    'pt': 'você eu nós mas para uma com não que isso por muito como essa aqui porque estou meu minha quando tem vai também então',
    'de': 'ich du wir ihr sie nicht mein meine mit für das ist und aber was auch wie von habe hier dich dann noch mir kann',
    'it': 'io tu noi siete ma per una con non questo che sono come perché anche qui quando più cosa gli della voglio fare mio',
    'ru': 'что это как меня если она тебя тебе так для мне здесь почему его была когда чтобы очень нет ещё просто есть уже',
    'tr': 'ben sen bir bu ve için ama değil benim var çok daha seni nasıl şey neden şimdi bana onu yok hiç kadar gibi',
    'pl': 'się nie jest jak dla ale co mnie tylko teraz tego już jestem czy tak że albo coś masz jest cię może',
    'id': 'aku kamu tidak yang dan untuk ini itu apa saja saya dia tapi bisa sudah akan dengan dari kenapa sekarang juga harus',
}
_LANGUAGE_WORDS = {k:set(v.split()) for k,v in _LANGUAGE_WORDS.items()}

def estimate_language(sections):
    samples=set()
    if not isinstance(sections,list):return None
    for sec in sections:
        if not isinstance(sec,dict) or not isinstance(sec.get('quiz_lines'),list):continue
        for line in sec['quiz_lines'][:24]:
            text=line.get('text') if isinstance(line,dict) else None
            if isinstance(text,str):samples.add(text[:240].casefold())
            if len(samples)>=300:break
        if len(samples)>=300:break
    if len(samples)<16:return None
    words=re.findall(r'[^\W\d_]+',' '.join(samples))
    if len(words)<100:return None
    counts=Counter(words)
    scores=sorted(((sum(counts[w] for w in vocab),lang) for lang,vocab in _LANGUAGE_WORDS.items()),reverse=True)
    (best,lang),(second,_)=scores[:2]
    if best>=len(words)*.09 and best>2*second and len(_LANGUAGE_WORDS[lang].intersection(counts))>=8:
        return lang
    return None



class Extras:
    def __init__(self,shelf,index,reader,image_type):
        self.shelf=shelf;self._index=index;self.reader=reader;self.image_type=image_type
        self.lock=threading.RLock();self.cache=OrderedDict();self.summaries={};self.rpa_cache=OrderedDict();self.queue=[];self.running=None;self.errors={};self.worker=None;self.enabled=False
    def root(self,m):
        folder=self.shelf.moddir(m["id"])
        if folder.is_symlink() or (folder/"payload").is_symlink():raise ValueError("Dossier du mod non valide.")
        payload=safe_path(folder/"payload",m.get("relative","") or "")
        root=payload if m["mode"]=="gamefiles" else payload/"game"
        if not root.is_dir() or root.is_symlink():raise ValueError("Dossier du mod introuvable.")
        return root
    def index(self,path):
        st=path.stat();key=(str(path),st.st_size,st.st_mtime_ns)
        with self.lock:
            if key in self.rpa_cache:
                self.rpa_cache.move_to_end(key);return self.rpa_cache[key]
        data=self._index(path)
        with self.lock:
            self.rpa_cache[key]=data
            while len(self.rpa_cache)>4:self.rpa_cache.popitem(last=False)
        return data
    def remember(self,id,result):
        self.cache[id]=result;self.cache.move_to_end(id)
        summary=dict(result["summary"])
        hint=estimate_language(result.get("sections",[]))
        if hint:summary["language_hint"]=hint
        self.summaries[id]=summary
        while len(self.cache)>4:self.cache.popitem(last=False)
    def cached(self,id):
        with self.lock:
            if id in self.cache:self.cache.move_to_end(id);return self.cache[id]
            file=self.shelf.moddir(id)/"analysis-v1.json"
            try:
                if file.is_file() and not file.is_symlink() and file.stat().st_size<=32*1024**2:
                    v=json.loads(file.read_text(encoding="utf-8"))
                    if v.get("schema")==SCHEMA:self.remember(id,v);return v
            except (OSError,ValueError,TypeError,AttributeError):pass
    def status(self,id):
        with self.lock:
            if id not in self.summaries:self.cached(id)
            summary=self.summaries.get(id)
            if self.running==id:return {"status":"scanning","summary":summary}
            if id in self.queue:return {"status":"queued","summary":summary}
            if id in self.errors:return {"status":"error","message":self.errors[id]}
            return {"status":"ready","summary":summary} if summary is not None else {"status":"new"}
    def queue_scan(self,ids,force=False):
        with self.lock:
            for id in ids:
                if self.running==id or id in self.queue:continue
                if not force and (id in self.summaries or self.cached(id)):continue
                self.errors.pop(id,None);self.queue.append(id)
            if self.queue and (not self.worker or not self.worker.is_alive()):
                self.worker=threading.Thread(target=self.work,daemon=True);self.worker.start()
    def work(self):
        while True:
            with self.lock:
                if not self.queue:self.running=None;self.worker=None;return
                id=self.queue.pop(0);self.running=id
            try:self.scan_now(id)
            except Exception:
                with self.lock:self.errors[id]="Analyse impossible. Vérifie les fichiers du mod puis réessaie."
            finally:
                with self.lock:self.running=None
    def scan_now(self,id):
        with self.shelf.lock:m=dict(self.shelf.record(id))
        result=scan(self.root(m),self.index,self.reader)
        with self.shelf.lock:
            self.shelf.record(id);folder=self.shelf.moddir(id)
            if not folder.is_dir():raise ValueError("Mod supprimé")
            f=folder/"analysis-v1.json";temp=folder/("analysis-"+ident(time.time())+".tmp")
            try:
                temp.write_text(json.dumps(result,ensure_ascii=False),encoding="utf-8")
                if temp.stat().st_size>32*1024**2:raise ValueError("Analyse trop volumineuse.")
                os.replace(temp,f)
            finally:temp.unlink(missing_ok=True)
            with self.lock:self.remember(id,result);self.errors.pop(id,None)
        return result
    def forget(self,id):
        with self.lock:
            self.cache.pop(id,None);self.summaries.pop(id,None);self.errors.pop(id,None);self.queue=[x for x in self.queue if x!=id]
    def details(self,m,kind):
        status=self.status(m["id"]);result=self.cached(m["id"])
        if not result:return status
        if kind=="routes":
            found=set(m.get("route_seen",[]));sections=result["sections"]
            index={s["name"]:i+1 for i,s in enumerate(sections)}
            rows=[]
            for i,s in enumerate(sections):
                unlocked=s["id"] in found
                row={"id":s["id"],"number":i+1,"start":s["name"]=="start","seen":unlocked,"choices":len(s["menus"]) if unlocked else None,"name":s["name"] if unlocked else None}
                if unlocked:
                    row["jumps"]=[index[j] for j in s["jumps"] if j in index]
                    row["menus"]=[[{"id":o["id"],"seen":o["id"] in found,"text":o["text"] if o["id"] in found else None,"jumps":[index[j] for j in o["jumps"] if j in index] if o["id"] in found else []} for o in menu] for menu in s["menus"]]
                rows.append(row)
            status["sections"]=rows;return status
        if kind=="gallery" and m.get("status")!="Terminé":return {**status,"locked":True,"items":[]}
        if kind in ("gallery","audio"):
            selected=[x for x in result["media"] if x["kind"]==("image" if kind=="gallery" else "audio")]
            status["items"]=[{k:x[k] for k in ("id","name","size","mime")} for x in selected];return status
        return status
    def mark(self,id,node,seen):
        with self.shelf.lock:
            m=self.shelf.record(id);data=self.cached(id)
            if not data or type(seen) is not bool:raise ValueError("Analyse requise")
            found=set(m.get("route_seen",[]));matched=False
            for s in data["sections"]:
                if s["id"]==node:
                    matched=True
                    if not seen:found.difference_update(o["id"] for q in s["menus"] for o in q)
                    break
                if s["id"] in found and any(o["id"]==node for q in s["menus"] for o in q):matched=True;break
            if not matched:raise ValueError("Étape inconnue ou masquée.")
            if seen:found.add(node)
            else:found.discard(node)
            m["route_seen"]=sorted(found);self.shelf.save()
    def media_entry(self,id,key):
        with self.shelf.lock:
            m=dict(self.shelf.record(id));data=self.cached(id)
        item=next((x for x in (data or {}).get("media",[]) if x["id"]==key),None)
        if not item or (item["kind"]=="image" and m["status"]!="Terminé"):raise PermissionError("Média indisponible.")
        root=self.root(m);p=safe_path(root,item["relative"])
        if not p.is_file():raise ValueError("Média introuvable.")
        parts=None
        if item["archive"] is not None:
            idx=self.index(p)
            parts=next((v for k,v in idx.items() if resource_name(k)==item["archive"]),None)
            if parts is None:raise ValueError("Média introuvable.")
        size=size_of(("",p,parts))
        if size!=item["size"] or not 0<size<=LIMIT_MEDIA:raise ValueError("Média modifié, relance l'analyse.")
        head=b"".join(media_chunks(p,parts,0,min(size,64)-1))
        if item["kind"]=="image":
            if not self.image_type(head):raise ValueError("Image non reconnue.")
        elif not audio_header(head,item["mime"]):raise ValueError("Audio non reconnu.")
        return p,parts,size,item["mime"]

def audio_header(b,mime):
    if mime=="audio/ogg":return b.startswith(b"OggS")
    if mime=="audio/wav":return b.startswith(b"RIFF") and b[8:12]==b"WAVE"
    if mime=="audio/flac":return b.startswith(b"fLaC") or b.startswith(b"ID3")
    if mime=="audio/mp4":return b[4:8]==b"ftyp"
    if mime in ("audio/aac","audio/mpeg"):return b.startswith(b"ID3") or len(b)>1 and b[0]==255 and b[1]&224==224
    return False

def media_chunks(path,parts,start,end):
    """Yield only the requested inclusive range, including RPA prefix bytes."""
    if parts is None:parts=[(0,path.stat().st_size,b"")]
    cursor=0
    with path.open("rb") as f:
        for offset,length,prefix in parts:
            plen=len(prefix);limit=cursor+plen+length
            if end<cursor:break
            if start>=limit:cursor=limit;continue
            lo=max(0,start-cursor);hi=min(plen+length-1,end-cursor)
            if lo<plen:yield prefix[lo:min(plen,hi+1)]
            if hi>=plen:
                begin=max(lo,plen)-plen;left=hi-plen-begin+1;f.seek(offset+begin)
                while left:
                    chunk=f.read(min(65536,left))
                    if not chunk:raise OSError("Média tronqué.")
                    left-=len(chunk);yield chunk
            cursor=limit

def range_bounds(value,size):
    if not value:return 0,size-1,200
    m=re.fullmatch(r"bytes=(\d*)-(\d*)",value.strip())
    if not m or not any(m.groups()):raise ValueError("Plage invalide")
    if not m[1]:
        count=int(m[2])
        if count<=0:raise ValueError("Plage invalide")
        return max(0,size-count),size-1,206
    start=int(m[1]);end=min(size-1,int(m[2])) if m[2] else size-1
    if start>=size or start>end:raise ValueError("Plage invalide")
    return start,end,206
