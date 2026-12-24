"""Assemble the Ren'Py iOS prototype from verified upstream archives."""
from pathlib import Path
import hashlib, json, plistlib, zipfile, shutil, urllib.request, sys
from PIL import Image
here=Path(__file__).resolve().parent
cache=Path(sys.argv[1] if len(sys.argv)>1 else '.')
def kit(name,digest):
    p=cache/(name+'787.zip')
    if not p.exists():
        url='https://www.renpy.org/dl/7.8.7/renpy-7.8.7-'+name+'.zip'
        with urllib.request.urlopen(url,timeout=120) as r,p.open('wb') as out: shutil.copyfileobj(r,out)
    if hashlib.sha256(p.read_bytes()).hexdigest()!=digest: raise RuntimeError(name+' checksum mismatch')
    return zipfile.ZipFile(p)

def unpack(archive,prefix,dst,allow=lambda s:True):
    for n in archive.namelist():
        if not n.startswith(prefix) or n.endswith('/'): continue
        rel=n[len(prefix):]
        if not allow(rel): continue
        target=dst/rel
        assert dst.resolve() in target.resolve().parents
        target.parent.mkdir(exist_ok=True,parents=True)
        target.write_bytes(archive.read(n))

project=Path('Generated')
project.mkdir()
unpack(kit('renios','faaabec4ec65efa8803a5a7222f6e40183c5fe8354c1ee4eeB78e978826cee86'.lower()),'renios/prototype/',project)
sdk=kit('sdk','51d5936c61d1d57626fa79f8b4839b0f4cc41c5e27f0632ae8e3fa6cbb0c5853')
base=project/'base'
prefix='renpy-7.8.7-sdk/'
unpack(sdk,prefix,base,lambda s:s.startswith('lib/python2.7/') or s=='LICENSE.txt' or (s.startswith('renpy/') and not s.endswith(('.pyo','.pyc'))))
for file in ('shelf.py','ds_fcntl.py','discord.py','logo.png'):
    shutil.copyfile(here/file,base/file)
pbx=project/'prototype.xcodeproj/project.pbxproj'
pbx.write_text(pbx.read_text().replace('-lpython3.9','-lpython2.7').replace('org.renpy.prototype','com.dokishelf.player').replace('PRODUCT_NAME = prototype;', 'PRODUCT_NAME = DokiShelf;'))
log=project/'Log.m'
log.write_bytes(log.read_bytes()+b'\n'+(here/'Shelf.m').read_bytes())
info=project/'Info.plist'
values=plistlib.loads(info.read_bytes())
values.update(CFBundleDisplayName='DokiShelf',CFBundleShortVersionString='0.1.1',CFBundleVersion='2',UIFileSharingEnabled=True,LSSupportsOpeningDocumentsInPlace=True)
info.write_bytes(plistlib.dumps(values))
icons=project/'Media.xcassets/AppIcon.appiconset'
data=json.loads((icons/'Contents.json').read_text())
logo=Image.open(here/'logo.png').convert('RGBA')
bg=Image.new('RGB',logo.size,'#17161f')
bg.paste(logo,mask=logo.getchannel('A'))
for i,item in enumerate(data['images']):
    size=round(float(item['size'].split('x')[0])*int(item['scale'][0]))
    item['filename']='icon%d.png'%i
    bg.resize((size,size),Image.Resampling.LANCZOS).save(icons/item['filename'])
(icons/'Contents.json').write_text(json.dumps(data))
def replace(path,old,new):
    s=path.read_text(encoding='utf8')
    assert s.count(old)==1,old
    path.write_text(s.replace(old,new),encoding='utf8')
main=base/'main.py'
main.write_bytes(sdk.read(prefix+'renpy.py'))
replace(main,'    renpy.bootstrap.bootstrap(renpy_base)','''    import shelf, imp
    chosen = shelf.choose()
    os.environ["DOKISHELF_GAME"] = chosen.encode("utf8")
    os.environ["RENPY_VARIANT"] = "large pc"
    os.chdir(chosen)
    try:
        import fcntl
    except ImportError:
        imp.load_source("fcntl", os.path.join(renpy_base, "ds_fcntl.py"))
    imp.load_source("discord_rpc", os.path.join(renpy_base, "discord.py"))
    renpy.bootstrap.bootstrap(renpy_base)''')
replace(main,'    if renpy.ios:', '''    if renpy.ios and "DOKISHELF_GAME" in os.environ:
        return os.path.join(os.path.expanduser(u"~"), u"Documents", u"Saves", os.path.basename(os.environ["DOKISHELF_GAME"]))
    if renpy.ios:''')
replace(base/'renpy/bootstrap.py','        basedir = renpy_base\n','        basedir = renpy_base\n    if renpy.ios and "DOKISHELF_GAME" in os.environ:\n        basedir = os.environ["DOKISHELF_GAME"].decode("utf-8")\n')
core=base/'renpy/display/core.py'
# Open once per focus session. SDL reporting a dismissed keyboard isn't a new focus.
replace(core,'            if not self.old_text_rect or not_shown:', '''            if not self.old_text_rect or (not_shown and not renpy.ios):''')
replace(core,'                pygame.key.start_text_input() # @UndefinedVariable','''                pygame.key.start_text_input() # @UndefinedVariable
                if renpy.ios:
                    from pyobjus import autoclass
                    autoclass("DSShelf").beginTyping()''')
replace(core,'                pygame.key.stop_text_input() # @UndefinedVariable','''                if renpy.ios:
                    from pyobjus import autoclass
                    autoclass("DSShelf").endTyping()
                pygame.key.stop_text_input() # @UndefinedVariable''')
transform=base/'renpy/display/transform.py'
with transform.open('a',encoding='utf8') as f:
    f.write("""
import renpy.display.accelerator as _ds
if not hasattr(_ds, "transform_render"):
    def transform_render(self, widtho, heighto, st, at):
        return RenderTransform(self).render(widtho, heighto, st, at)
    _ds.transform_render = transform_render
""")
assert (base/'lib/python2.7/site.pyo').exists()
print('Native project assembled')

