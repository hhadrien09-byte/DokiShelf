"""DokiShelf: local DDLC launcher. Python standard library only."""
import argparse
if __name__=="__main__":
    import updater
    updater.recover_startup()
import doki_journal as journal
import doki_workspace as workspace
import doki_sheet_sync as sheet_sync
import copy
import http.server
import hashlib
import unicodedata
import json
import os
import pickle
import pickletools
import re
import secrets
import shutil
import stat
import struct
import subprocess
import sys
import tempfile
import threading
import time
import urllib.parse
import uuid
import webbrowser
import zipfile
import tarfile
import traceback
import zlib
from pathlib import Path, PurePosixPath
import enhanced
import discovery
import updater
import doki_extras
import doki_v22
import doki_v26

HERE = Path(__file__).resolve().parent
LIMIT_ZIP = 12 * 1024**3
LIMIT_EXPANDED = 30 * 1024**3
LIMIT_COVER = 12 * 1024**2
TIERS = [
    {"id": "splus", "name": "S+", "color": "#f397ad"},
    {"id": "s", "name": "S", "color": "#f4af83"},
    {"id": "a", "name": "A", "color": "#e7d28f"},
    {"id": "b", "name": "B", "color": "#a7d7a4"},
    {"id": "c", "name": "C", "color": "#91c9df"},
    {"id": "d", "name": "D", "color": "#ada2e9"},
    {"id": "f", "name": "F", "color": "#9ca4b9"},
]
STATUS = ["À faire", "En cours", "Terminé"]
class AppError(Exception): pass

def pretty_title(name):
    name = re.sub(r"(?i)\.(?:zip|rar)$", "", name)
    name = re.sub(r"(?i)(?:[-_ ]+(?:renpy[-_ ]?[678]?[-_ ]?(?:ddlc[-_ ]?)?mod|windows|win64|win|pc|mod))+$", "", name)
    name = re.sub(r"(?i)[-_ ]+v?\d+(?:\.\d+){1,3}(?:[-_ ]*(?:beta|demo|release))?$", "", name)
    name = re.sub(r"[_]+", " ", name).strip(" _-")
    return name or "Nouveau mod"

def archive_member_label(name):
    # Safe, bounded diagnostics for user-controlled names.
    return repr(str(name)[:280])

def archive_path_parts(name):
    """Check all archive names for traversal before even skipping a member.
    Windows-only restrictions are checked separately, on paths actually written.
    """
    if not name or any(ord(c)<32 or 0xD800<=ord(c)<=0xDFFF for c in name):
        raise AppError("Nom de fichier d’archive non valide : "+archive_member_label(name))
    name=name.replace("\\","/")
    if name.startswith("/") or re.match(r"^[A-Za-z]:",name):
        raise AppError("L'archive contient un chemin absolu : "+archive_member_label(name))
    parts=tuple(part for part in name.split("/") if part not in ("","."))
    if len(parts)>128 or len(name)>32767:raise AppError("Chemin d’archive trop long.")
    for part in parts:
        # Windows strips spaces and periods at the end of path components.
        # Refuse even a disguised parent traversal or nested drive prefix.
        if not part.rstrip(" .") or re.match(r"^[A-Za-z]:",part):
            raise AppError("L'archive contient un chemin incompatible ou dangereux : "+archive_member_label(name))
    return parts

