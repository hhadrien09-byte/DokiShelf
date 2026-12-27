using System;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Text.RegularExpressions;
using System.Windows.Forms;
using System.Diagnostics;
using System.Collections.Generic;
[assembly:AssemblyTitle("DokiShelf Desktop")]
[assembly:AssemblyProduct("DokiShelf")]
[assembly:AssemblyVersion("4.6.0.16")]
[assembly:AssemblyInformationalVersion("4.6.0-beta.16")]
class DesktopSetup {
    static bool fr=System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName=="fr";
    static string T(string f,string e){return fr?f:e;}
    static void Check(string path) {
        if((File.GetAttributes(path)&FileAttributes.ReparsePoint)!=0)
            throw new IOException(T("Lien non accepté : ","Link unsupported: ")+path);
    }
    static void Install(string folder) {
        string root=Path.GetFullPath(folder);
        Check(root);
        foreach(var name in new[]{"app.py","updater.py","web","web/index.html"})Check(Path.Combine(root,name));
        if(!Regex.IsMatch(File.ReadAllText(Path.Combine(root,"updater.py")),@"(?m)^VERSION\s*=\s*[""'](?:3\.(?:1\.0-beta\.[789]|2\.[01]|[3456]\.0-beta\.1)|4\.4\.0-beta\.2|4\.6\.0-beta\.(?:[23456789]|10|11|12|13|14|15|16)|4\.[0123456]\.0-beta\.1|4\.1\.0-beta\.[23456789]|4\.2\.0-beta\.[2345])[""']") ||
           !File.ReadAllText(Path.Combine(root,"app.py")).Contains("DokiWindow.exe"))
            throw new InvalidDataException(T("Version incompatible. Appliquez d’abord la mise à jour 4.6.0-beta.16.","Unsupported version. Apply the 4.6.0-beta.16 update first."));
        string launcher=Path.Combine(root,"DokiShelf.exe");
        string runtime=Path.Combine(root,"runtime");
        if(File.Exists(launcher)){
            Check(launcher);
            if(FileVersionInfo.GetVersionInfo(launcher).ProductName!="DokiShelf")
                throw new IOException(T("Lanceur existant non reconnu.","Unrecognized launcher."));
        }
        if(Directory.Exists(runtime)){
            Check(runtime);
            foreach(var component in new[]{"pythonw.exe","python314.dll","python314.zip","python314._pth"})
                Check(Path.Combine(runtime,component));
        }
        if(Directory.Exists(Path.Combine(root,"desktop")))throw new IOException(
            T("Le dossier desktop existe déjà. Aucun remplacement effectué.","The desktop folder already exists. Nothing replaced."));
        string stage=Path.Combine(root,".desktop-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(stage);
        var added=new List<string>();
        try {
            using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("Payload"))
            using(var zip=new ZipArchive(stream,ZipArchiveMode.Read)){
                foreach(var entry in zip.Entries) {
                    if(!Regex.IsMatch(entry.FullName,@"^(DokiShelf\.exe|(desktop|runtime)/[A-Za-z0-9_.-]+)$") ||
                        entry.Name=="."||entry.Name=="..")throw new InvalidDataException();
                    var path=Path.Combine(stage,entry.FullName);
                    Directory.CreateDirectory(Path.GetDirectoryName(path));
                    using(var input=entry.Open())
                    using(var output=new FileStream(path,FileMode.CreateNew,FileAccess.Write)) input.CopyTo(output);
                }
            }
            if(!Directory.Exists(runtime)){
                Directory.Move(Path.Combine(stage,"runtime"),runtime);added.Add("runtime");
            }
            if(!File.Exists(launcher)){
                File.Move(Path.Combine(stage,"DokiShelf.exe"),launcher);added.Add("DokiShelf.exe");
            }
            Directory.Move(Path.Combine(stage,"desktop"),Path.Combine(root,"desktop"));
        }catch{
            foreach(var name in added){
                try{
                    if(name=="runtime")Directory.Move(runtime,Path.Combine(stage,name));
                    else File.Move(launcher,Path.Combine(stage,name));
                }catch{}
            }
            throw;
        }finally{
            try{Directory.Delete(stage,true);}catch{}
        }
    }
    [STAThread] static int Main(string[] args) {
        bool test=args.Length==2&&args[0]=="--test-folder";
        try {
            if(test){Install(args[1]);return 0;}
            Application.EnableVisualStyles();
            using(var dialog=new FolderBrowserDialog()){
                dialog.Description=T("Fermez DokiShelf puis sélectionnez le dossier contenant app.py.",
                    "Close DokiShelf, then choose the folder containing app.py.");
                dialog.ShowNewFolderButton=false;
                if(dialog.ShowDialog()!=DialogResult.OK)return 0;
                if(MessageBox.Show(T("Ajouter la fenêtre Windows et les composants manquants dans ce dossier ?",
                    "Add the native window and missing components in this folder?")+"\n\n"+dialog.SelectedPath,
                    "DokiShelf",MessageBoxButtons.OKCancel,MessageBoxIcon.Question)!=DialogResult.OK)return 0;
                Install(dialog.SelectedPath);
            }
            MessageBox.Show(T("Installation terminée. Lancez DokiShelf.exe.","Setup complete. Launch DokiShelf.exe."),"DokiShelf");
            return 0;
        }catch(Exception e){
            if(!test)MessageBox.Show(e.Message,"DokiShelf",MessageBoxButtons.OK,MessageBoxIcon.Error);
            else Console.Error.WriteLine(e.Message);
            return 1;
        }
    }
}
