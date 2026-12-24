"""Sign the final update ZIP with the publisher's dedicated Windows key."""
import sys,json,base64,os,tempfile,subprocess
from pathlib import Path
w=Path(__file__).resolve().parent
sys.path.insert(0,str(w.parent/"launcher"))
import updater as u
def sign(package,out):
    raw=package.read_bytes()
    result=u.validate_archive(raw)
    if result["version"]!=u.VERSION:raise ValueError("Unexpected version")
    for name,value in result["entries"].items():
        if (w.parent/"launcher"/name).read_bytes()!=value:raise ValueError("Source mismatch: "+name)
    digest=u.sha(raw)
    with tempfile.TemporaryDirectory() as d:
        payload=Path(d)/'release.bin'
        sig=Path(d)/'release.sig'
        payload.write_bytes(u.release_message(u.VERSION,digest))
        subprocess.run([Path(os.environ["SystemRoot"])/'System32/WindowsPowerShell/v1.0/powershell.exe','-NoProfile','-NonInteractive','-File',w/'FeedKey.ps1','-Payload',payload,'-Signature',sig,'-Public',u.RELEASE_KEY],check=True)
        row=dict(version=u.VERSION,sha256=digest,edition=u.EDITION,signature=base64.b64encode(sig.read_bytes()).decode())
    u.verify_release(row)
    out.mkdir(exist_ok=True,parents=True)
    (out/(digest+'.zip')).write_bytes(raw)
    tmp=out/'release.json.tmp'
    tmp.write_text(json.dumps(row,indent=2),'utf8')
    tmp.replace(out/'release.json')
    print("Verified",u.EDITION,u.VERSION,digest)
if __name__=="__main__":sign(Path(sys.argv[1]),Path(sys.argv[2]))