def validate_windows_parts(parts,original=None):
    reserved={"CON","PRN","AUX","NUL","CONIN$","CONOUT$"} | {"COM"+i for i in "123456789¹²³"} | {"LPT"+i for i in "123456789¹²³"}
    for part in parts:
        base=part.split(".")[0].rstrip(" ").upper()
        if (part.endswith(("."," ")) or re.search(r'[<>:"|?*\x00-\x1f]',part)
                or base in reserved or len(part.encode("utf-16-le"))//2>255):
            raise AppError("L'archive contient un chemin incompatible ou dangereux sur Windows : "+archive_member_label(original or "/".join(parts)))
    return parts

def safe_parts(name):
    return validate_windows_parts(archive_path_parts(name),name)

def skip_platform_file(parts, isdir):
    """DDLC for Windows does not need the bundled macOS .app or Unix runtime."""
    low=[p.lower().rstrip(" .") for p in parts]
    if not low or "__macosx" in low or low[-1]==".ds_store" or low[-1].startswith("._"):
        return True
    dirs=low if isdir else low[:-1]
    if any(p.endswith(".app") for p in dirs):
        return True
    for i,part in enumerate(dirs[:-1]):
        if part=="lib" and re.match(r"^(?:py[23]-)?(?:linux|darwin|macos|mac)(?:-|$)",dirs[i+1]):
            return True
    return False

def archive_prefix(entries):
    # Work out the common outer directory of actual files. Do not remove any
    # meaningful game/runtime folder; only redundant archive wrappers.
    parents=[parts[:-1] for _,parts,isdir in entries if not isdir]
    if not parents: return ()
    prefix=[]
    structural={"game","lib","renpy","characters","images","audio","fonts","gui","mod_assets","modassets","python-packages","saves","cache","tl","bgm","sfx"}
    for i,part in enumerate(parents[0]):
        if part.lower().rstrip(" .") in structural or any(len(other)<=i or other[i]!=part for other in parents): break
        prefix.append(part)
    return tuple(prefix)

def safe_extract(src, dest):
    with Path(src).open("rb") as f:kind=discovery.archive_kind(f.read(8))
    if kind=="rar":return safe_extract_rar(src,dest)
    return safe_extract_zip(src,dest)

def zip_extraction_plan(z):
    """Preflight the whole ZIP before opening any output file."""
    infos=z.infolist()
    if len(infos)>80000:raise AppError("Archive trop volumineuse (limite 80 000 entrées).")
    entries=[]
    for i in infos:
        # orig_filename detects NUL names that zipfile otherwise truncates.
        parts=archive_path_parts(i.orig_filename)
        isdir=i.is_dir() or i.filename.endswith("\\")
        if not parts or skip_platform_file(parts,isdir):continue
        if stat.S_ISLNK(i.external_attr>>16) or i.external_attr & 0x400 or stat.S_IFMT(i.external_attr>>16) not in (0,stat.S_IFREG,stat.S_IFDIR):
            raise AppError("Liens symboliques refusés dans le ZIP : "+archive_member_label(i.orig_filename))
        if i.compress_type not in (zipfile.ZIP_STORED,zipfile.ZIP_DEFLATED,zipfile.ZIP_BZIP2,zipfile.ZIP_LZMA,getattr(zipfile,"ZIP_ZSTANDARD",-1),20):raise AppError("Compression ZIP non prise en charge.")
        if i.flag_bits&1:raise AppError("Les ZIP protégés par un mot de passe ne sont pas pris en charge.")
        entries.append((i,parts,isdir))
    prefix=archive_prefix(entries)
    planned=[];files=set();directories={}
    for i,parts,isdir in entries:
        if prefix and parts[:len(prefix)]==prefix:parts=parts[len(prefix):]
        elif prefix and isdir:continue
        if not parts:continue
        # The discarded wrapper need not be a valid Windows filename; only
        # the remaining paths are created. No game asset is silently renamed.
        validate_windows_parts(parts,i.orig_filename)
        key=tuple(part.casefold() for part in parts)
        for n in range(1,len(parts)+(1 if isdir else 0)):
            parent=key[:n]
            if parent in files or (parent in directories and directories[parent]!=parts[:n]):
                raise AppError("Chemins d’archive en conflit : "+archive_member_label(i.orig_filename))
            directories[parent]=parts[:n]
        if not isdir:
            if key in files or key in directories:
                raise AppError("Fichiers en double ou en conflit dans l'archive : "+archive_member_label(i.orig_filename))
            files.add(key)
        planned.append((i,parts,isdir))
    return prefix,planned

def safe_extract_zip(src, dest):
    target=dest
    try:
        with zipfile.ZipFile(src) as z:
            prefix,entries=zip_extraction_plan(z)
            expanded=sum(i.file_size for i,_,_ in entries)
            if expanded>LIMIT_EXPANDED:
                raise AppError("Archive trop volumineuse (limite 30 Go décompressés).")
            if shutil.disk_usage(dest).free<expanded+32*1024**2:
                raise AppError("Pas assez d'espace disque pour décompresser ce ZIP.")
            for i,parts,isdir in entries:
                target=dest.joinpath(*parts)
                if isdir:target.mkdir(parents=True,exist_ok=True)
                else:
                    target.parent.mkdir(parents=True,exist_ok=True)
                    with z.open(i) as inp,target.open("xb") as out:
                        shutil.copyfileobj(inp,out,1024*1024)
                    if target.suffix.lower()=='.save':doki_v26.restore_mtime(i,target)
            return "/".join(prefix)
    except zipfile.BadZipFile as e:
        raise AppError("Ce fichier n'est pas un ZIP valide ou il est endommagé.") from e
    except (OSError,RuntimeError) as e:
        if os.name=="nt" and (len(str(target))>=248 or getattr(e,"winerror",None)==206):
            raise AppError("Le chemin Windows est trop long. Ferme DokiShelf, déplace son dossier entier (Bibliotheque comprise) vers un chemin plus court, par exemple C:\\Jeux\\DokiShelf, puis réessaie.") from e
        raise AppError("Extraction impossible : "+str(e)) from e

def rar_members_bsdtar(src):
    """Use Windows' system bsdtar to stream RAR contents as tar; never let it extract onto disk."""
    exe=Path(os.environ.get("SystemRoot","C:/Windows"))/"System32"/"tar.exe" if os.name=="nt" else shutil.which("bsdtar")
    if not exe or not Path(exe).is_file():raise AppError("L’extracteur RAR du système est introuvable. Mets Windows à jour ou convertis ce RAR en ZIP avec 7-Zip.")
    flags=getattr(subprocess,"CREATE_NO_WINDOW",0) if os.name=="nt" else 0
    with tempfile.TemporaryFile() as err:
        proc=subprocess.Popen([str(exe),"-cf","-","@"+str(Path(src).resolve())],stdout=subprocess.PIPE,stderr=err,stdin=subprocess.DEVNULL,creationflags=flags)
        try:
            with tarfile.open(fileobj=proc.stdout,mode="r|*") as archive:
                for item in archive:
                    if item.isdir():yield item.name,item.size,True,None
                    elif item.isfile():yield item.name,item.size,False,archive.extractfile(item)
                    else:raise AppError("Liens et fichiers spéciaux refusés dans le RAR.")
            if proc.wait(timeout=60)!=0:
                err.seek(0);raise AppError("RAR non pris en charge ou endommagé : "+err.read(350).decode("utf-8","replace"))
        finally:
            if proc.stdout:proc.stdout.close()
            if proc.poll() is None:proc.kill();proc.wait()

def rar_members_libarchive(src):
    """Use the installed libarchive on non-Windows systems; read member data only."""
    import ctypes as c,ctypes.util
    name=ctypes.util.find_library("archive")
    if not name:yield from rar_members_bsdtar(src);return
    lib=c.CDLL(name);P=c.c_void_p
    def fn(n,restype,*argtypes):
        f=getattr(lib,n);f.restype=restype;f.argtypes=list(argtypes);return f
    new=fn("archive_read_new",P);free=fn("archive_read_free",c.c_int,P)
    support=fn("archive_read_support_format_rar",c.c_int,P);support5=fn("archive_read_support_format_rar5",c.c_int,P)
    filters=fn("archive_read_support_filter_all",c.c_int,P);op=fn("archive_read_open_filename",c.c_int,P,c.c_char_p,c.c_size_t)
    nxt=fn("archive_read_next_header",c.c_int,P,c.POINTER(P));pathname=fn("archive_entry_pathname",c.c_char_p,P)
    kind=fn("archive_entry_filetype",c.c_uint,P);size=fn("archive_entry_size",c.c_longlong,P)
    link=fn("archive_entry_hardlink",c.c_char_p,P);sym=fn("archive_entry_symlink",c.c_char_p,P)
    read=fn("archive_read_data",c.c_ssize_t,P,P,c.c_size_t);error=fn("archive_error_string",c.c_char_p,P)
    handle=new()
    if not handle:raise AppError("Impossible d’initialiser l’extracteur RAR.")
    def fail():return AppError("RAR endommagé, chiffré ou non pris en charge : "+(error(handle) or b"").decode("utf-8","replace")[:300])
    class Reader:
        def read(self,n):
            b=c.create_string_buffer(n);got=read(handle,b,n)
            if got<0:raise fail()
            return b.raw[:got]
    try:
        filters(handle);support(handle);support5(handle)
        if op(handle,os.fsencode(src),10240)!=0:raise fail()
        entry=P()
        while True:
            rc=nxt(handle,c.byref(entry))
            if rc==1:break
            if rc!=0:raise fail()
            raw=pathname(entry);ft=kind(entry)
            if not raw or link(entry) or sym(entry) or ft not in (stat.S_IFDIR,stat.S_IFREG):raise AppError("Liens et fichiers spéciaux refusés dans le RAR.")
            yield raw.decode("utf-8","surrogateescape"),size(entry),ft==stat.S_IFDIR,None if ft==stat.S_IFDIR else Reader()
    finally:free(handle)

def safe_extract_rar(src,dest):
    # Never invoke external extract-to-folder commands on untrusted archives. Validate
    # each path, member type and size before creating the destination file ourselves.
    entries=[];seen=set();expanded=0;count=0
    source=rar_members_bsdtar(src) if os.name=="nt" else rar_members_libarchive(src)
    try:
        for name,size,isdir,stream in source:
            count+=1
            if count>80000:raise AppError("Archive trop volumineuse (limite 80 000 entrées).")
            parts=archive_path_parts(name)
            if not parts or skip_platform_file(parts,isdir):continue
            validate_windows_parts(parts,name)
            if size<0 or expanded+size>LIMIT_EXPANDED:raise AppError("Archive trop volumineuse (limite 30 Go décompressés).")
            key="/".join(parts).casefold()
            if key in seen and not isdir:raise AppError("Fichiers en double dans l'archive.")
            seen.add(key);target=dest.joinpath(*parts);entries.append((None,parts,isdir))
            if isdir:target.mkdir(parents=True,exist_ok=True);continue
            if shutil.disk_usage(dest).free<size+32*1024**2:raise AppError("Pas assez de place pour décompresser le RAR.")
            target.parent.mkdir(parents=True,exist_ok=True);remaining=size
            with target.open("xb") as out:
                while remaining:
                    chunk=stream.read(min(remaining,1024*1024))
                    if not chunk:raise AppError("RAR incomplet ou endommagé.")
                    out.write(chunk);remaining-=len(chunk)
                if stream.read(1):raise AppError("Taille d'un fichier RAR incohérente.")
            expanded+=size
        prefix=archive_prefix(entries)
        if prefix:
            leaf=dest.joinpath(*prefix)
            # Move the common wrapper out of the way, then flatten it as for ZIP.
            tmp=dest.parent/(".rar-wrapper-"+uuid.uuid4().hex)
            leaf.rename(tmp)
            try:
                for child in list(dest.iterdir()):
                    if child.is_dir():shutil.rmtree(child)
                    else:child.unlink()
                for child in list(tmp.iterdir()):child.rename(dest/child.name)
            finally:shutil.rmtree(tmp,ignore_errors=True)
        return "/".join(prefix)
    except (OSError,tarfile.TarError,RuntimeError) as e:raise AppError("Extraction RAR impossible : "+str(e)[:400]) from e
    finally:source.close()

def choose_layout(payload):
    """Return mode, directory relative to payload, and executable candidates."""
    dirs = [payload]
    for root, dnames, files in os.walk(payload):
        root = Path(root)
        depth = len(root.relative_to(payload).parts)
        dnames[:] = [d for d in dnames if d.lower() not in ("lib", "renpy", "cache", "__macosx", "saves", "characters")]
        if depth >= 3:
            dnames[:] = []
        if root != payload:
            dirs.append(root)
    def exes(path):
        result = []
        for f in path.iterdir():
            if f.is_file() and f.suffix.lower() == ".exe" and not re.search(r"(?i)unins|uninstall|setup|updater|crash|helper", f.name):
                result.append(f.name)
        return sorted(result, key=lambda x: (x.lower() in ("ddlc.exe", "game.exe"), x.lower()))
    candidates = []
    for path in dirs:
        present_game = (path/"game").is_dir()
        executables = exes(path)
        # A Windows Ren'Py bundle needs its runtime as well as an executable.
        if present_game and executables and (path/"renpy").is_dir() and (path/"lib").is_dir():
            candidates.append((len(path.relative_to(payload).parts), path, executables))
    if candidates:
        _, p, es = min(candidates, key=lambda c: c[0])
        return "standalone", p.relative_to(payload).as_posix(), es
    for p in sorted(dirs, key=lambda p: len(p.relative_to(payload).parts)):
        if (p/"game").is_dir():
            return "overlay", p.relative_to(payload).as_posix(), []
    # Archive containing the game folder contents directly, or in one wrapper.
    for p in sorted(dirs, key=lambda p: len(p.relative_to(payload).parts)):
        if any(f.is_file() and f.suffix.lower() in (".rpa", ".rpy", ".rpyc") for f in p.iterdir()):
            return "gamefiles", p.relative_to(payload).as_posix(), []
    raise AppError("Aucun mod Ren'Py détecté. Le ZIP doit contenir game/, des fichiers .rpa/.rpyc ou un jeu autonome.")

# Never unpickle executable opcodes. Only plain-data RPA index structures are permitted.
SAFE_PICKLE = {"PROTO","STOP","FRAME","MARK","EMPTY_DICT","DICT","SETITEM","SETITEMS",
    "EMPTY_LIST","LIST","APPEND","APPENDS","EMPTY_TUPLE","TUPLE","TUPLE1","TUPLE2","TUPLE3",
    "BININT","BININT1","BININT2","INT","LONG","LONG1","LONG4","NONE","NEWTRUE","NEWFALSE",
    "BINUNICODE","SHORT_BINUNICODE","UNICODE","BINUNICODE8","STRING","BINSTRING","SHORT_BINSTRING",
    "BINBYTES","SHORT_BINBYTES","BINBYTES8","BINPUT","LONG_BINPUT","PUT","BINGET","LONG_BINGET","GET","MEMOIZE"}
def rpa_index(path):
    with path.open("rb") as f:
        h = f.readline(128).split()
        if not h or h[0] not in (b"RPA-3.0", b"RPA-2.0"):
            return {}
        offset = int(h[1], 16)
        key = int(h[2], 16) if h[0] == b"RPA-3.0" else 0
        if not 0 < offset < path.stat().st_size:
            return {}
        f.seek(offset)
        compressed = f.read(16*1024**2 + 1)
        if len(compressed) > 16*1024**2:
            return {}
        dec = zlib.decompressobj()
        data = dec.decompress(compressed, 32*1024**2)
        if not dec.eof or dec.unconsumed_tail:
            return {}
        if any(op.name not in SAFE_PICKLE for op, _, _ in pickletools.genops(data)):
            return {}
        idx = pickle.loads(data, encoding="bytes")
        if not isinstance(idx, dict):
            return {}
        result = {}
        for name, entries in idx.items():
            if isinstance(name, bytes): name = name.decode("utf-8", "replace")
            if not isinstance(name, str) or not isinstance(entries, (tuple,list)):
                continue
            parts=[]
            for e in entries:
                if not isinstance(e,(tuple,list)) or len(e) not in (2,3) or type(e[0]) is not int or type(e[1]) is not int:
                    parts=[]; break
                a,b=e[0]^key,e[1]^key
                pre=e[2] if len(e)==3 else b""
                if isinstance(pre,str): pre=pre.encode("latin-1","replace")
                if not isinstance(pre,bytes) or a < 0 or b < 0 or a+b > offset:
                    parts=[]; break
                parts.append((a,b,pre))
            if parts: result[name]=parts
        return result

def image_type(data):
    if len(data) < 24: return None
    if data.startswith(b"\x89PNG\r\n\x1a\n") and data[12:16]==b"IHDR":
        w,h=struct.unpack(">II",data[16:24])
        return "png" if 0<w<=10000 and 0<h<=10000 else None
    if data[:3]==b"\xff\xd8\xff": return "jpg"
    if data[:4]==b"RIFF" and data[8:12]==b"WEBP": return "webp"
    return None

def asset_key(name):
    name=name.replace("\\","/").strip().strip('"\'').lower().lstrip("./")
    return name[5:] if name.startswith("game/") else name

IMAGE_SUFFIXES=(".png",".jpg",".jpeg",".webp")
SCRIPT_SUFFIXES=(".rpy",".rpyc",".rpym",".rpymc")
LOGO_VERSION=2
def logo_script(name):
    basename=Path(name).stem.lower()
    return any(s in basename for s in ("screen","splash","definition","gui","title","menu","option","image","script")) and not any(s in basename for s in ("chapter","poem","ch0","ch1","ch2","ch3","day","console"))

def read_resource(entry,limit=LIMIT_COVER):
    name,file,parts=entry
    if parts is None:
        if file.stat().st_size>limit: return None
        return file.read_bytes()
    if sum(length+len(prefix) for _,length,prefix in parts)>limit: return None
    with file.open("rb") as f:
        chunks=[]
        for offset,length,prefix in parts:
            f.seek(offset); data=f.read(length)
            if len(data)!=length: return None
            chunks.append(prefix+data)
        return b"".join(chunks)

def inventory(root):
    images=[]; scripts=[]
    skip={"lib","renpy","saves","cache","characters","python-packages","__macosx",".git"}
    for dirname,dirs,files in os.walk(root):
        dirs[:]=[d for d in dirs if d.lower() not in skip and not d.lower().endswith(".app")]
        for f in files:
            path=Path(dirname)/f
            if path.is_symlink(): continue
            name=asset_key(path.relative_to(root).as_posix())
            suffix=path.suffix.lower()
            if suffix in IMAGE_SUFFIXES: images.append((name,path,None))
            elif suffix in SCRIPT_SUFFIXES and logo_script(name): scripts.append((name,path,None))
            elif suffix==".rpa":
                try:
                    for raw,parts in rpa_index(path).items():
                        name=asset_key(raw)
                        if name.endswith(IMAGE_SUFFIXES): images.append((name,path,parts))
                        elif name.endswith(SCRIPT_SUFFIXES) and logo_script(name): scripts.append((name,path,parts))
                except Exception: continue
    return images,scripts

def limited_inflate(blob,max_size):
    dec=zlib.decompressobj()
    raw=dec.decompress(blob,max_size+1)
    if len(raw)>max_size or not dec.eof or dec.unconsumed_tail: raise ValueError("Compressed resource too large")
    return raw

def script_strings(data):
    # Read constants from Ren'Py bytecode without importing or executing it.
    if data.startswith(b"RENPY RPC2"):
        pos=10; payload=None
        while pos+12<=len(data):
            slot,start,length=struct.unpack_from("<III",data,pos);pos+=12
            if not slot: break
            if slot==1 and 0<=start<=len(data) and 0<length<=len(data)-start: payload=data[start:start+length];break
        if payload is None: return []
        raw=limited_inflate(payload,16*1024**2)
    else: raw=limited_inflate(data,16*1024**2)
    strings=[]
    for op,arg,_ in pickletools.genops(raw):
        if isinstance(arg,str): strings.append(arg)
        elif isinstance(arg,bytes) and len(arg)<1000:
            try: strings.append(arg.decode("utf-8"))
            except UnicodeError: pass
        if len(strings)>100000: break
    return strings

IMAGE_REF_RE=re.compile(r"""["']([^"'\r\n]+?\.(?:png|jpe?g|webp))["']""",re.I)
def find_image_refs(value):
    refs=IMAGE_REF_RE.findall(value)
    bare=value.strip().strip(chr(34)+chr(39))
    if len(bare)<300 and bare.lower().endswith(IMAGE_SUFFIXES) and not any(ch in bare for ch in "\n\r\"'()"): refs.append(bare)
    return [asset_key(x) for x in refs if len(x)<300]

def logo_name(value):
    value=re.sub(r"[^a-z0-9]","",value.lower())
    return value in ("menulogo","mainmenulogo","modlogo","titlelogo","logotitle","titlescreenlogo","logo","maintitle","gametitle","titlegraphic","guilogo")

def script_logo_refs(scripts):
    scores={}
    def add(ref,points):
        scores[ref]=max(scores.get(ref,0),points)
    for entry in scripts[:100]:
        try:
            data=read_resource(entry,4*1024**2)
            if not data:continue
            if entry[0].endswith((".rpy",".rpym")):
                lines=data.decode("utf-8","replace").splitlines()
                for i,line in enumerate(lines):
                    m=re.match(r"\s*image\s+([^:=]+?)\s*[:=]",line,re.I)
                    if m and logo_name(m.group(1).strip()):
                        for l in lines[i:i+14]:
                            if l!=line and l.strip() and not l[0].isspace():break
                            paths=find_image_refs(l)
                            if paths:
                                for ref in paths: add(ref,430)
                                break
                    for ref in find_image_refs(line):
                        if "logo" in ref or "title" in ref:add(ref,30)
            else:
                strings=script_strings(data)
                for i,value in enumerate(strings):
                    if len(value)>500:continue
                    if logo_name(value):
                        context=strings[max(0,i-12):i]
                        # "imgname" identifies an actual image definition in compiled Ren'Py AST.
                        definition="imgname" in context or "Image" in context or any(x.startswith("store.gui") for x in context[-3:])
                        if definition:
                            for v in strings[i+1:i+32]:
                                if v in ("imgname","Screen","label"):break
                                paths=find_image_refs(v)
                                if paths:
                                    for ref in paths:add(ref,430)
                                    break
                    for ref in find_image_refs(value):
                        if "logo" in ref or "title" in ref:add(ref,30)
        except Exception:continue
    return scores

def normalized_words(value):
    value=unicodedata.normalize("NFKD",value).encode("ascii","ignore").decode().lower()
    return re.findall(r"[a-z0-9]+",value)
def title_key(title):
    ignored={"doki","ddlc","literature","club","mod","chapter","part","demo","windows","pc","renpy7mod","renpy8mod","full","release","the","a","of","and"}
    return "".join(w for w in normalized_words(title) if w not in ignored and not w.isdigit())

def score_cover(name,title="",ref_score=0):
    name=asset_key(name);base=name.rsplit("/",1)[-1].rsplit(".",1)[0]
    if not name.endswith(IMAGE_SUFFIXES):return -1
    # Avoid menu decoration, sprites, overlays, warning screens and story art.
    bad=("hover","_idle","button","_mask","menu_art","menu_particle","menu_fade","menu_bg","game_menu","overlay","textbox","notification","warning","nsfw","blood","gore","death")
    if any(w in base for w in bad):return -1
    if re.search(r"(?:logo|title)[-_ ]?(?:bg|back|background|base|circle|border|shine|shadow|glow|frame|outline|blank|placeholder)",base) or ("background" in base and "logo" not in base):return -1
    if "template" in base or base in ("ddlc","ddlc_logo","teamsalvato","team_salvato","renpy","renpy_logo"):return -1
    n="".join(normalized_words(base)); key=title_key(title)
    score=0
    if "modlogo" in n or "menulogo" in n or "titlelogo" in n: score=180
    elif "logo" in n:score=120
    elif base in ("cover","thumbnail","poster","banner","title","title_screen","titlescreen"):score=105
    elif "title" in n:score=95
    elif "mainmenu" in n:score=40
    if len(key)>=5 and (key in n or (len(n)>=7 and n in key)):score=max(score,210)
    if ref_score>=400:score=max(score,ref_score)
    elif score:score+=ref_score
    if not score:return -1
    if any(x in name for x in ("mod_assets/","modassets/","custom/")):score+=40
    if name=="gui/logo.png" or name.endswith("/gui/logo.png"):score-=20
    # A non-specific splash is usually a studio logo, not the mod title.
    if "splash" in base and not (len(key)>=5 and key in n) and ref_score<400:score-=70
    return score

def png_samples(data):
    """Approximate PNG visual complexity without requiring third-party packages."""
    try:
        # Pillow, if already available, makes large and interlaced PNGs quick to inspect.
        from PIL import Image
        import io
        with Image.open(io.BytesIO(data)) as im:
            if im.width*im.height>20000000:return None
            im=im.convert("RGBA");im.thumbnail((48,48))
            return list(im.get_flattened_data() if hasattr(im,"get_flattened_data") else im.getdata()),im.width,im.height
    except Exception:pass
    if not data.startswith(b"\x89PNG\r\n\x1a\n"):return None
    try:
        w,h,depth,kind,_,_,interlace=struct.unpack_from(">IIBBBBB",data,16)
        channels={0:1,2:3,3:1,4:2,6:4}.get(kind)
        if not channels or depth!=8 or interlace or w*h>2500000:return None
        pos=8;packed=[];palette=b"";alpha=b""
        while pos+12<=len(data):
            size=struct.unpack_from(">I",data,pos)[0];typ=data[pos+4:pos+8];chunk=data[pos+8:pos+8+size];pos+=size+12
            if typ==b"IDAT":packed.append(chunk)
            elif typ==b"PLTE":palette=chunk
            elif typ==b"tRNS":alpha=chunk
            elif typ==b"IEND":break
        stride=w*channels
        raw=limited_inflate(b"".join(packed),(stride+1)*h)
        if len(raw)!=(stride+1)*h:return None
        xs=[min(w-1,(x*w)//min(48,w)) for x in range(min(48,w))]
        ys={min(h-1,(y*h)//min(48,h)) for y in range(min(48,h))}
        previous=bytearray(stride);pixels=[]
        def paeth(a,b,c):
            p=a+b-c;pa,pb,pc=abs(p-a),abs(p-b),abs(p-c)
            return a if pa<=pb and pa<=pc else b if pb<=pc else c
        for y in range(h):
            pos=y*(stride+1);f=raw[pos];row=bytearray(raw[pos+1:pos+1+stride])
            if f==1:
                for i in range(channels,stride):row[i]=(row[i]+row[i-channels])&255
            elif f==2:
                row=bytearray((a+b)&255 for a,b in zip(row,previous))
            elif f==3:
                for i in range(stride):row[i]=(row[i]+((row[i-channels] if i>=channels else 0)+previous[i])//2)&255
            elif f==4:
                for i in range(stride):row[i]=(row[i]+paeth(row[i-channels] if i>=channels else 0,previous[i],previous[i-channels] if i>=channels else 0))&255
            elif f!=0:return None
            if y in ys:
                for x in xs:
                    ix=x*channels
                    if kind==6:pixels.append(tuple(row[ix:ix+4]))
                    elif kind==2:pixels.append((*row[ix:ix+3],255))
                    elif kind==0:pixels.append((row[ix],)*3+(255,))
                    elif kind==4:pixels.append((row[ix],)*3+(row[ix+1],))
                    else:
                        pi=row[ix];rgb=palette[pi*3:pi*3+3]
                        if len(rgb)!=3:return None
                        pixels.append((*rgb,alpha[pi] if pi<len(alpha) else 255))
            previous=row
        return pixels,len(xs),len(ys)
    except Exception:return None

def visual_penalty(data):
    result=png_samples(data)
    if not result:return 0
    pixels,w,h=result
    if not pixels:return -250
    opaque=[p for p in pixels if p[3]>=48]
    if len(opaque)<max(3,len(pixels)//100):return -280
    colors={tuple(c//24 for c in p[:3]) for p in opaque}
    # Count color/opacity transitions in the downsampled image. Plain discs and
    # blank logos have very few compared to lettering or illustrated logos.
    def key(p):return tuple(c//32 for c in p[:3]) if p[3]>=48 else None
    q=[key(p) for p in pixels]
    edges=sum(q[y*w+x]!=q[y*w+x-1] for y in range(h) for x in range(1,w))+sum(q[y*w+x]!=q[(y-1)*w+x] for y in range(1,h) for x in range(w))
    ratio=edges/max(1,2*w*h-w-h)
    # Sparse lettering has many transitions relative to its visible area.
    relative_edges=edges/max(1,len(opaque))
    if len(colors)<=3 and ratio<0.09 and relative_edges<0.35:return -300
    if len(colors)<=8 and ratio<0.13 and relative_edges<0.45 and len(opaque)<len(pixels)*0.90:return -270
    if len(colors)<=6 and ratio<0.045 and relative_edges<0.30:return -270
    if len(colors)<=8 and ratio<0.085 and relative_edges<0.40:return -90
    return 0

def base_logo_hashes(root):
    if not root or not root.exists():return set()
    hashes=set()
    images,_=inventory(root)
    for entry in images:
        name=entry[0]
        if "logo" not in name.rsplit("/",1)[-1] and "title" not in name.rsplit("/",1)[-1]:continue
        try:
            data=read_resource(entry)
            if data and image_type(data):hashes.add(hashlib.sha256(data).digest())
        except Exception:continue
    return hashes

def ranked_covers(root,title="",base_hashes=None,limit=4):
    images,scripts=inventory(root)
    refs=script_logo_refs(scripts)
    basename_refs={}
    for name,s in refs.items():basename_refs[name.rsplit("/",1)[-1]]=max(basename_refs.get(name.rsplit("/",1)[-1],0),s)
    # A base-name-only match is lower confidence if several files share the name.
    counts={}
    for name,_,_ in images:counts[name.rsplit("/",1)[-1]]=counts.get(name.rsplit("/",1)[-1],0)+1
    potential=[]
    for entry in images:
        name,file,parts=entry;base=name.rsplit("/",1)[-1]
        r=refs.get(name,0)
        if not r and counts[base]==1:r=max(0,basename_refs.get(base,0)-10)
        score=score_cover(name,title,r)
        if score<=0:continue
        if "mod" in file.stem.lower() and parts is not None:score+=20
        potential.append((score,entry))
    candidates=[];seen=set()
    for score,entry in sorted(potential,key=lambda x:x[0],reverse=True)[:18]:
        # Visual inspection only subtracts score. Stop early when remaining
        # filenames cannot beat the already selected results.
        if len(candidates)>=limit and score<=candidates[-1]["score"]:break
        try:
            data=read_resource(entry)
            if not data or not image_type(data):continue
            digest=hashlib.sha256(data).digest()
            if digest in seen or digest in (base_hashes or ()):continue
            seen.add(digest)
            penalty=visual_penalty(data)
            # Even explicit references can point at a blank compositing layer.
            if penalty<=-250:continue
            score+=penalty
            if score<65:continue
            candidates.append({"name":entry[0],"score":score,"data":data})
            candidates.sort(key=lambda x:x["score"],reverse=True)
            del candidates[limit:]
        except Exception:continue
    return candidates

def find_cover(root,title="",base_hashes=None):
    results=ranked_covers(root,title,base_hashes,limit=1)
    return results[0]["data"] if results else None

class Shelf:
    def __init__(self, path):
        import doki_vault as vault
        self.vault=vault.Vault(path)
        self.root=self.vault.root
        self.modsdir=self.root/"mods"; self.modsdir.mkdir(exist_ok=True)
        self.statefile=self.root/"library.json"
        self.lock=threading.RLock()
        self.processes={}
        self.live_sessions=None
        self.standby=None
        self.last_seen=time.monotonic()
        self.busy=False
        self._logo_base_key=None; self._logo_base_hashes=set(); self.logo_choices={}
        if self.statefile.exists():
            try: self.state=json.loads(self.statefile.read_text(encoding="utf-8"))
            except (OSError,ValueError) as e: raise AppError("La bibliothèque est illisible. Sauvegarde library.json avant de la réparer.") from e
            if not isinstance(self.state,dict) or not isinstance(self.state.get("mods"),list) or not isinstance(self.state.get("tiers"),list): raise AppError("Bibliothèque incompatible.")
        else:
            self.state={"mods":[],"tiers":copy.deepcopy(TIERS),"base":None}
            self.save()
        # Keep previous snapshots intact. Only create the current migration snapshot.
        if self.state.get("mods") or "journal3" in self.state:
            workspace.backup(self.statefile,"library.pre-4.6.json")
        if "journal3" not in self.state and self.state["mods"]:
            prior=self.root/"library.pre-3.json"
            if not prior.exists():
                tmp=prior.with_suffix(".tmp-"+uuid.uuid4().hex)
                try:
                    shutil.copyfile(self.statefile,tmp)
                    if tmp.read_bytes()!=self.statefile.read_bytes():raise AppError("Sauvegarde des données impossible.")
                    os.replace(tmp,prior)
                finally:tmp.unlink(missing_ok=True)
        # One-way retirement of the in-game integration, preserving all other
        # settings, historic session data, covers and manual save files.
        # Save a metadata-only recovery snapshot before the new schema is used.
        backup=self.root/"library.pre-2.2.json"
        if self.statefile.exists() and not backup.exists():
            try:shutil.copy2(self.statefile,backup)
            except OSError:pass
        self.cleanup_result={"removed":0,"pending":0,"warnings":[]}
        changed=False
        for settings in [self.state.get("enhanced"), *(m.get("enhanced") for m in self.state["mods"])]:
            if isinstance(settings,dict):
                for key in enhanced.RETIRED_FEATURES:
                    if key in settings:
                        del settings[key]
                        changed=True
        if changed:self.save()
        self.cleanup_ingame()
        self.downloads=discovery.Downloads(self)
        self.updater=updater.Updater(HERE)
        self.extras=doki_extras.Extras(self,rpa_index,read_resource,image_type)
        self.quizzes=doki_v22.Quizzes(self)
        self.refresh_metadata()
    def refresh_metadata(self):
        with self.lock:
            rows=discovery.catalog(self.state)
            changed=0
            for m in self.state["mods"]:
                root=self.moddir(m["id"])/"payload"/m.get("relative",".")
                if discovery.enrich(m,rows,root):changed+=1
            if changed:self.save()
            return changed
    def store_catalog(self,row):
        row=discovery.filter_catalog_links(row)
        with self.lock:
            prev=next((x for x in discovery.catalog(self.state) if (x.get("page") and row.get("page") and x["page"].rstrip("/")==row["page"].rstrip("/")) or discovery.norm(x["title"])==discovery.norm(row["title"])),None)
            if prev:
                merged=dict(prev)
                merged.update({k:v for k,v in row.items() if k!="id" and v not in ("",None,[])})
                row=merged
            extra=[r for r in self.state.get("catalog_extra",[]) if r.get("id")!=row["id"]]
            self.state["catalog_extra"]=([row]+extra)[:500]
            self.refresh_metadata()
            self.save()
        return row
    def add_catalog(self,url):
        return self.store_catalog(discovery.lookup_page(url))
    def search_catalog_online(self,title):
        if discovery.manual_only({"title":title}):raise AppError("Manual ZIP import only.")
        title=str(title).strip()[:150]
        if len(title)<2:raise AppError("Indique le titre du mod.")
        key=discovery.norm(title)
        if not key:raise AppError("Indique le titre du mod.")
        existing=next((r for r in discovery.catalog(self.state) if discovery.match_mod({"title":title},[r])),None)
        if existing:return existing
        slug=re.sub(r"[^a-z0-9]+","-",unicodedata.normalize("NFKD",title.lower())).strip("-")
        for url in ("https://dokimods.me/mods/"+slug,"https://ddmc.site/pages/mods/standard/"+key):
            try:
                row=discovery.lookup_page(url)
                # Refuse unrelated redirects or generic landing pages.
                if discovery.title_variants(title)&discovery.title_variants(row["title"]):
                    return self.store_catalog(row)
            except (OSError,ValueError):continue
        raise AppError("Titre introuvable par recherche directe. Ouvre DokiMods ou DDMC, puis colle la page du mod.")
    def game_dirs(self,m):
        folder=self.moddir(m["id"])
        root=folder.resolve()
        if not root.is_relative_to(self.modsdir.resolve()):
            return []
        # The old hook was placed either inside the standalone payload,
        # or in the independently prepared installation.
        candidates=[folder/"installed"/"game",folder/"payload"/m.get("relative","")/"game"]
        return list(dict.fromkeys(p.resolve() for p in candidates
                                  if p.is_dir() and p.resolve().is_relative_to(root)))
    def cleanup_ingame(self):
        with self.lock:
            active=self.active_mods()
            result={"removed":0,"pending":0,"warnings":[]}
            for m in self.state["mods"]:
                try:
                    dirs=self.game_dirs(m)
                    if m["id"] in active:
                        # Never change files while a tracked game is running.
                        if any((game/(enhanced.HOOK+".rpy")).exists() or
                               (game/(enhanced.HOOK+".rpyc")).exists() or
                               (game/enhanced.SESSION_CONFIG).exists() for game in dirs):
                            result["pending"]+=1
                        continue
                    for game in dirs:
                        report=enhanced.cleanup_game(game)
                        result["removed"]+=report["removed"]
                        result["warnings"].extend(m["title"]+": "+w for w in report["warnings"])
                except (OSError,ValueError,TypeError) as exc:
                    result["warnings"].append(m.get("title","Mod")+": "+str(exc))
            self.cleanup_result=result
            return result
    def save(self):
        with self.lock:
            workspace.write_library(self.statefile,self.state)
    def record(self,id):
        if not re.fullmatch(r"[a-f0-9]{32}",str(id)): raise AppError("Identifiant invalide.")
        for m in self.state["mods"]:
            if m["id"]==id: return m
        raise AppError("Mod introuvable.")
    def moddir(self,id):
        if not re.fullmatch(r"[a-f0-9]{32}",str(id)): raise AppError("Identifiant invalide.")
        return self.modsdir/id
    def track(self, force=False):
        # The detached worker owns timing; closing the UI does not end a session.
        for id, (proc, folder) in list(self.processes.items()):
            if proc.poll() is not None:
                self.processes.pop(id, None)
                if self.standby:self.standby.warm()
        rows = enhanced.session_rows(self.root)
        self.live_sessions={r["id"] for r in rows if r.get("status") in ("starting","running")}
        _, _, _, changed = enhanced.statistics(self.state, rows)
        if changed:
            self.save()
        return rows
    def active_mods(self, rows=None):
        rows = self.track() if rows is None else rows
        return {r["mod_id"] for r in rows if r["status"] in ("starting", "running")} | set(self.processes)
    def update_enhanced(self, fields):
        with self.lock:
            current = enhanced.settings(self.state)
            for key in enhanced.FEATURES:
                if key in fields:
                    if type(fields[key]) is not bool: raise AppError("Réglage invalide.")
                    current[key] = fields[key]
            if "discord_id" in fields:
                client_id = str(fields["discord_id"]).strip()
                if client_id and not re.fullmatch(r"[0-9]{15,22}", client_id):
                    raise AppError("Application ID Discord invalide.")
                current["discord_id"] = client_id
            if "rpc" in fields:current["rpc"].update(enhanced.validate_rpc(fields["rpc"]))
            self.state["enhanced"] = current
            self.save()
    def session_report(self, id):
        if not enhanced.IDENT.fullmatch(str(id)): raise AppError("Session invalide.")
        report = self.root / "sessions" / id / "diagnostic"
        if not report.is_dir(): raise AppError("Aucun rapport disponible.")
        result = {}
        for name in ("summary.txt", "traceback.txt", "errors.txt", "launch-error.txt", "log.txt"):
            data = enhanced.bounded_file(report / name)
            if data: result[name] = data.decode("utf-8", errors="replace")
        return result
    def template_major(self,m):
        label=" ".join(str(m.get(k,"")) for k in ("relative","source","archive_root"))
        marker=re.search(r"(?i)renpy[-_ ]?([678])[-_ ]?(?:ddlc[-_ ]?)?mod",label)
        return int(marker.group(1)) if marker else None
    def python3_runtime(self,m,payload):
        major=self.template_major(m)
        if major is not None: return major>=8
        try:
            return any(p.name.lower().startswith(("py3-","python3")) for p in (payload/"lib").iterdir())
        except OSError:
            return False
    def standalone_requirements(self,m):
        """Recognize loose and compiled DDLC packs, including Renpy8-DDLCMod."""
        if m["mode"]!="standalone": return []
        payload=self.moddir(m["id"])/"payload"/m["relative"]
        game=payload/"game"
        major=self.template_major(m)
        imports_singleton=False
        compiled_definitions=False
        for defs in (game/"definitions.rpy",game/"definitions"/"definitions.rpy"):
            try:
                compiled_definitions |= defs.with_suffix(".rpyc").is_file()
                if defs.is_file():
                    with defs.open("rb") as f: imports_singleton |= bool(re.search(rb"\bimport\s+singleton\b|\bfrom\s+singleton\s+import\b",f.read(256*1024)))
            except OSError: pass
        # A previous Ren'Py crash is useful even if the archive has been renamed
        # and all game scripts are packed in RPAs. Inspect text only.
        crash_singleton=crash_archives=False
        try:
            with (payload/"traceback.txt").open("rb") as f:
                trace=f.read(256*1024)
                crash_singleton=bool(re.search(rb"No module named ['\"]?singleton(?:['\"]|\s|$)",trace))
                crash_archives=b"ddlc archive files not found" in trace.lower()
        except OSError: pass
        # Redux ships the engine and compiled scripts, but omits vanilla assets.
        redux=(str(m.get("exe","")).casefold()=="exitmusicredux.exe"
               or (payload/"ExitMusicRedux.py").is_file())
        template_like=major is not None or imports_singleton or compiled_definitions or crash_singleton
        requirements=[]
        if template_like or redux or crash_archives:
            requirements.extend(("audio.rpa","fonts.rpa","images.rpa"))
        package=game/"python-packages"
        # A compatible loose package is needed, even for Ren'Py 8 with compiled .rpyc.
        # Python 3 ignores the old Python 2 .pyo format.
        names=["singleton.py","singleton.pyc","singleton/__init__.py","singleton/__init__.pyc"]
        if not self.python3_runtime(m,payload): names.append("singleton.pyo")
        existing=any((folder/name).is_file() for folder in (package,game) for name in names)
        base_singleton=self.root/"base"/"game"/"python-packages"/"singleton.py"
        # With a base already configured, also repair renamed packed-script mods.
        # Do not impose a new dependency on genuinely self-contained games.
        optional=base_singleton.is_file() and (game/"scripts.rpa").is_file()
        if (template_like or optional) and not existing:
            requirements.append("python-packages/singleton.py")
        missing=["game/"+name for name in requirements if not (game/name).is_file()]
        # Older DDLC-compatible builds can omit the unchanged static engine resources
        # as well as the vanilla archives. Never insert older executable code.
        if major in (6,7) and (payload/"renpy"/"common").is_dir():
            for name in ("_transparent_tile.png","DejaVuSans.ttf","DejaVuSans-Bold.ttf"):
                if not (payload/"renpy"/"common"/name).is_file() and not (game/name).is_file():
                    missing.append("renpy/common/"+name)
        return missing
    def copy_missing_resource(self,src,dest):
        if dest.exists(): return
        dest.parent.mkdir(parents=True,exist_ok=True)
        fd,tmp=tempfile.mkstemp(prefix=".dokishelf-",dir=dest.parent)
        os.close(fd)
        try:
            shutil.copy2(src,tmp)
            if not dest.exists(): os.replace(tmp,dest)
        finally: Path(tmp).unlink(missing_ok=True)
    def complete_standalone(self,m,payload):
        missing=self.standalone_requirements(m)
        base=self.root/"base"
        if missing:
            if not (base/"DDLC.exe").is_file() or not all((base/name).is_file() for name in missing):
                raise AppError("Ce mod nécessite des fichiers du DDLC original. Configure une copie propre et complète de DDLC (ZIP PC officiel) dans Paramètres.")
            for name in missing:
                if name=="game/python-packages/singleton.py" and self.python3_runtime(m,payload):
                    # Validate the local original source using Python 3, without running it.
                    try: compile((base/name).read_bytes(), "singleton.py", "exec")
                    except (SyntaxError,ValueError) as e:
                        raise AppError("Le singleton.py de ta copie DDLC n'est pas compatible avec Python 3. Importe le ZIP PC original et réessaie.") from e
                self.copy_missing_resource(base/name,payload/name)
            # Do not recreate deleted character files on subsequent launches.
            if any(name.startswith("game/") for name in missing) and not (payload/"characters").exists() and (base/"characters").is_dir():
                shutil.copytree(base/"characters",payload/"characters")
        # Also complete other shared static files on older Ren'Py template packs.
        # This includes the common images/fonts/sounds, not .rpy, .rpyc, .py or libraries.
        old_template=self.template_major(m) in (6,7)
        common=base/"renpy"/"common"
        if old_template and common.is_dir():
            static={".png",".jpg",".jpeg",".webp",".ttf",".otf",".ogg",".wav",".mp3",".svg",".txt"}
            for src in common.rglob("*"):
                if src.is_file() and src.suffix.lower() in static:
                    self.copy_missing_resource(src,payload/"renpy"/"common"/src.relative_to(common))
    def complete_legacy_fonts(self,installed):
        """Keep classic font filenames available without mixing Ren'Py versions."""
        base_common=self.root/"base"/"renpy"/"common"
        game=installed/"game"
        if not game.is_dir():return
        crash=b""
        try:
            with (installed/"traceback.txt").open("rb") as f:crash=f.read(256*1024)
        except OSError:pass
        copied=False
        for name in ("DejaVuSans.ttf","DejaVuSans-Bold.ttf"):
            missing_reported=(b"Could not find font" in crash and name.encode() in crash)
            if (game/name).is_file() or (game/"fonts"/name).is_file():continue
            if (installed/"renpy"/"common"/name).is_file() and not missing_reported:continue
            source=base_common/name
            if not source.is_file():
                if missing_reported:raise AppError("La police "+name+" manque. Importe le ZIP PC original de DDLC dans Paramètres pour la récupérer.")
                continue
            # Ren'Py searches the game directory for font names in all supported versions.
            self.copy_missing_resource(source,game/name)
            copied=True
        if copied:
            license_file=base_common/"DejaVuSans.txt"
            if license_file.is_file():self.copy_missing_resource(license_file,game/"DejaVuSans.txt")
    def panel_state(self,m,rows):
        import doki_panel
        result=dict(game_pid=0,game_root="",game_embed=False,game_return="",game_session="")
        row=next((r for r in rows if r.get("mod_id")==m["id"] and r.get("status")=="running"),None)
        if not row:return result
        pid=row.get("pid")
        if type(pid) is not int or pid<=0:return result
        folder=self.moddir(m["id"]).resolve()
        target=(folder/"payload"/m["relative"] if m["mode"]=="standalone" else folder/"installed").resolve()
        if folder in target.parents and target.is_dir():
            result.update(game_root=str(target),game_pid=pid,game_embed=bool(row.get("game_embed")),game_session=row["id"])
            try:result["game_return"]=doki_panel.signal(self.root/"sessions"/row["id"])
            except OSError:pass
        return result

    def timeline319(self):
        with self.lock:
            keys=("id","mod_id","title","started","seconds","status","ended")
            return {"sessions":[{k:row.get(k) for k in keys} for row in enhanced.session_rows(self.root)]}

    def panel_snapshot(self):
        with self.lock:
            # One writer per profile. Recover surviving workers after a restart,
            # then read only live records, never the whole history on each tick.
            if self.live_sessions is None:self.track()
            rows=[]
            for sid in tuple(self.live_sessions):
                row=enhanced.read_json(self.root/"sessions"/sid/"session.json")
                if not row:
                    continue
                if row.get("status") not in ("starting","running") or time.time()-row.get("heartbeat",0)>enhanced.STALE:
                    self.live_sessions.discard(sid)
                    continue
                row["id"]=sid
                rows.append(row)
            for mid,(proc,folder) in list(self.processes.items()):
                if proc.poll() is not None:
                    self.processes.pop(mid,None)
                    if self.standby:self.standby.warm()
            active=self.active_mods(rows)
            return {m["id"]:self.panel_state(m,rows) for m in self.state["mods"] if m["id"] in active}

    def view(self):
        with self.lock:
            rows = self.track()
            stats, per_mod, achievements, changed = enhanced.statistics(self.state, rows)
            profile,profile_changed=doki_extras.progression(self.state,stats,achievements)
            if changed or profile_changed:self.save()
            active = self.active_mods(rows)
            result=copy.deepcopy(self.state)
            result["profile"]=profile
            result["appearance"]=doki_v22.appearance(self.state.get("appearance"))
            result["enhanced"] = enhanced.settings(self.state)
            result["cleanup"] = copy.deepcopy(self.cleanup_result)
            result["statistics"] = stats
            result["achievements_list"] = achievements
            result["sessions"] = rows[:250]
            latest={}
            for session in rows:
                if session.get("seconds",0)>0 or session.get("status")=="running":
                    latest[session["mod_id"]]=max(latest.get(session["mod_id"],0),session["started"])
            for m in result["mods"]:
                m["last_session319"]=latest.get(m["id"],0)
                m["running"]=m["id"] in active
                m.update(self.panel_state(m,rows))
                m["analysis"]=self.extras.status(m["id"])
                m["community"]=doki_v22.community_for(m,self.state)
                m["quiz"]=self.quizzes.stats(m)
                m["detail_average"]=doki_extras.average(m.get("detail_scores",{}))
                m.pop("route_seen",None)
                m["enhanced_effective"]=enhanced.options(self.state,m)
                base_ready=bool(self.state.get("base")) and (self.root/"base"/"DDLC.exe").is_file()
                if m.get("uninstalled"):m["ready"]=False
                elif m["mode"]=="standalone":
                    missing=self.standalone_requirements(m)
                    m["needs_base"]=bool(missing)
                    m["ready"]=not missing or (base_ready and all((self.root/"base"/name).is_file() for name in missing))
                else: m["ready"]=base_ready
                m["play_seconds"]=m.get("play_seconds",0)+per_mod.get(m["id"],0)
            rows_catalog=discovery.catalog(self.state)
            history=self.state.setdefault("prediction_history",{})
            history_changed=False
            for m in result["mods"]:
                hit=discovery.match_mod(m,rows_catalog)
                if hit:
                    m["linked_id"]=hit["id"]
                    m["catalog_info"]=copy.deepcopy(hit.get("sheet_info",{}))
                    if hit.get("sheet_image"):m["catalog_image"]=hit["sheet_image"]
                m["estimate"]=discovery.estimate(m.get("metadata",{}))
                m["prediction"]=discovery.prediction(m,result["mods"],result["tiers"],history) if m.get("rating") is None and m.get("tier") is None and m["status"]!="Terminé" else None
                if m["prediction"] and m["id"] not in history:
                    p=m["prediction"]
                    history[m["id"]]={"title":m["title"],"predicted":p["score"],"at":time.time(),"samples":p["samples"]}
                    history_changed=True
                if m["id"] in history:m["prediction_record"]=copy.deepcopy(history[m["id"]])
            if history_changed:self.save()
            result["journal3"]=copy.deepcopy(journal.observe(self,rows_catalog))
            # Keep expensive catalog predictions across clock ticks and session polls.
            signature=hashlib.sha256(json.dumps([
                rows_catalog, result["tiers"], history, self.state.get("community_ratings",{}),
                [[m.get(k) for k in ("id","title","source","rating","tier","metadata","uninstalled")] for m in result["mods"]]
            ],ensure_ascii=False).encode()).digest()
            if signature!=getattr(self,"_catalog_key",None):
                cards=[]
                installed=set()
                linked=set()
                for mod in result["mods"]:
                    if mod.get("uninstalled"):continue
                    installed.update(discovery.title_variants(mod.get("title","")))
                    installed.update(discovery.title_variants(mod.get("source","")))
                    linked.add(mod.get("metadata",{}).get("catalog_id"))
                for row in rows_catalog:
                    entry=dict(row)
                    entry["installed"]=row["id"] in linked or any(installed & discovery.title_variants(n) for n in (row["title"],row["id"],*row.get("aliases",[])))
                    entry["estimate"]=discovery.estimate(row)
                    entry["community"]=doki_v22.community_for(row,self.state)
                    entry["prediction"]=discovery.prediction(row,result["mods"],result["tiers"],history)
                    cards.append(entry)
                self._catalog_cards=cards
                self._catalog_key=signature
            result["catalog"]=self._catalog_cards
            result["catalog_rev"]=self._catalog_key.hex()
            result["insights"]=discovery.analytics(result["mods"],result["tiers"],rows)
            result["tastes"]=discovery.taste_analysis(result["mods"],result["tiers"],history)
            doki_v26.details(self,result,rows,rows_catalog)
            result["removals"]=[dict(j) for j in getattr(self,"removal_rows",{}).values()]
            result["downloads"]=self.downloads.list()
            result["version"]=updater.VERSION
            result["update_result"]=self.updater.status()
            result["release_channel"]=updater.channel_ready()
            result["data_path"]=str(self.root)
            result["vault_profile"]=self.vault.profile()
            result["base_ready"]=bool(self.state.get("base")) and (self.root/"base").exists()
            return result
    def import_mod(self, zip_path, filename,catalog_id="",reinstall_id=""):
        with self.lock:
            id=uuid.uuid4().hex; folder=self.moddir(id); payload=folder/"payload"; payload.mkdir(parents=True)
            try:
                archive_root=safe_extract(zip_path,payload)
                mode,relative,exes=choose_layout(payload)
                title=pretty_title(filename)
                logo=find_cover(payload/relative,title,self.logo_base_hashes())
                ext=None
                if logo:
                    ext=image_type(logo); (folder/("cover."+ext)).write_bytes(logo)
                record={"id":id,"title":title,"source":filename,"status":"À faire","tier":None,"notes":"","rating":None,
                    "mode":mode,"relative":relative,"archive_root":archive_root,"exes":exes,"exe":exes[0] if exes else None,"cover":ext,
                    "play_seconds":0,"added":time.time(),"cover_manual":False,"cover_auto_version":LOGO_VERSION}
                if catalog_id:
                    hit=next((r for r in discovery.catalog(self.state) if r["id"]==catalog_id),None)
                    if hit:
                        record["metadata"]=discovery.catalog_metadata(hit)
                        record["title"]=hit["title"]
                discovery.enrich(record,discovery.catalog(self.state),payload/relative)
                candidates=[m for m in self.state["mods"] if catalog_id and m.get("uninstalled") and m.get("reinstall_id")==catalog_id]
                if reinstall_id or len(candidates)==1:
                    import doki_storage44
                    old=self.record(reinstall_id) if reinstall_id else candidates[0]
                    return doki_storage44.reinstall(self,old,record)
                import doki_care
                doki_care.before_import(self,record)
                self.state["mods"].append(record)
                self.save()
                if self.extras.enabled:self.extras.queue_scan([id])
                return record
            except Exception:
                shutil.rmtree(folder,ignore_errors=True)
                self.state["mods"]=[m for m in self.state["mods"] if m["id"]!=id]
                raise
    def install_base(self, source, is_zip):
        with self.lock:
            temp=Path(tempfile.mkdtemp(prefix="base-",dir=self.root))
            try:
                if is_zip:
                    safe_extract(source,temp)
                    mode,relative,exes=choose_layout(temp)
                    if mode!="standalone": raise AppError("Ce ZIP n'est pas une copie Windows complète de DDLC.")
                    src=temp/relative
                else:
                    src=Path(source).expanduser().resolve()
                    if not src.is_dir(): raise AppError("Le dossier DDLC n'existe pas.")
                    mode,relative,exes=choose_layout(src)
                    if mode!="standalone": raise AppError("Choisis un dossier DDLC Windows complet et non moddé.")
                    src=src/relative
                if not (src/"DDLC.exe").exists(): raise AppError("DDLC.exe est introuvable. Utilise le jeu original Windows.")
                staged=self.root/("base-new-"+uuid.uuid4().hex)
                shutil.copytree(src,staged,ignore=shutil.ignore_patterns("saves","cache","*.log","traceback.txt","errors.txt","firstrun"),symlinks=False)
                base=self.root/"base"; previous=self.root/("base-old-"+uuid.uuid4().hex)
                if base.exists(): os.replace(base,previous)
                try: os.replace(staged,base)
                except Exception:
                    if previous.exists(): os.replace(previous,base)
                    raise
                shutil.rmtree(previous,ignore_errors=True)
                self.state["base"]={"name":"DDLC Windows","installed":time.time()}
                self.save()
            finally: shutil.rmtree(temp,ignore_errors=True)
    def update_mod(self,id,fields):
        with self.lock:
            m=self.record(id)
            old_status=m["status"]
            prior={k:m.get(k) for k in ("tier","rating")}
            detailed=doki_extras.validate_scores(fields["detail_scores"]) if "detail_scores" in fields else None
            # Validate personal and metadata fields before mutating the record.
            meta=dict(m.get("metadata",{}))
            if "metadata" in fields:meta.update(discovery.validate_metadata(fields["metadata"]))
            personal=dict(m.get("personal",{}))
            if "personal" in fields:personal.update(discovery.validate_personal(fields["personal"],meta.get("endings_total")))
            personal=discovery.validate_personal(personal,meta.get("endings_total"))
            rpc=dict(m.get("rpc",{}))
            if "rpc" in fields:rpc.update(enhanced.validate_mod_rpc(fields["rpc"]))
            if "title" in fields:
                title=str(fields["title"]).strip()[:150]
                if not title: raise AppError("Le nom du mod est vide.")
                m["title"]=title
            if "status" in fields:
                if fields["status"] not in STATUS: raise AppError("Statut inconnu.")
                m["status"]=fields["status"]
            if "notes" in fields: m["notes"]=str(fields["notes"])[:20000]
            if "rating" in fields:
                n=fields["rating"]
                if n is not None and (type(n) not in (int,float) or not 0<=n<=10): raise AppError("La note doit être entre 0 et 10.")
                m["rating"]=n
            if "tier" in fields:
                tier=fields["tier"]
                if tier is not None and tier not in {t["id"] for t in self.state["tiers"]}: raise AppError("Tier inconnu.")
                m["tier"]=tier
            if "exe" in fields and m["mode"]=="standalone":
                if fields["exe"] not in m["exes"]: raise AppError("Exécutable inconnu.")
                m["exe"]=fields["exe"]
            if "enhanced" in fields:
                values=fields["enhanced"]
                if not isinstance(values,dict):raise AppError("Réglages invalides.")
                m["enhanced"]={k:v for k,v in values.items() if k in enhanced.FEATURES and type(v) is bool}
            if "rpc" in fields:m["rpc"]=rpc
            if detailed is not None:m["detail_scores"]=detailed
            if "rating" in fields:
                record=self.state.get("prediction_history",{}).get(id)
                if record is not None:
                    if m["rating"] is None:record.pop("actual",None);record.pop("actual_at",None)
                    elif record.get("actual")!=m["rating"]:
                        record.update(actual=m["rating"],actual_at=time.time())
            if "metadata" in fields:m["metadata"]=meta
            if "personal" in fields or "metadata" in fields or (old_status!="Terminé" and m["status"]=="Terminé"):
                if old_status!="Terminé" and m["status"]=="Terminé" and not personal.get("completed_date"):
                    personal["completed_date"]=discovery.dt.date.today().isoformat()
                m["personal"]=personal
            if m["status"]=="Terminé":
                finished=set(self.state.get("finished_mods",[]));finished.add(id)
                self.state["finished_mods"]=sorted(finished)
            doki_v26.record_change(self,m,prior)
            self.save()
    def move(self,id,tier,before=None):
        with self.lock:
            m=self.record(id)
            if tier is not None and tier not in {t["id"] for t in self.state["tiers"]}: raise AppError("Tier inconnu.")
            prior={k:m.get(k) for k in ("tier","rating")}
            m["tier"]=tier
            doki_v26.record_change(self,m,prior)
            # Reorder the actual array, so ordering survives a reload.
            mods=self.state["mods"]; mods.remove(m)
            index=next((i for i,n in enumerate(mods) if n["id"]==before and n["tier"]==tier),len(mods))
            mods.insert(index,m); self.save()
    def rank_board(self, previous, target):
        """Commit a complete ranking as a single edit, including within-tier order."""
        with self.lock:
            mods=self.state["mods"]
            if previous!=[[m["id"],m.get("tier")] for m in mods]:
                raise AppError("Classement modifié, réessaie. / Rankings changed, try again.")
            if not isinstance(target,list) or len(target)!=len(mods):
                raise AppError("Classement incomplet. / Incomplete rankings.")
            pool={m["id"]:m for m in mods}
            tiers=[None]+[t["id"] for t in self.state["tiers"]]
            ordered=[]
            for item in target:
                if (not isinstance(item,list) or len(item)!=2 or not isinstance(item[0],str)
                        or item[0] not in pool or item[1] not in tiers):
                    raise AppError("Classement invalide. / Invalid rankings.")
                ordered.append(pool.pop(item[0]))
            old_studio=copy.deepcopy(self.state.get("studio"))
            try:
                for m,(_,tier) in zip(ordered,target):
                    if tier!=m.get("tier"):
                        prior={k:m.get(k) for k in ("tier","rating")}
                        m["tier"]=tier
                        doki_v26.record_change(self,m,prior)
                self.state["mods"]=ordered
                self.save()
            except Exception:
                self.state["mods"]=mods
                for m,(_,tier) in zip(mods,previous):m["tier"]=tier
                if old_studio is None:self.state.pop("studio",None)
                else:self.state["studio"]=old_studio
                raise

    def update_tiers(self, tiers):
        if not isinstance(tiers,list) or not 1<=len(tiers)<=15: raise AppError("Garde entre 1 et 15 tiers.")
        result=[]; ids=set()
        for tier in tiers:
            id=str(tier.get("id","")); name=str(tier.get("name","")).strip()[:18]; color=str(tier.get("color",""))
            if not re.fullmatch(r"[a-zA-Z0-9_-]{1,60}",id) or id in ids or not name or not re.fullmatch(r"#[0-9a-fA-F]{6}",color): raise AppError("Tier non valide.")
            ids.add(id); result.append({"id":id,"name":name,"color":color})
        with self.lock:
            self.state["tiers"]=result
            for m in self.state["mods"]:
                if m["tier"] not in ids: m["tier"]=None
            self.save()
    def logo_base_hashes(self):
        base=self.root/"base"
        key=(self.state.get("base") or {}).get("installed")
        if key!=self._logo_base_key:
            self._logo_base_hashes=base_logo_hashes(base)
            self._logo_base_key=key
        return self._logo_base_hashes
    def manual_logo(self,m):
        # Before v1.5 only manual uploads set cover_rev.
        return bool(m.get("cover_manual",bool(m.get("cover_rev") and not m.get("cover_auto_version"))))
    def write_cover(self,m,data,manual):
        ext=image_type(data)
        if not ext: raise AppError("Image non valide. Formats pris en charge : PNG, JPG, WEBP.")
        p=self.moddir(m["id"])
        target=p/("cover."+ext)
        fd,tmp=tempfile.mkstemp(prefix=".cover-",dir=p)
        try:
            with os.fdopen(fd,"wb") as f:f.write(data)
            os.replace(tmp,target)
        finally: Path(tmp).unlink(missing_ok=True)
        for f in p.glob("cover.*"):
            if f!=target:f.unlink()
        m["cover"]=ext; m["cover_rev"]=time.time(); m["cover_manual"]=manual
        if not manual:m["cover_auto_version"]=LOGO_VERSION
        self.save()
    def set_cover(self,id,data):
        with self.lock:
            self.write_cover(self.record(id),data,True)
    def mod_logo_candidates(self,m,limit=4):
        source=self.moddir(m["id"])/"payload"/m["relative"]
        if not source.is_dir():raise AppError("Le dossier importé est introuvable.")
        return ranked_covers(source,m["title"],self.logo_base_hashes(),limit)
    def rescan_cover(self,id):
        with self.lock:
            m=self.record(id)
            if self.manual_logo(m):return "manual"
            if (self.moddir(id)/doki_v26.COLD).is_file():return "same"
            candidates=self.mod_logo_candidates(m,1)
            old=None
            if m.get("cover") in ("png","jpg","webp"):
                p=self.moddir(id)/("cover."+m["cover"])
                if p.is_file():old=p.read_bytes()
            if candidates:
                data=candidates[0]["data"]
                if old==data:
                    m["cover_manual"]=False;m["cover_auto_version"]=LOGO_VERSION;self.save()
                    return "same"
                self.write_cover(m,data,False);return "updated"
            if old and (visual_penalty(old)<=-250 or hashlib.sha256(old).digest() in self.logo_base_hashes()):
                for p in self.moddir(id).glob("cover.*"):p.unlink()
                m["cover"]=None;m["cover_rev"]=time.time();m["cover_manual"]=False;m["cover_auto_version"]=LOGO_VERSION;self.save()
                return "fallback"
            return "not_found"
    def prepare_logo_choices(self,id):
        with self.lock:
            m=self.record(id);results=self.mod_logo_candidates(m,6)
            # Keep only the most recent gallery in memory, never extract or run code.
            self.logo_choices={}
            public=[]
            for item in results:
                token=secrets.token_hex(12)
                self.logo_choices[token]=(id,item["data"])
                public.append({"key":token,"name":item["name"]})
            return public
    def logo_choice(self,id,key):
        match=self.logo_choices.get(key)
        if not match or match[0]!=id:raise AppError("Cette proposition n'est plus disponible. Relance la recherche.")
        return match[1]
    def choose_logo(self,id,key):
        with self.lock:
            self.write_cover(self.record(id),self.logo_choice(id,key),True)
            self.logo_choices={}
    def remove(self,id):
        import doki_care
        with self.lock:
            doki_care.trash(self,id)
    def prepare(self,m,*,staged=None):
        doki_v26.restore(self,m)
        folder=self.moddir(m["id"]); payload=folder/"payload"/m["relative"]
        if m["mode"]=="standalone":
            exe=payload/m["exe"]
            if not exe.is_file(): raise AppError("L'exécutable est introuvable. Réimporte le ZIP.")
            self.complete_standalone(m,payload)
            self.complete_legacy_fonts(payload)
            return exe
        base=self.root/"base"; installed=staged if staged is not None else folder/"installed"
        if not (base/"DDLC.exe").exists(): raise AppError("Importe d'abord une copie propre de DDLC dans Paramètres.")
        if not (installed/"DDLC.exe").exists():
            stage=folder/("install-"+uuid.uuid4().hex)
            try:
                shutil.copytree(base,stage)
                # Full package overlays go into the root; raw .rpa/.rpyc go in game/.
                if m["mode"]=="gamefiles":
                    shutil.copytree(payload,stage/"game",dirs_exist_ok=True)
                else:
                    shutil.copytree(payload,stage,dirs_exist_ok=True)
                if not (stage/"DDLC.exe").exists(): raise AppError("Impossible de préparer le jeu.")
                # Eliminate generated bytecode cache of the clean game, not saves.
                shutil.rmtree(stage/"game"/"cache",ignore_errors=True)
                previous=folder/("prior-install-"+uuid.uuid4().hex)
                if installed.exists():
                    import doki_vault
                    # Keep any damaged installation intact, including save data.
                    doki_vault.regular(installed)
                    if (installed/"game"/"saves").exists():
                        raise AppError("Sauvegardes détectées dans une installation incomplète. Répare le mod dans Entretien. / Saves found in an incomplete installation. Use Maintenance.")
                    installed.rename(previous)
                try:os.replace(stage,installed)
                except OSError:
                    if previous.exists():previous.rename(installed)
                    raise
            finally: shutil.rmtree(stage,ignore_errors=True)
        self.complete_legacy_fonts(installed)
        return installed/"DDLC.exe"
    def game42(self,form):
        import doki_panel, doki_runtime42, doki_vault
        action=form.get("action")
        with self.lock:
            m=self.record(form.get("id"))
            if action=="runtime":
                return doki_runtime42.inspect(self,m)
            if action not in ("status","pause","resume","save","load","quick","quit","history","night","day","french","original"):
                raise AppError("Commande inconnue / Unknown command")
            sid=form.get("session")
            live=self.panel_snapshot().get(m["id"],{})
            if (not isinstance(sid,str) or not re.fullmatch("[a-f0-9]{32}",sid)
                or sid!=live.get("game_session") or not live.get("game_embed")
                or type(form.get("pid")) is not int or form["pid"]!=live.get("game_pid")):
                raise AppError("Partie terminée / Session ended")
            folder=doki_vault.regular(doki_vault.regular(self.root/"sessions")/sid)
            if action=="status":return doki_panel.status(folder)
            return doki_panel.command(folder,action)

    def launch(self,id,embed=False,last=False):
        if self.updater.pending:raise AppError("Mise à jour en cours.")
        if os.name!="nt": raise AppError("Le lancement des jeux est disponible sur Windows.")
        with self.lock:
            if id in getattr(self,"removing",{}):raise AppError("Désinstallation en cours / Uninstall in progress")
            if id in self.panel_snapshot(): raise AppError("Ce mod est déjà lancé.")
            import doki_care
            m=self.record(id)
            if m.get("uninstalled"):raise AppError("Réinstalle ce mod / Reinstall this mod")
            import doki_runtime42
            fresh=embed and m["mode"]!="standalone" and not (self.moddir(id)/"installed").exists()
            if fresh and doki_runtime42.inspect(self,m)["reason"]=="ready":
                exe=doki_runtime42.prepare(self,m)
            else:
                exe=self.prepare(m)
            doki_care.autosave(self,id)
            config=enhanced.options(self.state,m)
            config["capture"]=bool(m.get("capture"))
            if enhanced.private_session(self.state):config["discord"]=False
            if config.get("discord"):
                rows=self.track()
                _,per_mod,_,_=enhanced.statistics(self.state,rows)
                config["lang"]=self.state.get("journal3",{}).get("lang","en")
                config["presence"]=enhanced.presence_config(config,m,m.get("play_seconds",0)+per_mod.get(id,0))
            # Retry retirement before starting the game in case it was open
            # during the update. The new menu is scoped to native sessions.
            game=exe.parent/"game"
            report=enhanced.cleanup_game(game)
            if any(w.startswith("Retrait impossible") for w in report["warnings"]):
                raise AppError("Impossible de retirer l'ancien ajout DokiShelf. Ferme le mod puis réessaie.")
            hook_status="Sans ajout en jeu" if not report["warnings"] else "Fichier non identifié conservé"
            import doki_panel
            if self.moddir(id).resolve() not in game.resolve().parents:
                raise AppError("Dossier de jeu hors du profil.")
            config["game_embed"]=embed
            config["resume40"]=bool(embed and last)
            config["panel_lang"]="en" if self.state.get("journal3",{}).get("lang","en")=="en" else "fr"
            doki_panel.prepare(game,embed)
            try:
                proc,folder=enhanced.create_session(self.root,m,exe,config,"Menu DokiShelf" if embed else hook_status,self.standby)
            except Exception:
                if embed:doki_panel.clean(game)
                raise
            self.processes[id]=(proc,folder)
            self.live_sessions.add(folder.name)
            if m["status"]=="À faire": m["status"]="En cours"
            self.save()

class LocalServer(http.server.ThreadingHTTPServer):
    request_queue_size=64
    daemon_threads=True
    allow_reuse_address=True

class StaleSession(PermissionError):
    """Rejected during authorization, before any operation was dispatched."""

class Handler(http.server.BaseHTTPRequestHandler):
    server_version="DokiShelf/"+updater.VERSION
    def log_message(self,*a): pass
    @property
    def shelf(self): return self.server.shelf
    def send(self,status,data,mime="application/json; charset=utf-8"):
        if isinstance(data,(dict,list)): data=json.dumps(data,ensure_ascii=False).encode("utf-8")
        if isinstance(data,str): data=data.encode("utf-8")
        self.send_response(status); self.send_header("Content-Type",mime);self.send_header("Content-Length",str(len(data)))
        self.send_header("Cache-Control","no-store"); self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Referrer-Policy","no-referrer")
        self.send_header("Content-Security-Policy","default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'")
        try:
            self.end_headers(); self.wfile.write(data)
        except (ConnectionAbortedError,ConnectionResetError,BrokenPipeError):
            # A closed WebView cannot receive a second error response.
            self.close_connection=True
    def host_ok(self):
        return self.headers.get("Host","") in ("127.0.0.1:"+str(self.server.server_address[1]),"localhost:"+str(self.server.server_address[1]))
    def authorize(self):
        if not self.host_ok():
            raise PermissionError("Accès refusé.")
        origin=self.headers.get("Origin")
        if origin and origin not in ("http://127.0.0.1:"+str(self.server.server_address[1]),"http://localhost:"+str(self.server.server_address[1])):
            raise PermissionError("Origine refusée.")
        token=self.headers.get("X-Doki-Token","")
        if token!=self.server.token:
            if re.fullmatch(r"[a-f0-9]{64}",token):
                raise StaleSession("Session expirée.")
            raise PermissionError("Accès refusé.")
        self.shelf.last_seen=time.monotonic()
    def read_body(self,limit):
        try: count=int(self.headers.get("Content-Length","0"))
        except ValueError: raise AppError("Taille de requête invalide.")
        if count<0 or count>limit: raise AppError("Fichier trop volumineux.")
        data=self.rfile.read(count)
        if len(data)!=count: raise AppError("Transfert interrompu.")
        return data
    def read_json(self):
        try:
            value=json.loads(self.read_body(1024*1024))
            if not isinstance(value,dict): raise ValueError()
            return value
        except (ValueError,UnicodeDecodeError) as e: raise AppError("Requête non valide.") from e
    def read_zip(self):
        try: size=int(self.headers.get("Content-Length","0"))
        except ValueError: raise AppError("Taille non valide.")
        if not 0<size<=LIMIT_ZIP: raise AppError("Archive vide ou trop volumineuse (limite 12 Go).")
        if shutil.disk_usage(self.shelf.root).free < size+32*1024**2: raise AppError("Pas assez de place sur le disque.")
        fd,name=tempfile.mkstemp(suffix=".archive",dir=self.shelf.root)
        try:
            with os.fdopen(fd,"wb") as out:
                remaining=size
                while remaining:
                    buf=self.rfile.read(min(remaining,1024*1024))
                    if not buf: raise AppError("Transfert interrompu.")
                    out.write(buf);remaining-=len(buf)
            return Path(name)
        except Exception:
            Path(name).unlink(missing_ok=True);raise
    def send_media(self,id,key):
        q=urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        if q.get("token",[""])[0]!=self.server.token:raise PermissionError("Accès refusé.")
        path,parts,size,mime=self.shelf.extras.media_entry(id,key)
        try:start,end,status=doki_extras.range_bounds(self.headers.get("Range"),size)
        except ValueError:
            self.send_response(416);self.send_header("Content-Range",f"bytes */{size}");self.send_header("Content-Length","0");self.end_headers();return
        self.send_response(status);self.send_header("Content-Type",mime);self.send_header("Content-Length",str(end-start+1))
        self.send_header("Accept-Ranges","bytes")
        if status==206:self.send_header("Content-Range",f"bytes {start}-{end}/{size}")
        self.send_header("Cache-Control","private, no-store");self.send_header("X-Content-Type-Options","nosniff")
        self.send_header("Cross-Origin-Resource-Policy","same-origin");self.send_header("Referrer-Policy","no-referrer")
        self.end_headers()
        if self.command=="HEAD":return
        try:
            for chunk in doki_extras.media_chunks(path,parts,start,end):self.wfile.write(chunk)
        except (BrokenPipeError,ConnectionResetError,OSError):pass
    def do_HEAD(self):
        try:
            if not self.host_ok():raise PermissionError("Accès refusé.")
            match=re.fullmatch(r"/media/([a-f0-9]{32})/([a-f0-9]{24})",urllib.parse.urlparse(self.path).path)
            if not match:self.send_error(404);return
            self.send_media(match[1],match[2])
        except PermissionError:self.send_error(403)
        except (AppError,OSError,ValueError,TypeError,KeyError):self.send_error(404)
    def do_GET(self):
        try:
            if not self.host_ok(): raise PermissionError("Accès refusé.")
            path=urllib.parse.urlparse(self.path).path
            if path=="/":
                self.send(200,(HERE/"web"/"index.html").read_bytes(),"text/html; charset=utf-8");return
            if path=="/app.js":
                src=(HERE/"web"/"app.js").read_text(encoding="utf-8").replace("__DOKI_SESSION_TOKEN__",self.server.token)
                self.send(200,src,"application/javascript; charset=utf-8");return
            static={**{'/rank463.js':'application/javascript','/rank463.css':'text/css','/auto452.js':'application/javascript','/auto452.css':'text/css','/photos452.js':'application/javascript','/photos452.css':'text/css','/library45.js':'application/javascript','/library45.css':'text/css','/detail45.js':'application/javascript','/detail45.css':'text/css','/design45.js':'application/javascript','/design45.css':'text/css','/desk44.js':'application/javascript','/desk44.css':'text/css','/reading43.js':'application/javascript','/reading43.css':'text/css','/stage42.js':'application/javascript','/stage42.css':'text/css','/folio41.js': 'application/javascript', '/folio41.css': 'text/css', '/match41.js': 'application/javascript', '/match41.css': 'text/css'},**{'/shelves40.js': 'application/javascript', '/safety40.js': 'application/javascript', '/play40.js': 'application/javascript', '/shelves40.css': 'text/css', '/play40.css': 'text/css'},'/desktop36.js':'application/javascript','/collections319.js':'application/javascript','/collections319.css':'text/css','/timeline319.js':'application/javascript','/timeline319.css':'text/css','/quick319.js':'application/javascript','/queue35.css':'text/css','/queue35.js':'application/javascript','/reading34.css':'text/css','/quick319.css':'text/css','/agenda318.js':'application/javascript','/agenda318.css':'text/css','/compare318.js':'application/javascript','/compare318.css':'text/css','/inbox318.js':'application/javascript','/inbox318.css':'text/css',**{'/atlas.js': 'application/javascript', '/atlas.css': 'text/css', '/look.js': 'application/javascript', '/look.css': 'text/css', '/memories.js': 'application/javascript', '/memories.css': 'text/css', '/care.js': 'application/javascript', '/care.css': 'text/css', '/circle.js': 'application/javascript', '/circle.css': 'text/css'},"/club.png":"image/png","/logo.svg":"image/svg+xml","/vault.js":"application/javascript","/edition.js":"application/javascript","/en.js":"application/javascript","/edition.css":"text/css"}
            if path in static:
                self.send(200,(HERE/"web"/path[1:]).read_bytes(),static[path]);return
            if path=="/style.css":
                self.send(200,(HERE/"web"/"style.css").read_bytes(),"text/css; charset=utf-8");return
            if path=="/api/version":
                self.send(200,{"version":updater.VERSION,"update":self.shelf.updater.status()});return
            if path=="/api/timeline":
                self.authorize(); self.send(200,self.shelf.timeline319());return
            if path=="/api/game-panel":
                self.authorize(); self.send(200,self.shelf.panel_snapshot());return
            if path=="/api/state":
                self.authorize()
                snapshot=self.shelf.view()
                if self.headers.get("X-Doki-Catalog")==snapshot.get("catalog_rev",""):
                    snapshot.pop("catalog",None)
                self.send(200,snapshot);return
            if path=="/api/downloads":
                self.authorize(); self.send(200,{"downloads":self.shelf.downloads.list(),"limit":self.shelf.state.get("care",{}).get("limit",0),"free":shutil.disk_usage(self.shelf.root).free});return
            banner=re.fullmatch(r"/banner/([a-f0-9]{32})",path)
            shot=re.fullmatch(r"/shot/([a-f0-9]{32})/([a-f0-9]{32}\.png)",path)
            if banner or shot:
                with self.shelf.lock:
                    mid=(banner or shot)[1];m=self.shelf.record(mid);folder=self.shelf.moddir(mid)
                    if shot:
                        q=urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
                        if q.get("token",[""])[0]!=self.server.token:raise PermissionError("Accès refusé.")
                        file=folder/"screenshots"/shot[2];ext="png"
                    else:
                        ext=m.get("banner")
                        if ext not in ("png","jpg","webp"):raise AppError("Bannière absente.")
                        file=folder/("banner."+ext)
                    self.send(200,file.read_bytes(),"image/"+("jpeg" if ext=="jpg" else ext));return
            artwork=re.fullmatch(r"/catalog-art/([a-f0-9]{32})",path)
            if artwork:
                data=discovery.sheet_art_bytes(artwork[1])
                self.send(200,data,"image/webp");return
            media=re.fullmatch(r"/media/([a-f0-9]{32})/([a-f0-9]{24})",path)
            if media:self.send_media(media[1],media[2]);return
            option=re.fullmatch(r"/logo-option/([a-f0-9]{32})/([a-f0-9]{24})",path)
            if option:
                with self.shelf.lock:
                    data=self.shelf.logo_choice(option[1],option[2]); ext=image_type(data)
                    self.send(200,data,"image/"+("jpeg" if ext=="jpg" else ext));return
            m=re.fullmatch(r"/cover/([a-f0-9]{32})",path)
            if m:
                with self.shelf.lock:
                    rec=self.shelf.record(m[1]); ext=rec["cover"]
                    if ext not in ("png","jpg","webp"): raise AppError("Image absente.")
                    file=self.shelf.moddir(m[1])/("cover."+ext)
                    self.send(200,file.read_bytes(),"image/"+("jpeg" if ext=="jpg" else ext));return
            self.send(404,{"error":"Introuvable."})
        except StaleSession as e:self.send(403,{"error":str(e),"code":"session_changed"})
        except PermissionError as e:self.send(403,{"error":str(e)})
        except (AppError,OSError,ValueError,TypeError,KeyError) as e:self.send(404,{"error":str(e)})
    def do_POST(self):
        path=urllib.parse.urlparse(self.path).path
        query=urllib.parse.parse_qs(urllib.parse.urlparse(self.path).query)
        try:
            self.authorize()
            if self.shelf.updater.pending:raise AppError("Mise à jour en cours.")
            if self.shelf.state.get("journal3",{}).get("offline") and path in {"/api/sync-sheet","/api/catalog-add","/api/catalog-search-online","/api/community-fetch","/api/download","/api/download-links","/api/download-confirm","/api/drive-browse","/api/link-check","/api/mod-version-check","/api/update-check","/api/update-fetch"}:
                raise AppError("Mode hors ligne / Offline")
            if path in ("/api/site-add","/api/site-next"):
                data=self.read_json()
                with self.shelf.lock:
                    pending=self.server.site_requests
                    if path=="/api/site-add":
                        item=web_mod(data.get("uri"))
                        site_request(self.server,item)
                        result="received"
                    else:
                        item=next(iter(pending),"")
                        result,owner=pending.pop(item,("",self.shelf.root))
                        if owner!=self.shelf.root:item=result=""
                self.send(200,{"id":item,"result":result});return
            if path=="/api/safety":
                import doki_safety40
                self.send(200,doki_safety40.action(self.shelf,self.read_json()));return
            if path=="/api/desktop40":
                import doki_desktop40
                form=self.read_json()
                if form.get("action")=="trash-image":
                    self.send(200,doki_desktop40.photo_action(self.shelf,form),"image/png");return
                if form.get("action")=="image":
                    self.send(200,doki_desktop40.shot(form.get("name")),"image/png");return
                self.send(200,doki_desktop40.action(self.shelf,form));return
            if path=="/api/reading43":
                import doki_reading43 as reading
                form=self.read_json()
                action=form.get("action")
                if action not in ("warm","scenes"):raise AppError("Action invalide / Invalid action")
                self.send(200,(reading.warm if action=="warm" else reading.scenes)(self.shelf,form["id"]));return
            if path=="/api/storage44":
                import doki_storage44
                self.send(200,doki_storage44.action(self.shelf,self.read_json()));return
            if path=="/api/health43":
                import doki_health43
                self.send(200,doki_health43.action(self.shelf,self.read_json()));return
            if path=="/api/game42":
                self.send(200,self.shelf.game42(self.read_json()));return
            if path=="/api/last-save":
                form=self.read_json()
                with self.shelf.lock:
                    self.send(200,workspace.latest_game_save(self.shelf,form["id"]))
                return
            if path=="/api/workspace":
                form=self.read_json()
                with self.shelf.lock:
                    self.send(200,workspace.put(self.shelf,form))
                return
            if path=="/api/journal":
                form=self.read_json()
                with self.shelf.lock:
                    key=form.get("key")
                    mid=form.get("id")
                    aliases=workspace.journal_aliases(self.shelf,discovery.catalog,discovery.match_mod) if mid and key in ("fav","wish","compare","tags","content","language","date") else {}
                    before=self.shelf.state.get("journal3",{})
                    try:
                        result=workspace.linked_patch(self.shelf,form,journal.patch,AppError,aliases)
                    except Exception:
                        self.shelf.state["journal3"]=before
                        raise
                    if form.get("compact") is True and key in ("fav","wish","compare","tags","content","language","date","check"):
                        marks=result["marks"]
                        old=before.get("marks",{})
                        result={"changed":{k:v for k,v in marks.items() if old.get(k)!=v}}
                    if form.get("key")=="offline" and form.get("value") is True:
                        self.shelf.downloads.control("pause_all")
                    self.send(200,result)
                return
            if path in ("/api/import","/api/base-zip"):
                self.shelf.busy=True
                temp=None
                try:
                    temp=self.read_zip()
                    if path=="/api/import":
                        rawname=query.get("name",["mod.zip"])[0]
                        filename=rawname.replace("\\","/").split("/")[-1][:190]
                        if not filename.lower().endswith((".zip",".rar")):raise AppError("Choisis un fichier ZIP ou RAR.")
                        mod=self.shelf.import_mod(temp,filename,catalog_id=query.get("catalog_id",[""])[0],reinstall_id=query.get("reinstall_id",[""])[0])
                        self.send(200,{"ok":True,"mod":mod})
                    else:
                        self.shelf.install_base(temp,True);self.send(200,{"ok":True})
                finally:
                    if temp:temp.unlink(missing_ok=True)
                    self.shelf.busy=False
                return
            if path=="/api/cover":
                id=query.get("id",[""])[0]
                self.shelf.set_cover(id,self.read_body(LIMIT_COVER));self.send(200,{"ok":True});return
            if path=="/api/banner":
                data=self.read_body(LIMIT_COVER);ext=image_type(data)
                if not ext:raise AppError("Choisis une image PNG, JPG ou WEBP.")
                with self.shelf.lock:
                    m=self.shelf.record(query.get("id",[""])[0]);folder=self.shelf.moddir(m["id"])
                    target=folder/("banner."+ext);temp=folder/(".banner-"+uuid.uuid4().hex)
                    try:temp.write_bytes(data);os.replace(temp,target)
                    finally:temp.unlink(missing_ok=True)
                    for other in ("png","jpg","webp"):
                        if other!=ext:(folder/("banner."+other)).unlink(missing_ok=True)
                    m.update(banner=ext,banner_rev=time.time());self.shelf.save()
                self.send(200,{"ok":True});return
            if path=="/api/care":
                import doki_care
                form=self.read_json()
                with self.shelf.lock:
                    result=doki_care.action(self.shelf,form)
                self.send(200,result);return
            if path=="/api/vault":
                form=self.read_json()
                with self.shelf.lock:
                    result=self.shelf.vault.action(self.shelf,form)
                self.send(200,result);return
            d=self.read_json()
            if path=="/api/sync-sheet":
                self.send(200,sheet_sync.sync(self.shelf));return
            if path=="/api/link-check":
                with self.shelf.lock:
                    row=next((r for r in discovery.catalog(self.shelf.state) if r["id"]==d.get("id")),None)
                if not row:raise AppError("Mod inconnu.")
                self.send(200,discovery.check_link(row));return
            if path=="/api/update-auto":
                self.send(200,updater.prepare_automatic(self.shelf));return
            if path=="/api/update-check":
                self.send(200,updater.check_release());return
            if path=="/api/update-fetch":
                self.send(200,self.shelf.updater.stage(updater.fetch_release(d.get("sha256"))));return
            if path=="/api/mod-version-check":
                with self.shelf.lock:
                    m=copy.deepcopy(self.shelf.record(d.get("id")))
                    row=discovery.match_mod(m,discovery.catalog(self.shelf.state))
                    page="" if (row or {}).get("manual_only") else (row or {}).get("page") or m.get("metadata",{}).get("page")
                if not page:raise AppError("Aucune page de catalogue associée.")
                updated=discovery.lookup_page(page)
                if not discovery.title_variants(updated["title"]) & discovery.title_variants(m["title"]) and not row:raise AppError("Le titre de la page ne correspond pas au mod.")
                self.shelf.store_catalog(updated)
                self.send(200,doki_v26.update_info(m,updated));return
            if path=="/api/studio" and d.get("action")=="cache-clear":
                import doki_safety40
                self.send(200,doki_safety40.action(self.shelf,{"action":"clean"}));return
            if path=="/api/studio":
                if not isinstance(d.get("action"),str):raise AppError("Action invalide.")
                with self.shelf.lock:
                    quick=d["action"].startswith(("collection-","queue-")) or d["action"] in ("character-tier","tournament")
                    if quick:previous=copy.deepcopy(self.shelf.state.get("studio",{}))
                    try:result=doki_v26.apply(self.shelf,d)
                    except Exception:
                        if quick:self.shelf.state["studio"]=previous
                        raise
                    if quick:
                        studio=doki_v26.studio(self.shelf)
                        known={m["id"] for m in self.shelf.state["mods"]}
                        result={"studioPatch":{
                            "collections":[dict(c,mods=[i for i in c["mods"] if i in known]) for c in studio["collections"]],
                            "queue":[i for i in studio["queue"] if i in known],
                            "character_tiers":studio["character_tiers"],"tournament":studio["tournament"]}}
                self.send(200,result);return
            if path=="/api/appearance":
                with self.shelf.lock:
                    self.shelf.state["appearance"]=doki_v22.appearance_update(self.shelf.state.get("appearance"),d)
                    self.shelf.save()
                    appearance=self.shelf.state["appearance"]
                self.send(200,{"appearance":appearance});return
            if path=="/api/community-fetch":
                with self.shelf.lock:
                    mod=copy.deepcopy(self.shelf.record(d.get("id")))
                    current=doki_v22.community_for(mod,self.shelf.state)
                url=d.get("url") or (current or {}).get("url")
                if not url:raise AppError("Indique la fiche Backloggd de ce mod.")
                try:record=doki_v22.fetch_rating(url,mod)
                except OSError as e:raise AppError("Page indisponible. La dernière note connue est conservée.") from e
                with self.shelf.lock:
                    m=self.shelf.record(mod["id"])
                    if m["title"]!=mod["title"]:raise AppError("Le nom du mod a changé. Réessaie.")
                    self.shelf.state.setdefault("community_ratings",{})[m["id"]]=record
                    self.shelf.save()
                self.send(200,{"community":doki_v22.rating_record(record)});return
            if path=="/api/quiz-start":
                self.send(410,{"error":"Les quiz ont été retirés."});return
            if path=="/api/quiz-answer":
                self.send(410,{"error":"Les quiz ont été retirés."});return
            if path=="/api/analyze":
                if d.get("all") is True:
                    with self.shelf.lock:ids=[m["id"] for m in self.shelf.state["mods"] if not (self.shelf.moddir(m["id"])/doki_v26.COLD).is_file()]
                    self.shelf.extras.queue_scan(ids,d.get("force") is True)
                    self.send(200,{"queued":len(ids)});return
                with self.shelf.lock:
                    m=self.shelf.record(d.get("id"));id=m["id"]
                    if (self.shelf.moddir(id)/doki_v26.COLD).is_file():raise AppError("Restaure d’abord le mod archivé.")
                self.shelf.extras.queue_scan([id],d.get("force") is True)
                self.send(200,self.shelf.extras.status(id));return
            if path=="/api/mod-tools":
                kind=d.get("kind","summary")
                if kind not in ("summary","routes","gallery","audio"):raise AppError("Onglet inconnu.")
                with self.shelf.lock:
                    m=self.shelf.record(d.get("id"))
                    status=self.shelf.extras.status(m["id"])
                    if (self.shelf.moddir(m["id"])/doki_v26.COLD).is_file():raise AppError("Restaure le mod depuis Mon espace avant de consulter ses fichiers.")
                    if status["status"]=="new":self.shelf.extras.queue_scan([m["id"]])
                    self.send(200,self.shelf.extras.details(m,kind))
                return
            if path=="/api/route-mark":
                self.shelf.extras.mark(d.get("id"),d.get("node"),d.get("seen"))
                self.send(200,{"ok":True});return
            if path=="/api/update-discard":
                self.shelf.updater.discard(d.get("id",""));self.send(200,{"ok":True});return
            if path=="/api/update-apply":
                with self.shelf.lock:
                    if getattr(self.shelf,"removing",{}) or self.shelf.busy or self.shelf.active_mods() or any(r["status"] in ("queued","downloading","importing") for r in self.shelf.downloads.list()):
                        raise AppError("Attends la fin des jeux, transferts et désinstallations / Wait for games, transfers and uninstalls.")
                    workspace.before_update(self.shelf.statefile)
                    result=self.shelf.updater.schedule(d.get("id",""))
                self.send(200,result)
                threading.Thread(target=self.server.shutdown,daemon=True).start();return
            if path=="/api/rescan-cover":
                result=self.shelf.rescan_cover(d.get("id")); self.send(200,{"ok":True,"result":result});return
            if path=="/api/logo-choices":
                choices=self.shelf.prepare_logo_choices(d.get("id"));self.send(200,{"ok":True,"choices":choices});return
            if path=="/api/session-report":
                self.send(200,{"files":self.shelf.session_report(d.get("id"))});return
            if path=="/api/cleanup-ingame":
                self.send(200,{"ok":True,"cleanup":self.shelf.cleanup_ingame()});return
            if path=="/api/enrich":
                self.send(200,{"changed":self.shelf.refresh_metadata()});return
            if path=="/api/catalog-add":
                self.send(200,{"mod":self.shelf.add_catalog(str(d.get("url","")))});return
            if path=="/api/catalog-search-online":
                self.send(200,{"mod":self.shelf.search_catalog_online(d.get("title",""))});return
            if path=="/api/download-links":
                row=next((r for r in discovery.catalog(self.shelf.state) if r["id"]==d.get("id")),None)
                if not row:raise AppError("Fiche introuvable.")
                self.send(200,discovery.catalog_download_options(row));return
            if path=="/api/drive-browse":
                try:listing=discovery.drive_browse(d.get("url",""))
                except (ValueError,OSError) as e:raise AppError(discovery.download_error(e)) from e
                self.send(200,listing);return
            if path=="/api/download":
                self.send(200,{"id":self.shelf.downloads.start(d.get("url",""),d.get("title",""),d.get("catalog_id",""),source_name=d.get("source_name",""))});return
            if path=="/api/download-control":
                op=d.get("action")
                if op=="limit":
                    value=d.get("limit")
                    if type(value)!=int or value not in (0,1,2,5,10,20,50):raise AppError("Limite invalide / Invalid limit")
                    with self.shelf.lock:
                        self.shelf.state.setdefault("care",{})["limit"]=value
                        self.shelf.save()
                    self.send(200,{"ok":True});return
                if op not in ("pause","resume","retry","first","pause_all","resume_all","clear","remove") or not isinstance(d.get("id",""),str):
                    raise AppError("Action invalide / Invalid action")
                if op in ("resume","resume_all","retry") and self.shelf.state.get("journal3",{}).get("offline"):
                    raise AppError("Mode hors ligne / Offline")
                self.send(200,self.shelf.downloads.control(op,d.get("id","")));return
            if path=="/api/download-confirm":
                self.send(200,{"id":self.shelf.downloads.confirm(d.get("id",""))});return
            if path=="/api/download-cancel":self.shelf.downloads.stop(d.get("id",""))
            elif path=="/api/enhanced":
                self.shelf.update_enhanced(d)
                self.send(200,{"ok":True,"enhanced":enhanced.settings(self.shelf.state)});return
            elif path=="/api/choose-logo": self.shelf.choose_logo(d.get("id"),d.get("key"))
            elif path=="/api/catalog-logo":
                with self.shelf.lock:
                    mod=self.shelf.record(d.get("id"))
                    hit=discovery.match_mod(mod,discovery.catalog(self.shelf.state))
                    if not hit or not hit.get("sheet_image"):raise AppError("Aucun logo du catalogue associé à ce mod.")
                    self.shelf.write_cover(mod,discovery.sheet_art_bytes(hit["sheet_image"]),True)
            elif path=="/api/edit":
                with self.shelf.lock:
                    mid=d.get("id")
                    self.shelf.update_mod(mid,d)
                    m=self.shelf.record(mid)
                    edited={k:m[k] for k in ("title","status","notes","rating","tier","exe","metadata","personal","detail_scores","rpc","enhanced") if k in m}
                self.send(200,{"ok":True,"edited":edited});return
            elif path=="/api/rank-board": self.shelf.rank_board(d.get("previous"),d.get("target"))
            elif path=="/api/move": self.shelf.move(d.get("id"),d.get("tier"),d.get("before"))
            elif path=="/api/tiers": self.shelf.update_tiers(d.get("tiers"))
            elif path=="/api/remove": self.shelf.remove(d.get("id"))
            elif path=="/api/launch": self.shelf.launch(d.get("id"),d.get("embed") is True,d.get("last") is True)
            elif path=="/api/base-folder": self.shelf.install_base(d.get("path",""),False)
            elif path=="/api/folder":
                if os.name!="nt":raise AppError("Cette fonction est disponible sur Windows.")
                folder=self.shelf.moddir(d["id"]) if d.get("id") else self.shelf.root
                if not folder.exists():raise AppError("Dossier introuvable.")
                os.startfile(str(folder))
            elif path=="/api/quit":
                if any(r["status"] in ("queued","downloading","importing") for r in self.shelf.downloads.list()):raise AppError("Attends la fin des téléchargements ou annule-les.")
                self.server.normal_exit12=True
                self.send(200,{"ok":True}); threading.Thread(target=self.server.shutdown,daemon=True).start();return
            else:self.send(404,{"error":"Introuvable."});return
            self.send(200,{"ok":True})
        except StaleSession as e:self.send(403,{"error":str(e),"code":"session_changed"})
        except PermissionError as e:self.send(403,{"error":str(e)})
        except (AppError,OSError,ValueError,TypeError,KeyError,SyntaxError,zipfile.BadZipFile) as e:self.send(400,{"error":str(e)})
        except Exception as e:
            print("Erreur:",repr(e),flush=True)
            self.send(500,{"error":"Une erreur inattendue s'est produite. Consulte DokiShelf.log dans le dossier du lanceur."})

def native_recovery():
    import ctypes
    return ctypes.windll.user32.MessageBoxW(None,
        "La fenêtre de DokiShelf n’a pas pu démarrer. Vérifie que Microsoft Edge WebView2 est installé. Réessayer ?\n\nDokiShelf could not start its window. Check that Microsoft Edge WebView2 is installed. Retry?",
        "DokiShelf",0x15)==4

def open_window(url,retry=True,options=()):
    if os.name=="nt":
        # Native files ship only in Windows packages. Source and ZIP upgrades
        # also run on systems where the WebView2 runtime is unavailable.
        host=HERE/"desktop"/"DokiWindow.exe"
        if host.is_file() and os.environ.get("DOKISHELF_BROWSER")!="1":
            try:
                proc=subprocess.Popen([str(host),str(urllib.parse.urlsplit(url).port),*options],
                    cwd=str(host.parent),shell=False,stdin=subprocess.DEVNULL,
                    stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
                ready=threading.Event()
                def wait_ready():
                    try:
                        with proc.stdout as pipe:
                            if pipe.readline(64).strip()==b"READY":ready.set()
                    except OSError:pass
                threading.Thread(target=wait_ready,daemon=True).start()
                deadline=time.monotonic()+24
                while not ready.wait(.1) and proc.poll() is None and time.monotonic()<deadline:pass
                if ready.is_set() or ready.wait(.15):return
                if proc.poll() is None:proc.terminate()
                print("WebView2 indisponible.",flush=True)
            except (OSError,ValueError) as err:print("WebView2:",err,flush=True)
            if retry and native_recovery():return open_window(url,False,options)
            if not retry:
                import ctypes
                ctypes.windll.user32.MessageBoxW(None,"Redémarre DokiShelf depuis le Bureau après réparation de WebView2. / Restart DokiShelf after repairing WebView2.","DokiShelf",0x10)
            return

        candidates=[Path(os.environ.get(var,"C:/Program Files"))/"Microsoft"/"Edge"/"Application"/"msedge.exe" for var in ("PROGRAMFILES(X86)","PROGRAMFILES","LOCALAPPDATA")]
        for edge in candidates:
            if edge.exists():
                try: subprocess.Popen([str(edge),"--app="+url,"--start-maximized"],shell=False,stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL);return
                except OSError:pass
    if not webbrowser.open(url) and os.name=="nt":
        import ctypes
        ctypes.windll.user32.MessageBoxW(None,"Ouvrez ce lien / Open this link : "+url,"DokiShelf",0x40)

class RunningInstance:
    """One writer for a library. A second launch reopens the existing UI."""
    def __init__(self,root):
        self.root=Path(root);self.root.mkdir(parents=True,exist_ok=True);self.handle=None;self.owned=False
        self.info=self.root/".dokishelf-running.json"
    def acquire(self):
        self.handle=(self.root/".dokishelf-running.lock").open("a+b")
        self.handle.seek(0,2)
        if self.handle.tell()==0:self.handle.write(b"0");self.handle.flush()
        self.handle.seek(0)
        try:
            if os.name=="nt":
                import msvcrt;msvcrt.locking(self.handle.fileno(),msvcrt.LK_NBLCK,1)
            else:
                import fcntl;fcntl.flock(self.handle.fileno(),fcntl.LOCK_EX|fcntl.LOCK_NB)
        except OSError:self.handle.close();self.handle=None;return False
        self.owned=True;return True
    def publish(self,url):
        tmp=self.root/(".dokishelf-running-"+str(os.getpid())+".tmp")
        try:tmp.write_text(json.dumps({"url":url,"pid":os.getpid()}),encoding="utf-8");os.replace(tmp,self.info)
        finally:tmp.unlink(missing_ok=True)
    def existing_url(self):
        import urllib.request
        for _ in range(25):
            try:
                data=json.loads(self.info.read_text(encoding="utf-8"));url=data.get("url","")
                if re.fullmatch(r"http://127\.0\.0\.1:[0-9]{1,5}",url):
                    opener=urllib.request.build_opener(urllib.request.ProxyHandler({}))
                    with opener.open(url+"/api/version",timeout=1) as r:
                        if json.loads(r.read(8192)).get("version"):return url
            except (OSError,ValueError,TypeError):pass
            time.sleep(.2)
        return ""
    def release(self):
        if not self.owned:return
        self.owned=False
        try:self.info.unlink(missing_ok=True)
        finally:
            try:
                self.handle.seek(0)
                if os.name=="nt":
                    import msvcrt;msvcrt.locking(self.handle.fileno(),msvcrt.LK_UNLCK,1)
                else:
                    import fcntl;fcntl.flock(self.handle.fileno(),fcntl.LOCK_UN)
            finally:self.handle.close();self.handle=None

def pythonw_path():
    p=Path(sys.executable)
    if os.name=="nt" and p.name.lower()!="pythonw.exe":
        w=p.with_name("pythonw.exe")
        if w.is_file():return str(w)
    return str(p)


def web_mod(uri):
    if not isinstance(uri,str):raise AppError("Invalid link")
    match=re.fullmatch(r"dokishelf://install/([a-z0-9][a-z0-9_-]{0,159})",uri or "")
    if not match or not any(m["id"]==match[1] for m in discovery.catalog({})):
        raise AppError("Unknown DokiShelf mod / Mod DokiShelf inconnu")
    return match[1]


def site_request(server,item):
    # Only local catalog data determines a download, never a URL from a browser.
    shelf=server.shelf
    with shelf.lock:
        if shelf.updater.pending:raise AppError("Update in progress")
        row=next((m for m in discovery.catalog(shelf.state) if m["id"]==item),None)
        if not row:raise AppError("Mod not found")
        # A previous notification can outlive a failed transfer or a profile change.
        server.site_requests.pop(item,None)
        if len(server.site_requests)>=16:
            server.site_requests.pop(next(iter(server.site_requests)))
        def notify(result):
            server.site_requests[item]=(result,shelf.root)
        if any(not m.get("uninstalled") and discovery.match_mod(m,[row]) for m in shelf.state["mods"]):
            return notify("installed")
        if shelf.state.get("journal3",{}).get("offline"):return notify("offline")
        for job in shelf.downloads.list():
            if job.get("catalog_id")==item and job["status"] in shelf.downloads.live:
                return notify(job["id"])
        url=row.get("download","")
        option=discovery.download_option(url) if url else None
        check=shelf.state.get("journal3",{}).get("marks",{}).get(item,{}).get("check")
        if (not option or option["mode"]!="integrated" or row.get("pc_unavailable") or row.get("review_404")
            or row.get("download_note") or row.get("download_alternatives") or row.get("status")=="Unavailable"
            or check in ("missing","unavailable") or discovery.drive_folder_id(url)
            or not url.startswith("https://") or not (option["filename"] or option["label"] in ("MediaFire","Google Drive"))):
            return notify("sources")
        try:notify(shelf.downloads.start(url,row["title"],item))
        except (ValueError,OSError,AppError):notify("sources")

def forward_install(url,uri):
    import http.client
    conn=http.client.HTTPConnection('127.0.0.1',urllib.parse.urlsplit(url).port,timeout=5)
    try:
        conn.request("GET","/app.js")
        response=conn.getresponse()
        token=re.search(rb'const TOKEN="([a-f0-9]{64})"',response.read())
        if not token:raise AppError("Restart DokiShelf / Relance DokiShelf")
        conn.request("POST","/api/site-add",json.dumps({"uri":uri}),{"Content-Type":"application/json","X-Doki-Token":token[1].decode()})
        if conn.getresponse().status!=200:raise AppError("Restart or update DokiShelf / Relance ou mets à jour DokiShelf")
    finally:conn.close()

def register_desktop_links():
    if os.name!="nt" or HERE!=Path.home()/"Desktop"/"DokiShelf" or not (HERE/"runtime/pythonw.exe").is_file():return
    import winreg
    base=r"Software\Classes\dokishelf"
    command=f'"{HERE / "runtime/pythonw.exe"}" -I -B "{HERE / "app.py"}" --install-uri "%1"'
    try:
        with winreg.OpenKey(winreg.HKEY_CURRENT_USER,base):return
    except FileNotFoundError:pass
    with winreg.CreateKey(winreg.HKEY_CURRENT_USER,base) as key:
        winreg.SetValueEx(key,"",0,winreg.REG_SZ,"URL:DokiShelf")
        winreg.SetValueEx(key,"URL Protocol",0,winreg.REG_SZ,"")
        winreg.SetValue(key,"DefaultIcon",winreg.REG_SZ,f'"{HERE / "DokiShelf.exe"}",0')
        winreg.SetValue(key,r"shell\open\command",winreg.REG_SZ,command)

def main():
    if sys.argv[1:2]==["--install-uri"]:
        if len(sys.argv)!=3:raise AppError("Invalid DokiShelf link")
        web_mod(sys.argv[2])
        os.chdir(HERE)

    parser=argparse.ArgumentParser(allow_abbrev=False)
    parser.add_argument("--install-uri")
    parser.add_argument("--data",type=Path,default=HERE/"Bibliotheque")
    parser.add_argument("--port",type=int,default=0)
    parser.add_argument("--no-browser",action="store_true")
    parser.add_argument("--after-update",action="store_true",help=argparse.SUPPRESS)
    parser.add_argument("--browser",action="store_true",help="Utiliser Edge ou le navigateur par défaut")
    parser.add_argument("--silent",action="store_true")
    parser.add_argument("--mod")
    args=parser.parse_args()
    if args.mod and not re.fullmatch(r"[a-f0-9]{32}",args.mod):parser.error("ID")
    args.host_options=("--mod",args.mod) if args.mod else ("--silent",) if args.silent else ()
    if args.browser:os.environ["DOKISHELF_BROWSER"]="1"
    # The 2.4 updater may restart using python.exe. Move that first restart
    # into pythonw as well; future startups use the silent launcher script.
    if os.name=="nt" and args.after_update and pythonw_path()!=sys.executable:
        subprocess.Popen([pythonw_path(),str(HERE/"app.py"),*sys.argv[1:]],cwd=str(HERE),creationflags=getattr(subprocess,"CREATE_NO_WINDOW",0));return
    if not args.no_browser or args.after_update:
        try:register_desktop_links()
        except OSError as e:print("DokiShelf links:",e)
    instance=RunningInstance(args.data)
    if not instance.acquire():
        url=instance.existing_url()
        if url:
            if args.install_uri:forward_install(url,args.install_uri)
            if not args.no_browser:open_window(url,options=args.host_options)
            else:print("DokiShelf - "+url,flush=True)
            return
        raise AppError("DokiShelf est déjà lancé ou en cours de démarrage. Attends quelques secondes avant de réessayer.")
    try:serve_launcher(args,instance)
    finally:instance.release()

def serve_launcher(args,instance):
    shelf=Shelf(args.data)
    server=None
    for attempt in range(12 if args.after_update else 1):
        try:server=LocalServer(("127.0.0.1",args.port),Handler);break
        except OSError:
            if not args.after_update:raise
            time.sleep(.5)
    fallback_window=server is None
    if fallback_window:server=LocalServer(("127.0.0.1",0),Handler)
    server.site_requests={}
    server.shelf=shelf;server.token=secrets.token_hex(32)
    if os.name=="nt" and (HERE/"desktop"/"DokiWindow.exe").is_file() and shelf.state["mods"]:
        shelf.standby=enhanced.ReadyWorker()
        shelf.standby.warm()
    shelf.extras.enabled=True
    shelf.extras.queue_scan([m["id"] for m in shelf.state["mods"]])
    url="http://127.0.0.1:"+str(server.server_address[1])
    if getattr(args,"install_uri",None):site_request(server,web_mod(args.install_uri))
    instance.publish(url)
    print("DokiShelf - "+url,flush=True)
    print("Le service local fonctionne en arrière-plan. Ferme DokiShelf depuis son bouton Quitter.",flush=True)
    if not args.no_browser or fallback_window:threading.Thread(target=open_window,args=(url,True,args.host_options),daemon=True).start()
    rpc_shutdown=threading.Event()
    rpc_monitor=threading.Thread(target=enhanced.monitor_library,args=(shelf,rpc_shutdown),daemon=True)
    if not args.silent and not args.no_browser:rpc_monitor.start()
    try:server.serve_forever()
    except KeyboardInterrupt:pass
    finally:
        rpc_shutdown.set()
        if rpc_monitor.is_alive():rpc_monitor.join(.6)
        with shelf.lock:shelf.closing469=True
        if hasattr(shelf,"removal_pool"):shelf.removal_pool.shutdown(wait=True)
        with shelf.lock:shelf.track(force=True)
        if shelf.standby:shelf.standby.close()
        server.server_close()
    automatic=False
    if getattr(server,"normal_exit12",False) is True and getattr(shelf,"prepared12",None):
        try:automatic=updater.schedule_on_exit(shelf,workspace.before_update)
        except Exception as exc:print("Update deferred",type(exc).__name__)
    if shelf.updater.pending:
        result=shelf.updater.apply_pending()
        if automatic:return
        if result:
            print("Mise à jour : "+result["status"]+((" — "+result.get("error","")) if result["status"]=="error" else ""),flush=True)
            if result["status"]=="done" or result.get("rollback_ok"):
                cmd=[pythonw_path(),str(HERE/"app.py"),"--data",str(shelf.vault.home),"--port",str(server.server_address[1]),"--no-browser","--after-update"]
                flags=getattr(subprocess,"CREATE_NO_WINDOW",0) if os.name=="nt" else 0
                instance.release()
                try:subprocess.Popen(cmd,cwd=str(HERE),creationflags=flags)
                except OSError as e: print("Relance Lancer DokiShelf.cmd : "+str(e),flush=True)
            else:
                print("Restauration incomplète. Les sauvegardes de l'application sont dans .dokishelf-updates. Ne supprime pas Bibliotheque.",flush=True)
if __name__=="__main__":
    hidden=os.name=="nt" and (Path(sys.executable).name.lower()=="pythonw.exe" or sys.stdout is None or sys.stderr is None)
    if hidden:
        logfile=HERE/"DokiShelf.log"
        try:
            if logfile.exists() and logfile.stat().st_size>4*1024**2:logfile.unlink()
            log=logfile.open("a",encoding="utf-8",buffering=1);sys.stdout=log;sys.stderr=log
        except OSError:sys.stdout=open(os.devnull,"w");sys.stderr=sys.stdout
    try:main()
    except Exception as e:
        traceback.print_exc()
        if hidden:
            try:
                import ctypes;ctypes.windll.user32.MessageBoxW(None,"DokiShelf n’a pas pu démarrer : "+str(e)[:700]+"\nConsulte DokiShelf.log.","DokiShelf",0x10)
            except Exception:pass
        sys.exit(1)
