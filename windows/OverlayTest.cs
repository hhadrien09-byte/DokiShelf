using System;
using System.Drawing;
using System.Windows.Forms;
using System.Diagnostics;
using System.IO;
using System.Runtime.InteropServices;
sealed class FakeOutput : IGameOutput {
    public string Key{get;set;}
    public float Level{get;set;}
    public int owner;
    public bool released;
    public bool PrivateTo(int pid){return pid>0&&pid==owner;}
    public void Dispose(){released=true;}
}
class HostFixture : ShelfFrame {
    protected override bool ShowWithoutActivation {get{return true;}}
}
class Fake : Form {
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr GetFocus();
    protected override bool ShowWithoutActivation {get{return true;}}
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr GetSystemMenu(IntPtr h,bool reset);
    [System.Runtime.InteropServices.DllImport("user32.dll")] static extern IntPtr SendMessage(IntPtr h,int msg,IntPtr wp,IntPtr lp);
    static int Hit(Form window,int x,int y){
        var pt=window.PointToScreen(new Point(x,y));
        return SendMessage(window.Handle,0x84,IntPtr.Zero,new IntPtr((pt.Y<<16)|(pt.X&65535))).ToInt32();
    }
    delegate IntPtr Proc(IntPtr h,uint msg,IntPtr wp,IntPtr lp);
    [StructLayout(LayoutKind.Sequential,CharSet=CharSet.Unicode)]
    struct Kind {
        public uint style;public Proc fn;public int extra,window;
        public IntPtr module,icon,cursor,background;
        public string menu,name;
    }
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern ushort RegisterClass(ref Kind kind);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr DefWindowProc(IntPtr h,uint msg,IntPtr wp,IntPtr lp);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr CreateWindowEx(int ex,string cls,string text,int style,int x,int y,int w,int h,IntPtr parent,IntPtr menu,IntPtr module,IntPtr param);
    [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr h,uint key,byte alpha,uint flags);
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr h,int cmd);
    [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr h);
    static readonly Proc wndProc=DefWindowProc;
    static int SDLFixture(string path){
        var kind=new Kind{name="SDL_app",fn=wndProc,module=Marshal.GetHINSTANCE(typeof(Fake).Module)};
        if(RegisterClass(ref kind)==0)return 60;
        using(var dialog=new Fake{Text="Fake choice",ShowInTaskbar=true,Opacity=0,FormBorderStyle=FormBorderStyle.FixedDialog,MinimizeBox=false}){
            dialog.Show();
            int step=0;
            IntPtr h=IntPtr.Zero;
            var tick=new Timer{Interval=40};var time=Stopwatch.StartNew();
            tick.Tick+=delegate{
                if(time.ElapsedMilliseconds>18000||File.Exists(path+"-stop")){Application.ExitThread();return;}
                if(!File.Exists(path+"-"+step))return;
                if(h!=IntPtr.Zero)DestroyWindow(h);
                int style=step==0?unchecked((int)0x80000000):0x00CF0000;
                h=CreateWindowEx(0x80000,"SDL_app","DokiShelf SDL fixture",style,20,20,640,360,IntPtr.Zero,IntPtr.Zero,kind.module,IntPtr.Zero);
                SetLayeredWindowAttributes(h,0,0,2);
                ShowWindow(h,step==0?4:3);
                File.WriteAllText(path+"-done"+step,h.ToInt64().ToString());
                step++;
            };
            tick.Start();Application.Run();tick.Dispose();
            if(h!=IntPtr.Zero)DestroyWindow(h);
        }
        return 0;
    }
    static IntPtr Step(string path,int n){
        File.WriteAllText(path+"-"+n,"");
        for(int i=0;i<100;i++){
            Application.DoEvents();System.Threading.Thread.Sleep(35);
            if(File.Exists(path+"-done"+n))return new IntPtr(long.Parse(File.ReadAllText(path+"-done"+n)));
        }
        throw new TimeoutException("SDL fixture timeout");
    }
    static int TestSDL(string root,Panel panel){
        var dock=new GameOverlay();
        string path=Path.Combine(root,"fixture-"+Guid.NewGuid().ToString("N"));
        using(var game=Process.Start(Application.ExecutablePath,"--sdl "+Path.GetFileName(path))){
            try{
                game.WaitForInputIdle(6000);System.Threading.Thread.Sleep(130);
                if(GameOverlay.Available(game.Id,root))return 61;
                var h=Step(path,0);
                if(!GameOverlay.Available(game.Id,root)||!dock.Attach(game.Id,root,panel,"fixture"))return 62;
                if(GameOverlay.GetParent(h)==IntPtr.Zero||!dock.Attached)return 63;
                var replacement=Step(path,1);
                if(dock.Attached||!dock.SameProcess()||!dock.Recreate(panel)||!dock.Verified(game.Id))return 64;
                if(GameOverlay.GetParent(replacement)==IntPtr.Zero)return 65;
                if(!dock.Detach()||GameOverlay.GetParent(replacement)!=IntPtr.Zero||
                    (GameOverlay.GetWindowLong(replacement,-16)&0x01000000)==0)return 66;
                Console.WriteLine("SDL borderless, maximized, dialog exclusion and same-process recreation OK");
                return 0;
            }finally{
                dock.Detach();File.WriteAllText(path+"-stop","");game.WaitForExit(3000);
                foreach(var suffix in new[]{"-stop","-0","-1","-done0","-done1"})File.Delete(path+suffix);
            }
        }
    }
    [STAThread] static int Main(string[] args){
        var keys=new GameBindings();keys.Set("F6,F10,Shift+Tab");
        if(keys.Library!=Keys.F6||keys.Panel!=Keys.Tab||keys.Shot!=Keys.F10)return 92;
        foreach(var bad in new[]{"F7,F7,F12","F11,F9,F7","F6,F2",""})
        {keys.Set(bad);if(keys.Library!=Keys.F9||keys.Shot!=Keys.F12||keys.Panel!=Keys.Tab)return 93;}
        var watch=new HungWatch();
        if(watch.Sample(4,true,1)||watch.Sample(4,true,7999)||watch.Sample(8,true,8001)
            ||!watch.Sample(8,true,16001)||watch.Alert!=8||watch.Sample(8,true,16002)
            ||!watch.Sample(8,false,16003)||watch.Alert!=0)return 94;
        if(args.Length==2&&args[0]=="--sdl"){
            if(!System.Text.RegularExpressions.Regex.IsMatch(args[1],@"\Afixture-[0-9a-f]{32}\z"))return 67;
            return SDLFixture(Path.Combine(Path.GetDirectoryName(Application.ExecutablePath),args[1]));
        }
        if(args.Length==2&&args[0]=="--signal"){
            using(var target=System.Threading.EventWaitHandle.OpenExisting(@"Local\DokiShelf.Return."+args[1]))target.Set();
            return 0;
        }
        if(args.Length>0&&args[0]=="--fake"){
            GameOverlay.SetThreadDpiAwarenessContext(new IntPtr(int.Parse(args[1])));
            var fake=new Fake{Text="DokiShelf fixture",ShowInTaskbar=true,Opacity=0,Bounds=new Rectangle(50,50,520,380),StartPosition=FormStartPosition.Manual};
            bool decline=true;
            fake.FormClosing+=delegate(object sender,FormClosingEventArgs e){
                if(decline){decline=false;e.Cancel=true;fake.Text="Declined";}
            };
            var watchdog=new Timer{Interval=30000};
            watchdog.Tick+=delegate{decline=false;fake.Close();};
            watchdog.Start();
            Application.Run(fake);return 0;
        }
        var game=Process.Start(Application.ExecutablePath,"--fake "+args[0]);
        IntPtr foreground=IntPtr.Zero;
        var dock=new GameOverlay(()=>foreground);
        var host=new HostFixture{Opacity=0,ShowInTaskbar=false,Size=new Size(780,600)};
        var panel=new GamePanel{Dock=DockStyle.Fill};
        host.Controls.Add(panel);host.Show();
        try{
            if(host.ClientSize!=host.Size||GetSystemMenu(host.Handle,false)==IntPtr.Zero)return 40;
            if(Hit(host,1,1)!=13||Hit(host,host.Width-1,host.Height-1)!=17||Hit(host,10,10)!=1)return 41;
            SendMessage(host.Handle,0x00a3,new IntPtr(2),IntPtr.Zero);
            Application.DoEvents();
            Console.WriteLine("Max: "+host.WindowState+" "+host.RectangleToScreen(host.ClientRectangle)+" expected "+Screen.FromHandle(host.Handle).WorkingArea);
            if(host.WindowState!=FormWindowState.Maximized||host.RectangleToScreen(host.ClientRectangle)!=Screen.FromHandle(host.Handle).WorkingArea)return 42;
            SendMessage(host.Handle,0x00a3,new IntPtr(2),IntPtr.Zero);
            Application.DoEvents();
            if(host.WindowState!=FormWindowState.Normal)return 43;
            game.WaitForInputIdle(10000);
            for(int i=0;i<30&&game.MainWindowHandle==IntPtr.Zero;i++){System.Threading.Thread.Sleep(60);game.Refresh();}
            var window=game.MainWindowHandle;
            GameOverlay.RECT start,end;
            if(!GameOverlay.GetWindowRect(window,out start))return 8;
            var context=GameOverlay.GetWindowDpiAwarenessContext(window);
            if(!GameOverlay.AreDpiAwarenessContextsEqual(context,new IntPtr(int.Parse(args[0]))))return 9;
            var style=GameOverlay.GetWindowLong(window,-16);
            var ext=GameOverlay.GetWindowLong(window,-20);
            var root=Path.GetDirectoryName(Application.ExecutablePath);
            if(dock.Attach(game.Id,Path.Combine(root,"missing"),panel,"fixture"))return 1;
            if(!dock.Attach(game.Id,root,panel,"fixture"))return 2;
            var parent=GameOverlay.GetParent(window);
            byte[] shot=null;
            for(int i=0;i<10&&shot==null;i++){
                Application.DoEvents();System.Threading.Thread.Sleep(35);
                shot=dock.Capture(game.Id);
            }
            if(shot==null||shot.Length<8||shot[0]!=137||shot[1]!=80||dock.Capture(game.Id+1)!=null)return 44;
            if(!dock.Verified(game.Id)||dock.Verified(game.Id+1))return 50;
            var backdrop=dock.Capture(game.Id,true);
            if(backdrop==null||backdrop.Length>240000)return 51;
            using(var stream=new MemoryStream(backdrop))
            using(var bitmap=new Bitmap(stream))if(bitmap.Size!=new Size(288,160))return 52;
            if(!MiniSurface.Placement("",host.Bounds).IsEmpty||
               !MiniSurface.Placement("-20,400,320,180,780,600",host.Bounds).IsEmpty||
               !MiniSurface.Placement("120,50,680,550,780,600",host.Bounds).IsEmpty)return 53;
            using(var surface=new MiniSurface()){
                host.Controls.Add(surface);
                panel.Hide();panel.Dock=DockStyle.None;
                Rectangle area=MiniSurface.Placement("420,340,320,180,780,600",new Rectangle(0,0,1560,1200));
                if(area!=new Rectangle(840,680,640,360))return 54;
                area=MiniSurface.Placement("420,340,320,180,780,600",new Rectangle(0,0,780,600));
                panel.Bounds=surface.Bounds=area;
                if(!dock.Fit(panel.ClientSize))return 55;
                panel.Show();surface.Show();surface.BringToFront();Application.DoEvents();
                if(!surface.Ready||!surface.Visible||panel.Size!=new Size(320,180)||
                   !dock.Attached||GameOverlay.GetParent(window)!=parent)return 56;
                bool clicked=false;
                surface.MouseUp+=(s,e)=>{clicked=e.Button==MouseButtons.Left;};
                SendMessage(surface.Handle,0x201,new IntPtr(1),new IntPtr((10<<16)|10));
                SendMessage(surface.Handle,0x202,IntPtr.Zero,new IntPtr((10<<16)|10));
                if(!clicked)return 57;
                surface.Hide();panel.Hide();Application.DoEvents();
                panel.Dock=DockStyle.Fill;panel.Show();Application.DoEvents();
                if(!dock.Fit(panel.ClientSize)||!dock.Attached||GameOverlay.GetParent(window)!=parent)return 58;
            }
            Console.WriteLine("Miniature, input isolation, blurred preview and return OK");
            var original=new FakeOutput{Key="first",Level=.71352f,owner=game.Id};
            var edited=new FakeOutput{Key="second",Level=.83f,owner=game.Id};
            var other=new FakeOutput{Key="third",Level=.2f,owner=game.Id+1};
            var shared=new FakeOutput{Key="shared",Level=.8f,owner=0};
            var redirected=new FakeOutput{Key="fourth",Level=.6f,owner=game.Id};
            var explicitChange=new FakeOutput{Key="manual",Level=.4f,owner=game.Id};
            using(var levels=new QuietSessions()){
                if(levels.Lower(game.Id,other)||levels.Lower(game.Id,shared))return 70;
                if(!levels.Lower(game.Id,original)||!levels.Lower(game.Id,edited)||
                   !levels.Lower(game.Id,redirected)||!levels.Lower(game.Id,explicitChange))return 71;
                if(original.Level!=.71352f*.25f||levels.Lower(game.Id,original))return 72;
                edited.Level=.29f;redirected.owner=0;
                levels.Override(explicitChange.Key);
            }
            if(original.Level!=.71352f||!original.released||edited.Level!=.29f||!edited.released||
               other.Level!=.2f||shared.Level!=.8f||redirected.Level!=.15f||explicitChange.Level!=.1f)return 73;
            Console.WriteLine("Per-game audio, exact restoration, manual changes and shared sessions OK");
            if(GameAudio.Apply(0,50)||GameAudio.Apply(game.Id,101)||GameAudio.Apply(Int32.MaxValue,50))return 45;
            string testName="DokiShelf.Test."+Guid.NewGuid().ToString("N");
            using(var writer=new ShortcutSlot(testName))
            using(var reader=new ShortcutSlot(testName)){
                string testId=Guid.NewGuid().ToString("N");
                writer.Write(testId);
                if(reader.Take()!=testId||reader.Take()!=null||ShortcutSlot.Valid("../x"))return 46;
            }
            Console.WriteLine("Capture, volume guards and shortcut transfer OK");
            if((parent!=panel.Handle&&GameOverlay.GetParent(parent)!=panel.Handle)||!dock.Attached)return 3;
            if(!GameOverlay.AreDpiAwarenessContextsEqual(context,GameOverlay.GetWindowDpiAwarenessContext(window)))return 10;
            using(var listener=new ReturnSignal()){
                string sid=Guid.NewGuid().ToString("N");
                string name=@"Local\DokiShelf.Return."+sid;
                int received=0,thread=System.Threading.Thread.CurrentThread.ManagedThreadId;
                listener.Listen(host,sid,delegate{
                    if(thread==System.Threading.Thread.CurrentThread.ManagedThreadId&&dock.Attached)received++;
                });
                for(int n=1;n<=2;n++){
                    using(var sender=Process.Start(Application.ExecutablePath,"--signal "+sid)){
                        if(!sender.WaitForExit(10000)||sender.ExitCode!=0)return 36;
                    }
                    for(int i=0;i<100&&received!=n;i++){Application.DoEvents();System.Threading.Thread.Sleep(5);}
                    if(received!=n)return 37;
                }
                using(var stale=System.Threading.EventWaitHandle.OpenExisting(name))stale.Set();
                listener.Dispose();
                for(int i=0;i<20;i++){Application.DoEvents();System.Threading.Thread.Sleep(5);}
                if(received!=2)return 38;
                System.Threading.EventWaitHandle found;
                if(System.Threading.EventWaitHandle.TryOpenExisting(name,out found)){found.Dispose();return 39;}
            }
            var fullscreen=new GameScreen(host);
            var border=host.FormBorderStyle;
            var bounds=host.Bounds;
            foreach(var initial in new[]{FormWindowState.Normal,FormWindowState.Maximized}){
                host.WindowState=initial;Application.DoEvents();
                var expected=host.Bounds;Console.WriteLine("before "+initial+" "+host.Bounds+" restore "+host.RestoreBounds);
                bool preference=fullscreen.FullOnPlay;
                fullscreen.Cinema(true);fullscreen.Cinema(true);
                if(!fullscreen.Active||!dock.Attached)return 47;
                fullscreen.Cinema(false);fullscreen.Cinema(false);Application.DoEvents();
                if(fullscreen.Active||host.Bounds!=expected||fullscreen.FullOnPlay!=preference)return 48;
                if(!fullscreen.CheckF11(true)||!fullscreen.Active||fullscreen.CheckF11(true))return 23;
                fullscreen.Cinema(true);fullscreen.Cinema(false);
                if(!fullscreen.Active||!dock.Attached)return 49;
                fullscreen.CheckF11(false);
                if(!fullscreen.CheckF11(true)||fullscreen.Active)return 24;
                fullscreen.CheckF11(false);
                if(!fullscreen.CheckF11(true)||!fullscreen.Active)return 25;
                fullscreen.CheckF11(false);
                fullscreen.Enter();Application.DoEvents();
                if(host.FormBorderStyle!=FormBorderStyle.None||host.Bounds!=Screen.FromHandle(host.Handle).Bounds||
                   host.ClientSize!=host.Bounds.Size||!dock.Attached)return 11;
                dock.Focus();
                if(GetFocus()!=window)return 19;
                // Simulate foreground switch and a late browser focus change.
                using(var browser=new TextBox()){
                    foreground=IntPtr.Zero;
                    host.Controls.Add(browser);
                    Application.DoEvents();
                    browser.Focus();
                    if(dock.RestoreInput(host.Handle,panel,browser))return 101;
                    foreground=host.Handle;
                    if(GetFocus()!=browser.Handle)return 102;
                    for(int pass=0;pass<4;pass++){
                        browser.Focus();
                        if(!dock.RestoreInput(host.Handle,panel,browser)||GetFocus()!=window)return 103;
                        if(!dock.RestoreInput(host.Handle,panel,browser)||GetFocus()!=window)return 104;
                    }
                    panel.Hide();browser.Focus();
                    if(dock.RestoreInput(host.Handle,panel,browser)||GetFocus()!=browser.Handle)return 105;
                    panel.Show();panel.BringToFront();
                    if(!dock.RestoreInput(host.Handle,panel,browser)||GetFocus()!=window)return 106;
                    Console.WriteLine("PASS input recovery, late focus, hidden game and foreground guard");
                }
                if(!fullscreen.CheckF11(true)||fullscreen.Active||!dock.Attached||GameOverlay.GetParent(window)!=parent)return 15;
                dock.Fit(panel.ClientSize);dock.Focus();
                if(GetFocus()!=window)return 20;
                if(fullscreen.CheckF11(true)||fullscreen.CheckF11(false)||fullscreen.Active)return 16;
                int changes=0;
                EventHandler changed=delegate{changes++;};
                host.SizeChanged+=changed;
                panel.Hide();panel.Show();fullscreen.Resume();Application.DoEvents();
                host.SizeChanged-=changed;
                if(changes!=0)return 26;
                if(fullscreen.Active||host.Bounds!=expected||!dock.Attached||host.FormBorderStyle!=border)return 17;
                dock.Focus();
                if(GetFocus()!=window)return 21;
                if(!fullscreen.CheckF11(true)||!fullscreen.Active||GameOverlay.GetParent(window)!=parent)return 18;
                dock.Fit(panel.ClientSize);dock.Focus();
                if(GetFocus()!=window)return 22;
                fullscreen.CheckF11(false);
                changes=0;host.SizeChanged+=changed;
                panel.Hide();Application.DoEvents();
                if(!fullscreen.Active||changes!=0)return 27;
                panel.Show();fullscreen.Resume();Application.DoEvents();
                host.SizeChanged-=changed;
                if(!fullscreen.Active||changes!=0)return 28;
                panel.Hide();fullscreen.Leave();Application.DoEvents();
                if(host.FormBorderStyle!=border||host.WindowState!=initial||host.Bounds!=expected||!dock.Attached)return 12;
                fullscreen.Resume();panel.Show();Application.DoEvents();
                if(!dock.Attached||panel.ClientSize!=host.Bounds.Size)return 13;
                fullscreen.Leave();
                host.WindowState=FormWindowState.Normal;Application.DoEvents();
                Console.WriteLine("after "+initial+" "+host.Bounds+" expected "+bounds);if(host.Bounds!=bounds)return 14;
            }
            host.WindowState=FormWindowState.Minimized;Application.DoEvents();
            host.WindowState=FormWindowState.Normal;Application.DoEvents();
            panel.Hide();Application.DoEvents();
            if(!dock.Attached)return 4;
            panel.Show();Application.DoEvents();
            if(!dock.Fit(new Size(650,480))||!dock.Attached)return 5;
            if(!dock.Detach()||dock.Active||game.HasExited||GameOverlay.GetParent(window)!=IntPtr.Zero)return 6;
            if(!GameOverlay.GetWindowRect(window,out end)||!start.Equals(end)||
               style!=GameOverlay.GetWindowLong(window,-16)||ext!=GameOverlay.GetWindowLong(window,-20))return 7;
            if(dock.RequestClose("fixture",game.Id,root))return 29;
            if(!dock.Attach(game.Id,root,panel,"fixture"))return 30;
            if(dock.RequestClose("other",game.Id,root)||dock.RequestClose("fixture",game.Id+1,root)||
               dock.RequestClose("fixture",game.Id,Path.Combine(root,"other")))return 31;
            if(!dock.RequestClose("fixture",game.Id,root))return 32;
            for(int i=0;i<30;i++){Application.DoEvents();System.Threading.Thread.Sleep(10);}
            if(game.HasExited||!dock.Attached||!host.Visible)return 33;
            if(!dock.RequestClose("fixture",game.Id,root))return 34;
            for(int i=0;i<150&&!game.HasExited;i++){Application.DoEvents();System.Threading.Thread.Sleep(10);}
            if(!game.HasExited||dock.Attached||!host.Visible)return 35;
            if(args[0]=="-4"){
                int result=TestSDL(root,panel);if(result!=0)return result;
            }
            Console.WriteLine("AutoReset return event, UI thread and cleanup, F11, refusal and close OK");
            return 0;
        }finally{dock.Detach();host.Dispose();if(!game.HasExited){game.CloseMainWindow();game.WaitForExit(3000);}}
    }
}



