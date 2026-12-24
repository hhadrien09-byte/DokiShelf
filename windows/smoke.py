from pathlib import Path
import tempfile, sys, json, zipfile, time, urllib.request, subprocess, re
opener = urllib.request.build_opener(urllib.request.ProxyHandler({}))
with tempfile.TemporaryDirectory(dir=Path.cwd()) as temp:
    root = Path(temp)/"DokiShelf"
    data = root/"Données de test"
    with zipfile.ZipFile(sys.argv[1]) as z:
        z.extractall(temp)
    license=(root/"runtime/LICENSE.txt").read_text(encoding="utf-8")
    assert "PYTHON SOFTWARE FOUNDATION" in license and "Apache License" in license
    exe=root/"DokiShelf.exe"
    assert not (root/"Bibliotheque").exists()
    subprocess.run([exe,"--no-browser","--data",data],timeout=10,check=True)
    instance=data/".dokishelf-running.json"
    for i in range(300):
        if instance.exists(): break
        time.sleep(.1)
    if not instance.exists():
        print((root/"DokiShelf.log").read_text(encoding="utf-8"))
        raise ValueError("No startup")
    url=json.loads(instance.read_text())["url"]
    def read(endpoint,headers={},body=None):
        with opener.open(urllib.request.Request(url+endpoint,body,headers),timeout=10) as r:
            return r.read()
    token=re.search(rb'const TOKEN="(.+?)"',read("/app.js"))[1].decode()
    headers={"X-Doki-Token":token}
    try:
        version=json.loads(read("/api/version"))
        print(version.get("version"))
        page=read("/").decode()
        assert "DokiShelf" in page
        from urllib.parse import urlsplit
        # Compare actual local resources with the staged files, including MIME
        # for WebView2 with nosniff. Private data files are not HTTP resources.
        refs=set(re.findall(r"""(?:href|src)=["'](/[^"']+)["']""",page))
        for css in (root/"web").glob("*.css"):
            refs.update("/"+r.lstrip("/") for r in re.findall(
                r"""url[(]["']?([a-zA-Z0-9_./-]+[.](?:woff2|png|jpg|webp|svg|ico))["']?[)]""",css.read_text("utf-8")))
        types={".css":{"text/css"},".js":{"application/javascript","text/javascript"},
               ".woff2":{"font/woff2"},".png":{"image/png"},".jpg":{"image/jpeg"},
               ".webp":{"image/webp"},".svg":{"image/svg+xml"},".ico":{"image/x-icon","image/vnd.microsoft.icon"}}
        for ref in sorted(refs):
            path=urlsplit(ref).path
            disk=root/"web"/path.lstrip("/")
            if disk.suffix not in types:continue
            assert disk.is_file(),path
            with opener.open(url+ref,timeout=10) as r:
                assert r.headers.get_content_type() in types[disk.suffix],(ref,r.headers.get_content_type())
                body=r.read()
                assert body,ref
                if path!="/app.js":assert body==disk.read_bytes(),ref
        print("Web resources checked:",len(refs))
        assert "mods" in json.loads(read("/api/state",headers))
        assert json.loads(read("/api/downloads",headers))["downloads"]==[]
        try:
            read("/api/downloads")
        except urllib.error.HTTPError as error:
            assert error.code==403
        else:
            raise AssertionError("Downloads require an authenticated request")
        assert not (root/"Bibliotheque").exists()
        print("Portable smoke OK")
        invalid=subprocess.run([root/"desktop/DokiWindow.exe",url.rsplit(":",1)[1],"--mod","../fake.exe"],
            cwd=temp,timeout=10,capture_output=True)
        assert invalid.returncode==2
        probe=subprocess.run([root/"desktop/DokiWindow.exe",url.rsplit(":",1)[1],"--probe"],
            cwd=temp,timeout=45,capture_output=True)
        print("Native WebView2 probe:",probe.returncode,probe.stdout,probe.stderr[:600])
        if probe.returncode!=0 or probe.stdout.strip()!=b"READY":
            raise RuntimeError("WebView2 probe failed. Check runtime availability on build host.")
        assert (Path(temp)/"doki-probe.txt").read_bytes()==b"DokiShelf export"
        time.sleep(2)
    finally:
        read("/api/quit",headers,b"{}")
        for i in range(60):
            if not instance.exists():break
            time.sleep(.1)
        time.sleep(.5)
        assert not instance.exists()
        # WebView2 processes may outlive their host briefly while flushing cache.
        lock=Path(temp)/"WebViewTest"/"EBWebView"/"lockfile"
        for _ in range(120):
            try:
                lock.unlink(missing_ok=True)
                break
            except PermissionError:
                time.sleep(.25)
        # WebView2 can release the profile lock before its cache journals.
        for _ in range(80):
            try:
                import shutil
                if (Path(temp)/"WebViewTest").exists():
                    shutil.rmtree(Path(temp)/"WebViewTest")
                break
            except PermissionError:
                time.sleep(.25)
        time.sleep(1)



