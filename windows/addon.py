from pathlib import Path
import zipfile, shutil, tempfile, subprocess, sys

def build(source,stage,csc,name):
    setup=Path(name+"-Desktop-Setup.exe").resolve()
    files=[stage/"DokiShelf.exe",*(stage/"runtime").iterdir(),*(stage/"desktop").iterdir()]
    with zipfile.ZipFile("native.zip","w",zipfile.ZIP_DEFLATED) as z:
        for path in files:
            z.write(path,path.relative_to(stage).as_posix())
    subprocess.run([csc,"/nologo","/target:winexe","/platform:x64","/win32icon:DokiShelf.ico",
                    "/win32manifest:"+str(source/"Desktop.manifest"),"/out:"+str(setup),
                    "/resource:native.zip,Payload","/r:System.IO.Compression.dll,System.Windows.Forms.dll",
                    source/"DesktopSetup.cs"],check=True)
    with tempfile.TemporaryDirectory(dir=Path.cwd()) as temp:
        dest=Path(temp)/"Essai complément"
        (dest/"web").mkdir(parents=True)
        for file in ("app.py","updater.py","web/index.html"):
            shutil.copyfile(stage/file,dest/file)
        icon=dest/"DokiShelf.ico"
        icon.write_bytes(Path("DokiShelf.ico").read_bytes())
        data=dest/"Bibliotheque"
        data.mkdir()
        (data/"test").write_bytes(b"untouched")
        def install(ok):
            result=subprocess.run([setup,"--test-folder",dest],timeout=30,capture_output=True)
            assert result.returncode==int(not ok),result.stderr
            assert icon.read_bytes()==Path("DokiShelf.ico").read_bytes()
            assert list(data.iterdir())==[data/"test"] and (data/"test").read_bytes()==b"untouched"
        for wrong in ("3.0.0-beta.1","3.1.0-beta.6","3.4.0"):
            (dest/"updater.py").write_text(f'VERSION="{wrong}"')
            install(False)
            assert not (dest/"desktop").exists()
        shutil.copyfile(stage/"updater.py",dest/"updater.py")
        (dest/"runtime").mkdir()
        (dest/"runtime"/"pythonw.exe").write_bytes(b"partial")
        install(False)
        assert (dest/"runtime"/"pythonw.exe").read_bytes()==b"partial"
        (dest/"runtime").rename(dest/"incomplete")
        shutil.copyfile(stage/"updater.py",dest/"updater.py")
        install(True)
        for p in files:assert p.read_bytes()==(dest/p.relative_to(stage)).read_bytes()
        install(False)
        (dest/"desktop").rename(dest/"first")
        existing=dest/"runtime"/"existing"
        existing.write_bytes(b"preserved")
        exe=dest/"DokiShelf.exe"
        before=exe.stat().st_mtime_ns
        install(True)
        assert exe.stat().st_mtime_ns==before and existing.read_bytes()==b"preserved"
        for previous in ("3.1.0-beta.7","3.1.0-beta.8","3.1.0-beta.9","3.2.0","3.2.1","3.3.0-beta.1","3.4.0-beta.1","3.5.0-beta.1","3.6.0-beta.1","4.0.0-beta.1","4.1.0-beta.1","4.1.0-beta.2","4.1.0-beta.3","4.1.0-beta.4","4.1.0-beta.5","4.1.0-beta.6","4.1.0-beta.7","4.1.0-beta.8","4.1.0-beta.9","4.2.0-beta.1","4.2.0-beta.2","4.2.0-beta.3","4.2.0-beta.4","4.2.0-beta.5","4.3.0-beta.1","4.4.0-beta.1","4.4.0-beta.2"):
            (dest/"desktop").rename(dest/("previous-"+previous))
            (dest/"updater.py").write_text(f'VERSION="{previous}"')
            install(True)
            assert exe.stat().st_mtime_ns==before and existing.read_bytes()==b"preserved"
            assert (dest/"desktop"/"DokiWindow.exe").read_bytes()==(stage/"desktop"/"DokiWindow.exe").read_bytes()
        assert not list(dest.glob(".desktop-*"))
        print("Desktop add-on install, collision, version gate and data preservation OK")
    return setup.name

