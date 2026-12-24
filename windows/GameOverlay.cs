using System;
using System.IO;
using System.Threading;
using System.Text.RegularExpressions;
using System.Drawing;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Windows.Forms;

// Only this container supports mixed-DPI hosting. Its native child matches
// the game so SetParent does not force a DPI reset in the game's process.
sealed class GamePanel : Panel {
    [DllImport("user32.dll")] static extern int SetThreadDpiHostingBehavior(int mode);
    protected override void CreateHandle(){
        int previous=-1;
        try{previous=SetThreadDpiHostingBehavior(1);}catch(EntryPointNotFoundException){}
        try {base.CreateHandle();}
        finally{if(previous>=0)SetThreadDpiHostingBehavior(previous);}
    }
}
// A separate nearly transparent HWND receives mouse input. Never forward a
// click on the small player to the running game or its in-game choices.
sealed class MiniSurface : Panel {
    [DllImport("user32.dll")] static extern bool SetLayeredWindowAttributes(IntPtr h,uint key,byte alpha,uint flags);
    public bool Ready { get; private set; }
    public MiniSurface(){Visible=false;TabStop=false;Cursor=Cursors.Hand;BackColor=Color.Black;}
    protected override CreateParams CreateParams{
        get{var p=base.CreateParams;p.ExStyle|=0x80000;return p;}
    }
    protected override void OnHandleCreated(EventArgs e){
        base.OnHandleCreated(e);
        Ready=SetLayeredWindowAttributes(Handle,0,1,2);
    }
    public static Rectangle Placement(string spec,Rectangle client){
        var a=spec.Split(',');
        if(a.Length!=6||client.Width<=0||client.Height<=0)return Rectangle.Empty;
        var n=new int[6];
        for(int i=0;i<6;i++)if(!int.TryParse(a[i],out n[i])||n[i]<0||n[i]>65535)return Rectangle.Empty;
        int x=n[0],y=n[1],w=n[2],h=n[3],vw=n[4],vh=n[5];
        if(vw<100||vh<100||w<80||h<45||x+w>vw+1||y+h>vh+1||
           w>vw*0.68||h>vh*0.62||x+w<vw/2||y+h<vh/2)return Rectangle.Empty;
        double sx=(double)client.Width/vw,sy=(double)client.Height/vh;
        if(Math.Abs(sx-sy)>.04*Math.Max(sx,sy))return Rectangle.Empty;
        return Rectangle.Intersect(client,new Rectangle(
            client.X+(int)Math.Round(x*sx),client.Y+(int)Math.Round(y*sy),
            (int)Math.Round(w*sx),(int)Math.Round(h*sy)));
    }
}
// A borrowed native child. The game still owns its process and renders itself.
sealed class GameOverlay {
    [StructLayout(LayoutKind.Sequential)] internal struct RECT { public int l,t,r,b; }
    [DllImport("user32.dll")] internal static extern bool GetWindowRect(IntPtr h,out RECT rect);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr h,out int pid);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr h);
    [DllImport("user32.dll")] static extern bool IsHungAppWindow(IntPtr h);
    [DllImport("user32.dll")] internal static extern int GetWindowLong(IntPtr h,int index);
    [DllImport("user32.dll")] static extern int SetWindowLong(IntPtr h,int index,int value);
    [DllImport("user32.dll")] internal static extern IntPtr GetWindowDpiAwarenessContext(IntPtr h);
    [DllImport("user32.dll")] internal static extern bool AreDpiAwarenessContextsEqual(IntPtr a,IntPtr b);
    [DllImport("user32.dll")] internal static extern IntPtr GetParent(IntPtr h);
    [DllImport("user32.dll")] static extern IntPtr SetParent(IntPtr h,IntPtr parent);
    [DllImport("user32.dll")] static extern IntPtr SetFocus(IntPtr h);
    [DllImport("user32.dll")] static extern bool SetWindowPos(IntPtr h,IntPtr after,int x,int y,int width,int height,uint flags);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern IntPtr CreateWindowEx(int ex,string cls,string text,int style,int x,int y,int w,int h,IntPtr parent,IntPtr menu,IntPtr module,IntPtr param);
    [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr h);
    [DllImport("user32.dll")] internal static extern IntPtr SetThreadDpiAwarenessContext(IntPtr context);
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr h,out RECT rect);
    IntPtr adapter;
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern bool PostMessage(IntPtr h,uint msg,IntPtr wparam,IntPtr lparam);
    const int Child=0x40000000, Caption=0x00C00000, Borders=unchecked((int)0x81CF0000);
    [StructLayout(LayoutKind.Sequential)] struct Placement {
        public int size,flags,show,minX,minY,maxX,maxY;
        public RECT normal;
    }
    Placement placement;
    bool maximized;
    [DllImport("user32.dll")] static extern bool GetWindowPlacement(IntPtr window,ref Placement data);
    [DllImport("user32.dll")] static extern bool SetWindowPlacement(IntPtr window,ref Placement data);
    [DllImport("user32.dll",CharSet=CharSet.Unicode)] static extern int GetClassName(IntPtr h,System.Text.StringBuilder name,int count);
    [DllImport("user32.dll")] static extern IntPtr GetWindow(IntPtr window,int cmd);
    delegate bool WindowVisitor(IntPtr h,IntPtr data);
    [DllImport("user32.dll")] static extern bool EnumThreadWindows(uint tid,WindowVisitor visitor,IntPtr data);
    static bool Candidate(IntPtr h,int pid,out bool sdl){
        sdl=false;int owner;RECT client;
        if(h==IntPtr.Zero||GetWindowThreadProcessId(h,out owner)==0||owner!=pid||
           GetParent(h)!=IntPtr.Zero||GetWindow(h,4)!=IntPtr.Zero||IsIconic(h)||
           !IsWindowVisible(h)||IsHungAppWindow(h)||!GetClientRect(h,out client)||
           client.r<240||client.b<135)return false;
        int style=GetWindowLong(h,-16),extra=GetWindowLong(h,-20);
        // No child, disabled window, palette, dialog, topmost or no-activate surface.
        if((style&0x48000000)!=0||(extra&0x08000089)!=0)return false;
        var name=new System.Text.StringBuilder(256);
        if(GetClassName(h,name,256)==0)return false;
        string type=name.ToString();
        if(type.StartsWith("#",StringComparison.Ordinal))return false;
        sdl=String.Equals(type,"SDL_app",StringComparison.OrdinalIgnoreCase)||
            String.Equals(type,"SDL2_app",StringComparison.OrdinalIgnoreCase)||
            String.Equals(type,"SDL3_app",StringComparison.OrdinalIgnoreCase)||
            String.Equals(type,"pygame",StringComparison.OrdinalIgnoreCase);
        // Unknown classes still require a normal, minimizable application window.
        return sdl||((style&Caption)==Caption&&(style&0xA0000)==0xA0000);
    }
    static IntPtr GameWindow(Process game){
        int pid=game.Id;
        IntPtr main=game.MainWindowHandle;
        bool sdl;
        if(Candidate(main,pid,out sdl)&&sdl)return main;
        IntPtr choice=IntPtr.Zero;long largest=0;
        // Only enumerate windows created by this exact verified process.
        WindowVisitor visitor=delegate(IntPtr h,IntPtr unused){
            bool known;RECT area;
            if(Candidate(h,pid,out known)&&known&&GetClientRect(h,out area)){
                long pixels=(long)area.r*area.b;
                if(pixels>largest){largest=pixels;choice=h;}
            }
            return true;
        };
        foreach(ProcessThread thread in game.Threads)
            using(thread)EnumThreadWindows((uint)thread.Id,visitor,IntPtr.Zero);
        if(choice!=IntPtr.Zero)return choice;
        return Candidate(main,pid,out sdl)?main:IntPtr.Zero;
    }
    public static bool Available(int pid,string root,long expected=0){
        if(pid<=0||String.IsNullOrEmpty(root)||pid==Process.GetCurrentProcess().Id)return false;
        try{
            string folder=Path.GetFullPath(root).TrimEnd('\\')+"\\";
            if(folder.Length<=3||folder.StartsWith(@"\\"))return false;
            using(var game=Process.GetProcessById(pid)){
                return (expected==0||game.StartTime.ToUniversalTime().Ticks==expected)&&
                    game.MainModule.FileName.StartsWith(folder,StringComparison.OrdinalIgnoreCase)&&GameWindow(game)!=IntPtr.Zero;
            }
        }catch{return false;}
    }
    public bool SameProcess(){
        if(!Active)return false;
        try{
            using(var game=Process.GetProcessById(Pid)){
                return !game.HasExited&&game.StartTime.ToUniversalTime().Ticks==processStart&&
                    game.MainModule.FileName.StartsWith(executableRoot,StringComparison.OrdinalIgnoreCase);
            }
        }catch{return false;}
    }
    public bool Recreate(Panel panel){
        if(Attached||SameWindow()||!SameProcess()||!Available(Pid,executableRoot,processStart))return false;
        return Attach(Pid,executableRoot,panel,modId,processStart);
    }
    const uint Frame=0x0074; // FRAMECHANGED | SHOWWINDOW | NOACTIVATE | NOZORDER
    IntPtr target,parent;
    RECT original;
    Size lastSize=Size.Empty;
    int style,extended;
    string modId,executableRoot;
    long processStart;
    public int Pid {get;private set;}
    public bool Unresponsive {get{return Attached && IsHungAppWindow(target);}}
    public bool Active {get{return target!=IntPtr.Zero;}}
    bool SameWindow(){
        int owner;
        return Active && GetWindowThreadProcessId(target,out owner)!=0 && owner==Pid;
    }
    public bool Attached {
        get{return SameWindow() && GetParent(target)==parent && (GetWindowLong(target,-16)&Child)!=0;}
    }
    void Forget(){
        lastSize=Size.Empty;
        target=parent=IntPtr.Zero;Pid=0;modId=executableRoot=null;processStart=0;
        if(adapter!=IntPtr.Zero){DestroyWindow(adapter);adapter=IntPtr.Zero;}
    }
    IntPtr MatchDpi(IntPtr h,IntPtr panel){
        var context=GetWindowDpiAwarenessContext(h);
        if(context==IntPtr.Zero)return IntPtr.Zero;
        if(AreDpiAwarenessContextsEqual(context,GetWindowDpiAwarenessContext(panel)))return panel;
        var previous=SetThreadDpiAwarenessContext(context);
        if(previous==IntPtr.Zero)return IntPtr.Zero;
        try{
            adapter=CreateWindowEx(0,"STATIC","",0x56000000,0,0,1,1,panel,IntPtr.Zero,IntPtr.Zero,IntPtr.Zero);
            if(adapter!=IntPtr.Zero&&AreDpiAwarenessContextsEqual(context,GetWindowDpiAwarenessContext(adapter)))return adapter;
            Forget();return IntPtr.Zero;
        }finally{SetThreadDpiAwarenessContext(previous);}
    }
    public bool Attach(int pid,string root,Panel panel,string id,long expected=0){
        if(!Detach())return false;
        try{
            if(String.IsNullOrEmpty(id)||pid<=0||pid==Process.GetCurrentProcess().Id||!Directory.Exists(root)||panel.IsDisposed)return false;
            string folder=Path.GetFullPath(root).TrimEnd('\\')+"\\";
            if(folder.Length<=3||folder.StartsWith(@"\\"))return false;
            using(var game=Process.GetProcessById(pid)){
                if(!game.MainModule.FileName.StartsWith(folder,StringComparison.OrdinalIgnoreCase))return false;
                long stamp=game.StartTime.ToUniversalTime().Ticks;
                if(expected!=0&&expected!=stamp)return false;
                var h=GameWindow(game);
                bool sdl;
                if(!Candidate(h,pid,out sdl)||!GetWindowRect(h,out original))return false;
                style=GetWindowLong(h,-16); extended=GetWindowLong(h,-20);
                maximized=IsZoomed(h);
                placement=new Placement{size=Marshal.SizeOf(typeof(Placement))};
                if(maximized&&!GetWindowPlacement(h,ref placement))return false;
                var container=MatchDpi(h,panel.Handle);
                if(container==IntPtr.Zero)return false;
                if(game.HasExited||!Candidate(h,pid,out sdl)){Forget();return false;}
                Pid=pid;target=h;parent=container;modId=id;executableRoot=folder;processStart=stamp;
                SetWindowLong(h,-16,(style&~Borders)|Child);
                SetWindowLong(h,-20,extended&~0x00040301);
                SetParent(h,container);
                if(!Attached || !Fit(panel.ClientSize)){Detach();return false;}
                return true;
            }
        }catch{Detach();return false;}
    }
    public bool Matches(string id,int pid,string root){
        if(!Attached||pid!=Pid||String.IsNullOrEmpty(id)||modId!=id||String.IsNullOrEmpty(root))return false;
        try{
            string folder=Path.GetFullPath(root).TrimEnd('\\')+"\\";
            if(!String.Equals(folder,executableRoot,StringComparison.OrdinalIgnoreCase))return false;
            using(var game=Process.GetProcessById(pid)){
                return !game.HasExited&&game.StartTime.ToUniversalTime().Ticks==processStart&&
                    game.MainModule.FileName.StartsWith(folder,StringComparison.OrdinalIgnoreCase)&&Attached;
            }
        }catch{return false;}
    }
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr window,IntPtr dc,uint flags);
    public bool Verified(int pid){return Matches(modId,pid,executableRoot);}
    public byte[] Capture(int pid,bool backdrop=false){
        if(!Attached||pid!=Pid)return null;
        var old=SetThreadDpiAwarenessContext(GetWindowDpiAwarenessContext(target));
        try{return CaptureFrame(pid,backdrop);}finally{if(old!=IntPtr.Zero)SetThreadDpiAwarenessContext(old);}
    }
    byte[] CaptureFrame(int pid,bool backdrop){
        var h=target;
        RECT rect;
        if(!Attached||pid!=Pid||IsHungAppWindow(h)||!GetClientRect(h,out rect)||
           rect.r<16||rect.b<16||(long)rect.r*rect.b>34000000)return null;
        using(var image=new Bitmap(rect.r,rect.b,System.Drawing.Imaging.PixelFormat.Format24bppRgb)){
            using(var g=Graphics.FromImage(image)){
                IntPtr dc=g.GetHdc();
                try{if(!PrintWindow(h,dc,3))return null;}finally{g.ReleaseHdc(dc);}
            }
            if(!Attached||target!=h||Pid!=pid)return null;
            bool nonempty=false;
            for(int y=1;y<rect.b&&!nonempty;y+=Math.Max(1,rect.b/30))
                for(int x=1;x<rect.r;x+=Math.Max(1,rect.r/30))
                    if(image.GetPixel(x,y).ToArgb()!=Color.Black.ToArgb()){nonempty=true;break;}
            if(!nonempty)return null;
            using(var bytes=new MemoryStream()){
                if(backdrop){
                    // Reduce to colour blocks and interpolate before encoding.
                    // Neither the full frame nor its PNG ever leaves this scope.
                    using(var sample=new Bitmap(36,20))
                    using(var blurred=new Bitmap(288,160)){
                        using(var g=Graphics.FromImage(sample)){
                            g.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBicubic;
                            g.DrawImage(image,0,0,sample.Width,sample.Height);
                        }
                        using(var g=Graphics.FromImage(blurred)){
                            g.InterpolationMode=System.Drawing.Drawing2D.InterpolationMode.HighQualityBilinear;
                            g.DrawImage(sample,0,0,blurred.Width,blurred.Height);
                        }
                        blurred.Save(bytes,System.Drawing.Imaging.ImageFormat.Png);
                    }
                }else image.Save(bytes,System.Drawing.Imaging.ImageFormat.Png);
                return bytes.ToArray();
            }
        }
    }
    public bool RequestClose(string id,int pid,string root){
        // Ask this particular child only. A refusal or a prompt belongs to the game.
        return Matches(id,pid,root)&&PostMessage(target,0x0010,IntPtr.Zero,IntPtr.Zero);
    }
    [DllImport("user32.dll")] static extern IntPtr GetFocus();
    [DllImport("user32.dll")] static extern IntPtr GetCapture();
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool IsChild(IntPtr parent,IntPtr child);
    [DllImport("user32.dll")] static extern bool IsWindowEnabled(IntPtr hwnd);
    [DllImport("user32.dll")] static extern bool ReleaseCapture();
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    readonly Func<IntPtr> foreground;
    public GameOverlay():this(GetForegroundWindow){}
    internal GameOverlay(Func<IntPtr> current){foreground=current;}
    public bool RestoreInput(IntPtr owner,Panel panel,Control browser){
        if(owner==IntPtr.Zero||foreground()!=owner||!panel.Visible||!panel.Enabled||
           !Attached||!IsChild(panel.Handle,target)||!IsWindowVisible(target)||
           !IsWindowEnabled(target)||IsHungAppWindow(target))return false;
        // Only release stale capture on the browser, never a game drag.
        var captured=GetCapture();
        if(captured!=IntPtr.Zero&&browser.IsHandleCreated&&
           (captured==browser.Handle||IsChild(browser.Handle,captured))&&
           GetAsyncKeyState(1)>=0&&GetAsyncKeyState(2)>=0&&GetAsyncKeyState(4)>=0)ReleaseCapture();
        var focused=GetFocus();
        if(focused==target||IsChild(target,focused))return true;
        if(foreground()!=owner||!Attached)return false;
        SetFocus(target);
        return GetFocus()==target;
    }
    public void Focus(){if(Attached&&!IsHungAppWindow(target))SetFocus(target);}
    public bool Fit(Size area){
        if(!Attached||IsHungAppWindow(target)||area.Width<=0||area.Height<=0)return false;
        if(area==lastSize)return true;
        if(!ResizeChild(area))return false;
        lastSize=area;
        return true;
    }
    bool ResizeChild(Size area){
        if(adapter==IntPtr.Zero)return SetWindowPos(target,IntPtr.Zero,0,0,area.Width,area.Height,Frame);
        if(!SetWindowPos(adapter,IntPtr.Zero,0,0,area.Width,area.Height,0x14))return false;
        var previous=SetThreadDpiAwarenessContext(GetWindowDpiAwarenessContext(adapter));
        if(previous==IntPtr.Zero)return false;
        try{
            RECT rect;
            return GetClientRect(adapter,out rect)&&SetWindowPos(target,IntPtr.Zero,0,0,rect.r,rect.b,Frame);
        }finally{SetThreadDpiAwarenessContext(previous);}
    }
    public bool Detach(){
        if(!SameWindow()){Forget();return true;}
        if(IsHungAppWindow(target))return false;
        if(GetParent(target)==parent)SetParent(target,IntPtr.Zero);
        if(!SameWindow()){Forget();return true;}
        if(GetParent(target)==parent)return false;
        SetWindowLong(target,-16,maximized?style&~0x01000000:style);
        SetWindowLong(target,-20,extended);
        if(!SetWindowPos(target,IntPtr.Zero,original.l,original.t,original.r-original.l,original.b-original.t,Frame) ||
            (GetWindowLong(target,-16)&Child)!=0)return false;
        if(maximized&&!SetWindowPlacement(target,ref placement))return false;
        Forget();
        return true;
    }
}


