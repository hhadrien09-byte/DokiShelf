"""Run from a Windows x64 checkout with Python 3.11+. No admin access needed."""
import json, hashlib, os, shutil, subprocess, sys, tempfile, urllib.request, zipfile
from pathlib import Path
import xml.etree.ElementTree as ET

sys.dont_write_bytecode=True
import addon
tools = Path(__file__).resolve().parent
src = tools.parent/"launcher"
out = Path(sys.argv[1]).resolve() if len(sys.argv)>1 else src.parent/"out"
cache = Path(sys.argv[2]).resolve() if len(sys.argv)>2 else src.parent/"cache"
for d in (out,cache):
    d.mkdir(parents=True,exist_ok=True)
os.chdir(cache)

def unpack(filename,url,digest,dest):
    archive = cache/filename
    if not archive.exists():
        urllib.request.urlretrieve(url,archive)
    if hashlib.sha256(archive.read_bytes()).hexdigest()!=digest:
        raise ValueError(f"SHA256 mismatch: {filename}")
    with zipfile.ZipFile(archive) as z:
        z.extractall(dest)

def run(*a):
    subprocess.run(list(map(str,a)),check=True)

def sign(path):
    if os.environ.get("DOKISHELF_SIGN_THUMBPRINT") or os.environ.get("DOKISHELF_REQUIRE_SIGNING"):
        run(Path(os.environ["SystemRoot"])/"System32/WindowsPowerShell/v1.0/powershell.exe","-NoProfile","-NonInteractive","-File",tools/"SignWindows.ps1","-File",Path(path).resolve())

