using System;
using System.IO;
using System.Diagnostics;
using System.Reflection;
using System.Globalization;
using System.Windows.Forms;
using Microsoft.Win32;

[assembly: AssemblyTitle("DokiShelf Setup")]
[assembly: AssemblyProduct("DokiShelf")]
[assembly: AssemblyVersion("4.6.0.15")]
[assembly: AssemblyInformationalVersion("4.6.0-beta.15")]
class Setup {
    const string Title="DokiShelf 4.6 · Beta 15";
    static string T(string fr,string en){return CultureInfo.CurrentUICulture.TwoLetterISOLanguageName=="fr"?fr:en;}
    static bool WebView(){
        foreach(string root in new[]{@"HKEY_CURRENT_USER\SOFTWARE\",@"HKEY_LOCAL_MACHINE\SOFTWARE\WOW6432Node\"}){
            Version v;
            if(Version.TryParse(Registry.GetValue(root+@"Microsoft\EdgeUpdate\Clients\{F3017226-FE2A-4295-8BDF-00C3A9A7E4C5}","pv",null) as string,out v)&&v.Major>0)return true;
        }
        return false;
    }
    static string Extract(string dir,string name){
        string path=Path.Combine(dir,name);
        using(var src=Assembly.GetExecutingAssembly().GetManifestResourceStream(name))
        using(var dst=new FileStream(path,FileMode.CreateNew,FileAccess.Write))src.CopyTo(dst);
        return path;
    }
    static int Run(string file,string args){
        using(var p=Process.Start(new ProcessStartInfo(file,args){UseShellExecute=false,WorkingDirectory=Path.GetDirectoryName(file)})){
            p.WaitForExit();return p.ExitCode;
        }
    }
    static bool Ask(string text){
        return MessageBox.Show(text,Title,MessageBoxButtons.YesNo,MessageBoxIcon.Question)==DialogResult.Yes;
    }
    static void CheckExisting(string root){
        string manifest=Path.Combine(root,"update.json");
        string digest="";
        if(File.Exists(manifest)){
            using(var src=File.OpenRead(manifest))
            using(var hash=System.Security.Cryptography.SHA256.Create()){
                digest=BitConverter.ToString(hash.ComputeHash(src)).Replace("-","").ToLowerInvariant();
            }
        }
        // Only accept known prior builds and the current build of this edition.
        if(digest!="512add4961462531c76f9156d3cb5e261595693e5bf5ed285f67ae38dd51a750" && digest!="180097f11fff200b4827797de8eeddce9c46833da2c126b66cfb5248795cad14" && digest!="3fd4be9014521ffc82dc35e4b06353f50f08a13173bd3cb6160a0071db57906c" && digest!="89dbd6e0b4225d690bbc5d4cfed54dde08eec0edb1f24ff6372c87679be1353b")
            throw new IOException(T("Version ou édition différente. Installation annulée pour protéger ta bibliothèque.","Different version or edition. Setup stopped to protect your library."));
        string marker=Path.Combine(root,"Bibliotheque",".dokishelf-running.lock");
        if(File.Exists(marker)){
            try{using(var guard=File.Open(marker,FileMode.Open,FileAccess.ReadWrite,FileShare.None)){guard.Lock(0,1);guard.Unlock(0,1);}}
            catch(IOException){throw new IOException(T("Ferme DokiShelf et les jeux avant de continuer.","Close DokiShelf and all games before continuing."));}
        }
    }
    [STAThread] static int Main(string[] args){
        string temp=Path.Combine(Path.GetTempPath(),"DokiShelf-"+Guid.NewGuid().ToString("N"));
        try{
            string desk=Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            string root=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"Programs","DokiShelf");
            string target=Path.Combine(root,"DokiShelf.exe");
            string portable=Path.Combine(desk,"DokiShelf","DokiShelf.exe");
            string link=Path.Combine(desk,"DokiShelf.lnk");
            bool local=File.Exists(portable);
            bool needs=!WebView();
            if(args.Length==1&&args[0]=="--check"){
                Directory.CreateDirectory(temp);
                Extract(temp,"DokiShelf.msi");Extract(temp,"WebView2.exe");
                return (local?10:0)+(needs?1:0);
            }
            if(local){
                if(!File.Exists(link)&&Ask(T("DokiShelf est déjà sur le Bureau. Recréer son raccourci en conservant ta bibliothèque ?","DokiShelf is already on your desktop. Restore its shortcut and keep your library?"))){
                    dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                    dynamic shortcut=shell.CreateShortcut(link);
                    shortcut.TargetPath=portable;shortcut.WorkingDirectory=Path.GetDirectoryName(portable);
                    shortcut.Save();
                }else if(File.Exists(link))MessageBox.Show(T("DokiShelf et son raccourci sont déjà sur le Bureau. Utilise les mises à jour dans Paramètres pour garder ta bibliothèque.","DokiShelf and its shortcut are already on your desktop. Use updates in Settings to keep your library."),Title);
                return 0;
            }
            bool upgrade=File.Exists(target);
            if(upgrade)CheckExisting(root);
            if(File.Exists(link)){
                dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
                string existing=shell.CreateShortcut(link).TargetPath;
                if(!String.Equals(existing,target,StringComparison.OrdinalIgnoreCase))
                    throw new IOException(T("Le raccourci DokiShelf pointe vers un autre emplacement. Renomme-le avant de continuer.","The DokiShelf shortcut points elsewhere. Rename it before continuing."));
            }
            string question=upgrade
                ?T("Mettre à jour ou réparer DokiShelf ? Ferme les jeux et sauvegarde tes données avant de continuer.","Update or repair DokiShelf? Close games and back up your data before continuing.")
                :T("Installer DokiShelf pour ton compte Windows ?","Install DokiShelf for this Windows account?");
            if(!Ask(question+T("\n\nPython inclus. Raccourcis sur le Bureau et dans Démarrer. Les liens dokishelf:// ouvriront le launcher.\nJeu et mods à ajouter séparément.\nLes mises à jour utilisent GitHub Pages. Réglages dans Maintenance. Discord est facultatif.",
                "\n\nIncludes Python. Adds desktop and Start menu shortcuts. Opens dokishelf:// links.\nAdd games and mods separately.\nSigned updates use GitHub Pages by default. Change this in Maintenance. Discord is optional.")+
                (needs?T("\nWebView2 sera installé via Internet.","\nWebView2 will be installed via Internet."):"")+"\n\n"+root))return 0;
            Directory.CreateDirectory(temp);
            if(needs){
                int code=Run(Extract(temp,"WebView2.exe"),"/install");
                if(!WebView())throw new IOException(T("Installation de WebView2 incomplète. Vérifie ta connexion Internet.","WebView2 installation incomplete. Check your internet connection.")+" ("+code+")");
            }
            string msi=Extract(temp,"DokiShelf.msi");
            int result=Run(Path.Combine(Environment.SystemDirectory,"msiexec.exe"),"/i \""+msi+"\" /qb /norestart");
            if(result==1602)return result;
            if(result==3010){MessageBox.Show(T("Redémarre Windows pour terminer.","Restart Windows to finish."),Title);return result;}
            if(result!=0||!File.Exists(target)||!File.Exists(link))throw new IOException(T("Installation ou raccourci incomplet. Code Windows Installer ","Installation or shortcut incomplete. Windows Installer code ")+result);
            if(Ask(T("Installation terminée. Ouvrir DokiShelf ?","Installation complete. Open DokiShelf?")))Run(target,"");
            return 0;
        }catch(Exception e){MessageBox.Show(e.Message,Title,MessageBoxButtons.OK,MessageBoxIcon.Error);return 1;}
        finally{
            foreach(string name in new[]{"DokiShelf.msi","WebView2.exe"})try{File.Delete(Path.Combine(temp,name));}catch(IOException){}catch(UnauthorizedAccessException){}
            try{Directory.Delete(temp);}catch(IOException){}catch(UnauthorizedAccessException){}
        }
    }
}