// Keep shell placement separate from the game's temporary monitor-sized frame.
sealed class GameScreen {
    readonly Form window;
    FormWindowState state;
    FormBorderStyle border;
    Rectangle normal;
    bool active;
    public bool Active {get{return active;}}
    bool preferFull=true, f11, cinema;
    // The cinema button borrows fullscreen. It must not change the player's
    // preferred game mode, nor undo an earlier or subsequent explicit F11.
    public void Cinema(bool enter){
        if(Switching||(enter?active:!cinema))return;
        Switching=true;
        try{
            if(enter)Enter();else Leave();
            cinema=enter;
        }finally{Switching=false;}
    }
    public bool Switching {get;private set;}
    public bool FullOnPlay {get{return cinema||preferFull;}}
    public void Resume(){
        if(FullOnPlay==active)return;
        Switching=true;
        try{if(FullOnPlay)Enter();else Leave();}
        finally{Switching=false;}
    }
    public void RestoreFrame(){
        cinema=false;
        preferFull=false;
        Resume();
    }
    public bool CheckF11(bool down){
        bool toggle=down&&!f11;
        f11=down;
        if(!toggle)return false;
        cinema=false;
        preferFull=!active;
        Resume();
        return true;
    }
    public GameScreen(Form form){window=form;}
    public void Enter(){
        var screen=Screen.FromHandle(window.Handle).Bounds;
        if(!active){
            state=window.WindowState;
            normal=state==FormWindowState.Normal?window.Bounds:window.RestoreBounds;
            border=window.FormBorderStyle;
            active=true;
        }
        window.SuspendLayout();
        try {
            window.WindowState=FormWindowState.Normal;
            window.FormBorderStyle=FormBorderStyle.None;
            window.Bounds=screen;
        }finally{window.ResumeLayout(true);}
    }
    public void Leave(){
        if(!active)return;
        window.SuspendLayout();
        try {
            window.WindowState=FormWindowState.Normal;
            window.FormBorderStyle=border;
            window.Bounds=normal;
            window.WindowState=state;
            active=false;
        }finally{window.ResumeLayout(true);}
    }
}