def build(tmp):
    run(sys.executable,"-B",tools/"test_startup.py")
    manifest_path=tmp/"update.json"
    subprocess.run([sys.executable,"-B",tools/"manifest.py","--stage",manifest_path],cwd=src,check=True)
    stage=tmp/"DokiShelf"
    runtime=stage/"runtime"
    unpack("py314.zip","https://www.python.org/ftp/python/3.14.11/python-3.14.11-embed-amd64.zip",
           "52b9775fe08eb7344068fb2ea161482cd78fdccbbe921603271cd60aaaec5964",runtime)
    unpack("wix.zip","https://api.nuget.org/v3-flatcontainer/wixtoolset.sdk/5.0.2/wixtoolset.sdk.5.0.2.nupkg",
           "e0f1f6003babb38772e5791b0f41705dd324c74dced9da5f6e67d20a411867d8",tmp/"wix")
    sdk=tmp/"sdk"
    unpack("webview2.zip","https://api.nuget.org/v3-flatcontainer/microsoft.web.webview2/1.0.4402.50/microsoft.web.webview2.1.0.4402.50.nupkg",
           "ce932a5fc2e49a050839434eec3d31f8ff0b7cb8e2ffcc79cb541b256f4b1f2b",sdk)
    desktop=stage/"desktop"
    desktop.mkdir()
    for part in ["lib/net462/Microsoft.Web.WebView2.Core.dll","lib/net462/Microsoft.Web.WebView2.WinForms.dll",
                 "build/native/x64/WebView2Loader.dll","LICENSE.txt","NOTICE.txt"]:
        shutil.copyfile(sdk/part,desktop/Path(part).name)
    (runtime/"python314._pth").write_text("python314.zip\n.\n..\n",encoding="ascii")
    manifest=json.loads(manifest_path.read_text(encoding="utf-8"))
    if manifest["version"]!="4.6.0-beta.14":
        raise ValueError("Mismatch Windows and updater.VERSION")
    for name in [*manifest["files"],"update.json"]:
        target=stage/name
        target.parent.mkdir(parents=True,exist_ok=True)
        shutil.copyfile(manifest_path if name=="update.json" else src/name,target)
        if name!="update.json" and hashlib.sha256(target.read_bytes()).hexdigest()!=manifest["files"][name]:
            raise ValueError(f"Source changed during build: {name}")
    shutil.copyfile(tools/"WINDOWS.txt",stage/"WINDOWS.txt")
    fw=Path(os.environ["SystemRoot"])/"Microsoft.NET/Framework64/v4.0.30319"
    csc=fw/"csc.exe"
    os.chdir(tmp)
    run(csc,"/nologo","/lib:"+str(fw/"WPF"),"/r:PresentationCore.dll,WindowsBase.dll,System.Xaml.dll",tools/"RenderIcon.cs")
    run(tmp/"RenderIcon.exe",stage/"web/logo.svg","DokiShelf.ico")
    run(csc,"/nologo","/target:winexe","/platform:x64","/win32icon:DokiShelf.ico",
        "/out:DokiShelf/DokiShelf.exe","/r:System.Windows.Forms.dll",tools/"Launcher.cs")
    run(csc,"/nologo","/target:winexe","/platform:x64","/win32icon:DokiShelf.ico",
        "/win32manifest:"+str(tools/"Desktop.manifest"),"/out:DokiShelf/desktop/DokiWindow.exe",
        "/lib:"+str(desktop),"/r:Microsoft.Web.WebView2.Core.dll,Microsoft.Web.WebView2.WinForms.dll,System.Windows.Forms.dll,System.Drawing.dll",
        tools/"DokiWindow.cs",tools/"DesktopServices.cs",tools/"GameOverlay.cs")
    run(csc,"/nologo","/target:winexe","/platform:x64","/out:OverlayTest.exe","/win32manifest:"+str(tools/"Desktop.manifest"),
        "/r:System.Windows.Forms.dll,System.Drawing.dll",tools/"DesktopServices.cs",tools/"GameOverlay.cs",tools/"OverlayTest.cs")
    for dpi in (-4,-1,-2,-3):run(tmp/"OverlayTest.exe",dpi)
    run(runtime/"python.exe","-B","-c","import app,ssl,sqlite3,ctypes; print(app.HERE)")
    sign(stage/"DokiShelf.exe")
    sign(desktop/"DokiWindow.exe")
    wix=ET.Element("Wix",xmlns="http://wixtoolset.org/schemas/v4/wxs")
    sub=ET.SubElement
    pkg=sub(wix,"Package",Name="DokiShelf 4.6.0-beta.14",Manufacturer="DokiShelf",Scope="perUser",Version="4.6.0.14",
            UpgradeCode="D33EAC03-C9BA-45CF-B0BC-1DE77E292A4E",Language="1033")
    sub(pkg,"MajorUpgrade",Schedule="afterInstallInitialize",AllowSameVersionUpgrades="yes",DowngradeErrorMessage="A newer DokiShelf is already installed.")
    sub(pkg,"MediaTemplate",EmbedCab="yes")
    sub(pkg,"Icon",Id="DokiShelf.ico",SourceFile="DokiShelf.ico")
    sub(pkg,"Property",Id="ARPPRODUCTICON",Value="DokiShelf.ico")
    feature=sub(pkg,"Feature",Id="Main",Title="DokiShelf",Level="1")
    appdir=sub(sub(sub(pkg,"StandardDirectory",Id="LocalAppDataFolder"),"Directory",Name="Programs"),"Directory",Name="DokiShelf",Id="INSTALLDIR")
    def addfiles(folder,parent):
        for p in sorted(folder.iterdir()):
            if p.is_dir():
                addfiles(p,sub(parent,"Directory",Name=p.name))
                continue
            code="F"+hashlib.sha256(p.relative_to(stage).as_posix().encode()).hexdigest()[:20]
            comp=sub(parent,"Component",Id="C"+code,Guid="*")
            sub(feature,"ComponentRef",Id="C"+code)
            sub(comp,"File",Source=str(p),Id=code,KeyPath="yes")
    addfiles(stage,appdir)
    shortcut=sub(sub(pkg,"StandardDirectory",Id="ProgramMenuFolder"),"Component",Id="StartMenu",Guid="905F7368-E486-4CEA-809A-3522F8C83A05")
    sub(shortcut,"Shortcut",Id="DokiShelfLnk",Name="DokiShelf",Target="[INSTALLDIR]DokiShelf.exe",WorkingDirectory="INSTALLDIR",Icon="DokiShelf.ico")
    sub(shortcut,"RegistryValue",Root="HKCU",Key=r"Software\DokiShelf",Name="StartMenu",Type="integer",Value="1",KeyPath="yes")
    sub(feature,"ComponentRef",Id="StartMenu")
    scheme=sub(appdir,"Component",Id="SiteLinks",Guid="C9A6E506-CC84-4B5A-AE96-7564F523FF92")
    for key,value,label in [("", "URL:DokiShelf",None),("", "", "URL Protocol"),(r"\DefaultIcon",'"[INSTALLDIR]DokiShelf.exe",0',None),(r"\shell\open\command",r'"[INSTALLDIR]runtime\pythonw.exe" -I -B "[INSTALLDIR]app.py" --install-uri "%1"',None)]:
        sub(scheme,"RegistryValue",Root="HKCU",Key=r"Software\Classes\dokishelf"+key,Type="string",Value=value,**({"Name":label} if label else {}),**({"KeyPath":"yes"} if key.endswith("command") else {}))
    sub(feature,"ComponentRef",Id="SiteLinks")
    desk=sub(sub(pkg,"StandardDirectory",Id="DesktopFolder"),"Component",Id="DesktopLink",Guid="0144CC80-B2CD-4AC0-BAC0-29B007AB946B")
    sub(desk,"Shortcut",Id="DokiShelfDesktop",Name="DokiShelf",Target="[INSTALLDIR]DokiShelf.exe",WorkingDirectory="INSTALLDIR",Icon="DokiShelf.ico")
    sub(desk,"RegistryValue",Root="HKCU",Key=r"Software\DokiShelf",Name="DesktopLink",Type="integer",Value="1",KeyPath="yes")
    sub(feature,"ComponentRef",Id="DesktopLink")
    ET.ElementTree(wix).write("setup.wxs")
    name="DokiShelf-4.6.0-beta.14-x64"
    run(tmp/"wix/tools/net472/x64/wix.exe","build","setup.wxs","-arch","x64","-pdbtype","none","-o",name+".msi")
    sign(name+".msi")
    run(tmp/"wix/tools/net472/x64/wix.exe","msi","decompile",name+".msi","-x","payload","-o","check.wxs")
    tree=ET.parse("check.wxs")
    assert len(tree.findall(".//{*}Shortcut"))==2
    package=tree.find("./{*}Package")
    assert package.get("Scope")=="perUser" and package.get("Version")=="4.6.0.14"
    assert package.get("UpgradeCode").strip("{}").upper()=="D33EAC03-C9BA-45CF-B0BC-1DE77E292A4E"
    assert not tree.findall(".//{*}RemoveFile") and not tree.findall(".//{*}CustomAction")
    assert all(x.get("Name","").casefold()!="bibliotheque" for x in tree.findall(".//{*}Directory"))
    assert not (stage/"Bibliotheque").exists()
    for p in stage.rglob("*"):
        if not p.is_file():continue
        code="F"+hashlib.sha256(p.relative_to(stage).as_posix().encode()).hexdigest()[:20]
        if (tmp/"payload/File"/code).read_bytes()!=p.read_bytes():
            raise ValueError(f"MSI corrupted: {p.name}")
    print("MSI payload checked")
    if os.environ.get("DOKISHELF_CHECK_MSI_IMAGE")=="1":
        image=tmp/"Image"
        target=image/"LocalApp"/"Programs"/"DokiShelf"
        witness=target/"Bibliotheque"/".vault"/"profiles"/"test"/"save.dat"
        witness.parent.mkdir(parents=True)
        witness.write_bytes(os.urandom(128))
        expected=witness.read_bytes()
        # /a builds an installation source image, without registering the product.
        subprocess.run([Path(os.environ["SystemRoot"])/"System32/msiexec.exe","/a",tmp/(name+".msi"),
                        "/qn","/norestart","TARGETDIR="+str(image)],check=True,timeout=100)
        assert witness.read_bytes()==expected
        for file in stage.rglob("*"):
            if file.is_file():
                assert (target/file.relative_to(stage)).read_bytes()==file.read_bytes(),file
        print("Windows Installer /a image matches source; existing save fixture unchanged")
    shutil.make_archive(name+"-Portable","zip",tmp,"DokiShelf")
    run(sys.executable,"-B",tools/"smoke.py",name+"-Portable.zip")
    supplement=addon.build(tools,stage,csc,name)
    sign(supplement)
    import struct
    icon=Path("DokiShelf.ico").read_bytes()
    assert struct.unpack_from("<3H",icon)==(0,1,7)
    for executable in [stage/"DokiShelf.exe",desktop/"DokiWindow.exe",Path(supplement)]:
        image=executable.read_bytes()
        for i,width in enumerate((16,24,32,48,64,128,256)):
            length,start=struct.unpack_from("<II",icon,14+16*i)
            frame=icon[start:start+length]
            assert frame.startswith(b"\x89PNG\r\n\x1a\n") and struct.unpack_from(">II",frame,16)==(width,width)
            assert frame in image, (executable.name,width)
        print(executable.name,"7 icon images verified")
    for file in [name+".msi",name+"-Portable.zip",supplement,"DokiShelf.ico"]:
        shutil.copyfile(file,out/file)
        print(file,hashlib.sha256((out/file).read_bytes()).hexdigest())
    os.chdir(cache)

with tempfile.TemporaryDirectory(dir=cache) as folder:
    try:build(Path(folder))
    finally:os.chdir(cache)




