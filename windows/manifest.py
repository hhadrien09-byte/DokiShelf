"""Generate launcher/update.json from the runtime files only."""
import io,json,sys,zipfile
from pathlib import Path
sys.dont_write_bytecode=True
src=Path(__file__).resolve().parents[1]/"launcher"
sys.path.insert(0,str(src))
import updater as u
names=set(u.REQUIRED)
names.update("web/"+p.name for p in (src/"web").glob("*") if p.is_file() and u.permitted("web/"+p.name))
names.update(p.name for p in src.glob("*.py") if u.permitted(p.name))
files={name:(src/name).read_bytes() for name in sorted(names)}
manifest={"format":u.FORMAT,"version":u.VERSION,"files":{k:u.sha(v) for k,v in files.items()}}
files[u.MANIFEST]=(json.dumps(manifest,ensure_ascii=False,indent=2)+"\n").encode()
blob=io.BytesIO()
with zipfile.ZipFile(blob,"w",zipfile.ZIP_DEFLATED) as z:
    for name,value in files.items():z.writestr(name,value)
u.validate_archive(blob.getvalue())
if len(sys.argv)==3 and sys.argv[1]=="--stage":
    Path(sys.argv[2]).write_bytes(files[u.MANIFEST])
else:
    (src/u.MANIFEST).write_bytes(files[u.MANIFEST])
    if len(sys.argv)>1:Path(sys.argv[1]).write_bytes(blob.getvalue())
print("Validated",u.VERSION,len(files),"files",u.sha(blob.getvalue()))