// One local AutoReset event for the currently attached session only.
// An already-queued callback cannot survive a detach or a session change.
sealed class ReturnSignal : IDisposable {
    EventWaitHandle current;
    RegisteredWaitHandle wait;
    string session;
    public void Listen(Control ui,string id,Action callback){
        if(current!=null&&session==id)return;
        Dispose();
        if(id==null||!Regex.IsMatch(id,@"\A[0-9A-Fa-f]{32}\z"))return;
        try{
            session=id;
            var signal=current=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\DokiShelf.Return."+id);
            wait=ThreadPool.RegisterWaitForSingleObject(signal,delegate(object state,bool timeout){
                try{
                    ui.BeginInvoke((Action)delegate{
                        if(current==signal&&session==id&&!ui.IsDisposed)callback();
                    });
                }catch(InvalidOperationException){}
            },null,Timeout.Infinite,false);
        }catch(Exception error){
            Dispose();
            Debug.WriteLine(error);
        }
    }
    public void Dispose(){
        session=null;
        if(wait!=null){wait.Unregister(null);wait=null;}
        if(current!=null){current.Dispose();current=null;}
    }
}

// Preserve WS_THICKFRAME, WS_SYSMENU and the normal taskbar identity, but
// assign the entire frame to the app. A narrow, empty client inset receives
// Windows resize hit tests around the child WebView and around embedded games.
class ShelfFrame : Form {
    [StructLayout(LayoutKind.Sequential)] struct FrameRect {
        public int left,top,right,bottom;
    }
    [DllImport("user32.dll")] static extern bool IsZoomed(IntPtr window);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr window);
    bool Framed {get{return FormBorderStyle!=FormBorderStyle.None;}}
    Rectangle? restoring;
    protected override void SetBoundsCore(int x,int y,int width,int height,BoundsSpecified specified){
        // WinForms normally adds the standard caption inset on restore. This
        // frame has no such inset, so keep the original outer dimensions.
        if(restoring.HasValue&&Framed){
            var original=restoring.Value;
            width=original.Width;height=original.Height;
        }
        base.SetBoundsCore(x,y,width,height,specified);
    }
    void Insets(){
        if(!IsHandleCreated)return;
        int inset=Framed&&WindowState==FormWindowState.Normal&&!IsZoomed(Handle)?Math.Max(4,(int)Math.Round(5.0*DeviceDpi/96)):0;
        if(Padding.Left!=inset)Padding=new Padding(inset);
    }
    protected override void OnHandleCreated(EventArgs e){base.OnHandleCreated(e);Insets();}
    protected override void OnResize(EventArgs e){Insets();base.OnResize(e);}
    protected override void OnStyleChanged(EventArgs e){base.OnStyleChanged(e);Insets();}
    protected override void WndProc(ref Message m){
        if(m.Msg==0x0047&&Framed&&!restoring.HasValue&&WindowState!=FormWindowState.Normal&&
           !IsZoomed(m.HWnd)&&!IsIconic(m.HWnd)){
            restoring=RestoreBounds;
            try{base.WndProc(ref m);}finally{restoring=null;}
            return;
        }
        if(m.Msg==0x0083&&Framed){ // WM_NCCALCSIZE
            // Windows maximizes the invisible resize border *outside* its
            // working area. Clip only the client area, not the outer window.
            if(m.LParam!=IntPtr.Zero&&IsZoomed(m.HWnd)){
                var rc=(FrameRect)Marshal.PtrToStructure(m.LParam,typeof(FrameRect));
                var area=Screen.FromRectangle(Rectangle.FromLTRB(rc.left,rc.top,rc.right,rc.bottom)).WorkingArea;
                rc.left=Math.Max(rc.left,area.Left);rc.top=Math.Max(rc.top,area.Top);
                rc.right=Math.Min(rc.right,area.Right);rc.bottom=Math.Min(rc.bottom,area.Bottom);
                if(rc.right>rc.left&&rc.bottom>rc.top)Marshal.StructureToPtr(rc,m.LParam,false);
            }
            m.Result=IntPtr.Zero;
            return;
        }
        if(m.Msg==0x0085&&Framed){m.Result=IntPtr.Zero;return;} // WM_NCPAINT
        if(m.Msg==0x0086&&Framed)m.LParam=new IntPtr(-1); // skip the native caption repaint
        if(m.Msg==0x0112&&!Framed){ // keep F11 pinned to its monitor
            int command=(int)m.WParam.ToInt64()&0xfff0;
            if(command==0xf010||command==0xf000||command==0xf030){m.Result=IntPtr.Zero;return;}
        }
        if(m.Msg==0x0084&&Framed){ // WM_NCHITTEST
            int packed=(int)m.LParam.ToInt64();
            var pos=PointToClient(new Point((short)packed,(short)(packed>>16)));
            int n=Padding.Left;
            bool left=pos.X<n,right=pos.X>=ClientSize.Width-n;
            bool top=pos.Y<n,bottom=pos.Y>=ClientSize.Height-n;
            int edge=top?(left?13:right?14:12):bottom?(left?16:right?17:15):left?10:right?11:1;
            m.Result=new IntPtr(n>0?edge:1);
            return;
        }
        base.WndProc(ref m);
    }
}


