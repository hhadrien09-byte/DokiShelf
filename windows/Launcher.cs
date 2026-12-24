using System;
using System.IO;
using System.Diagnostics;
using System.Windows.Forms;
using System.Reflection;
[assembly:AssemblyTitle("DokiShelf")]
[assembly:AssemblyProduct("DokiShelf")]
[assembly:AssemblyVersion("4.6.0.14")]
[assembly:AssemblyInformationalVersion("4.6.0-beta.14")]
class Launcher {
    [STAThread] static int Main(string[] args) {
        try {
            string root = AppDomain.CurrentDomain.BaseDirectory;
            var psi = new ProcessStartInfo(Path.Combine(root, @"runtime\pythonw.exe"));
            psi.WorkingDirectory = root;
            psi.UseShellExecute = false;
            psi.Arguments = "-B app.py";
            for(int i=0;i<args.Length;i++){
                string opt = args[i];
                if(opt=="--silent" || opt=="--no-browser" || opt=="--browser") psi.Arguments += " "+opt;
                else if(opt=="--mod" && i+1<args.Length && System.Text.RegularExpressions.Regex.IsMatch(args[i+1],@"\A[0-9a-fA-F]{32}\z"))
                    psi.Arguments += " --mod "+args[++i];
                else if(opt=="--data" && i+1<args.Length) {
                    var path = Path.GetFullPath(args[++i]);
                    psi.Arguments += " --data \"" + Path.Combine(path,".") + "\"";
                } else if(opt=="--port" && i+1<args.Length) psi.Arguments += " --port "+UInt16.Parse(args[++i]);
                else throw new ArgumentException("Options: --silent, --mod, --data, --port, --no-browser, --browser");
            }
            Process.Start(psi);
            return 0;
        } catch(Exception e) {
            MessageBox.Show(e.Message, "DokiShelf",MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }
}