sealed class GameBindings {
    public Keys Library=Keys.F9, Shot=Keys.F12, Panel=Keys.Tab;
    string cached;
    static Keys Read(string k){
        switch(k){
            case "F6":return Keys.F6;
            case "F7":return Keys.F7;
            case "F8":return Keys.F8;
            case "F9":return Keys.F9;
            case "F10":return Keys.F10;
            case "F12":return Keys.F12;
            case "Shift+Tab":return Keys.Tab;
            default:return Keys.None;
        }
    }
    public void Set(string value){
        if(cached==value)return;
        cached=value;
        Library=Keys.F9;Shot=Keys.F12;Panel=Keys.Tab;
        var list=value.Split(',');
        if(list.Length!=3)return;
        Keys a=Read(list[0]),b=Read(list[1]),c=Read(list[2]);
        if(a==Keys.None||b==Keys.None||c==Keys.None||a==b||b==c||a==c)return;
        Library=a;Shot=b;Panel=c;
    }
}

sealed class HungWatch {
    int pid;
    long since;
    public int Alert {get;private set;}
    public bool Sample(int current,bool blocked,long now){
        int previous=Alert;
        if(!blocked||pid!=current||current<=0){
            Alert=0;since=now;pid=blocked?current:0;
        }else if(now-since>=8000)Alert=current;
        return previous!=Alert;
    }
}
