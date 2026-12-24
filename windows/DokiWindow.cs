using System;
using System.Diagnostics;
using System.Runtime.InteropServices;
using System.Drawing;
using System.IO;
using System.Collections.Generic;
using System.Reflection;
using System.Threading;
using System.Threading.Tasks;
using System.Windows.Forms;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly:AssemblyTitle("DokiShelf")]
[assembly:AssemblyProduct("DokiShelf")]
[assembly:AssemblyVersion("4.6.0.15")]
[assembly:AssemblyInformationalVersion("4.6.0-beta.15")]
sealed class DokiWindow : ShelfFrame {
    readonly Uri local;
    readonly bool probe;
    readonly WebView2 web = new WebView2();
    readonly NotifyIcon tray = new NotifyIcon();
    readonly System.Windows.Forms.Timer startup = new System.Windows.Forms.Timer();
    bool ready, exiting, hinted, dialogActive, failed, restart, retrying;
    static readonly HashSet<string> editCommands=new HashSet<string>(StringComparer.Ordinal){
        "undo","redo","cut","copy","paste","pasteAndMatchStyle","selectAll","delete"
    };
    void FilterMenu(object sender, CoreWebView2ContextMenuRequestedEventArgs e){
        var target=e.ContextMenuTarget;
        if(!target.IsEditable&&!target.HasSelection){e.Handled=true;return;}
        var items=e.MenuItems;
        for(int i=items.Count-1;i>=0;i--){
            if(items[i].Kind!=CoreWebView2ContextMenuItemKind.Command||!editCommands.Contains(items[i].Name))
                items.RemoveAt(i);
        }
        if(items.Count==0)e.Handled=true;
    }
    void ScriptDialog(object sender,CoreWebView2ScriptDialogOpeningEventArgs e){
        if(!IsLocal(e.Uri)||dialogActive||failed||exiting)return;
        var hold=e.GetDeferral();
        dialogActive=true;HideMini();
        BeginInvoke((Action)delegate{
            try{
                if(exiting||failed)return;
                bool input=e.Kind==CoreWebView2ScriptDialogKind.Prompt;
                bool alert=e.Kind==CoreWebView2ScriptDialogKind.Alert;
                using(var form=new Form()){
                    form.Text="DokiShelf";
                    form.Icon=Icon;
                    form.ShowInTaskbar=false;
                    form.StartPosition=FormStartPosition.CenterParent;
                    form.FormBorderStyle=FormBorderStyle.FixedDialog;
                    form.MinimizeBox=form.MaximizeBox=false;
                    form.Font=SystemFonts.MessageBoxFont;
                    form.AutoScaleMode=AutoScaleMode.Font;
                    int unit=form.Font.Height;
                    form.ClientSize=new Size(unit*31,unit*(input?13:11));
                    form.Padding=new Padding(unit);
                    var msg=new TextBox{ReadOnly=true,Multiline=true,BorderStyle=BorderStyle.None,
                        ScrollBars=ScrollBars.Vertical,Text=e.Message.Replace("\r\n","\n").Replace("\n","\r\n"),
                        Dock=DockStyle.Fill,TabStop=false};
                    var answer=new TextBox{Dock=DockStyle.Bottom,Text=input?e.DefaultText:""};
                    var row=new FlowLayoutPanel{Dock=DockStyle.Bottom,FlowDirection=FlowDirection.RightToLeft,
                        Height=unit*3,Padding=new Padding(0,unit,0,0)};
                    var ok=new Button{Text="OK",DialogResult=DialogResult.OK,AutoSize=true};
                    var cancel=new Button{Text=T("Annuler","Cancel"),DialogResult=DialogResult.Cancel,AutoSize=true};
                    form.Controls.Add(msg);
                    if(input)form.Controls.Add(answer);
                    form.Controls.Add(row);
                    if(!alert)row.Controls.Add(cancel);
                    row.Controls.Add(ok);
                    form.CancelButton=alert?ok:cancel;
                    form.AcceptButton=ok;
                    form.ActiveControl=input?(Control)answer:alert?ok:cancel;
                    if(probe){
                        form.Opacity=0;
                        if(e.Message!="doki-probe")return;
                        form.Shown+=delegate{
                            form.BeginInvoke((Action)delegate{
                                if(input&&answer.Text=="abc")answer.Text="xyz";
                                if(alert||input)ok.PerformClick();else cancel.PerformClick();
                            });
                        };
                    }
                    if(form.ShowDialog(this)==DialogResult.OK){
                        if(input)e.ResultText=answer.Text;
                        e.Accept();
                    }
                }
            }catch(Exception error){if(probe)Console.Error.WriteLine(error);}
            finally{dialogActive=false;try{hold.Complete();}catch{}}
        });
    }
    void OnFailure(){
        if(failed||exiting)return;
        failed=true;HideMini();
        if(!ready||probe){Stop();return;}
        monitor.Stop();shortcut.Stop();
        BeginInvoke((Action)delegate{
            if(exiting)return;
            restart=MessageBox.Show(this,T("La fenêtre de DokiShelf a cessé de fonctionner. Relancer la fenêtre ?",
                "The DokiShelf window stopped working. Restart it?"),"DokiShelf",
                MessageBoxButtons.RetryCancel,MessageBoxIcon.Warning)==DialogResult.Retry;
            Stop();
        });
    }
    bool quitPending, controls, stateQueued;
    async void RequestQuit(){
        if(quitPending||exiting||failed||dialogActive||!Enabled||!ready||probe)return;
        if(playing){Restore();return;}
        quitPending=true;
        try{
            Restore();
            string legacy="document.getElementById('quit-button')?.click()";
            await web.ExecuteScriptAsync("if(!document.querySelector('dialog[open],[aria-modal=true]:not([hidden])')){"+
                (controls?"window.quitDesktop36()":legacy)+"}");
        }catch(Exception error){Debug.WriteLine(error);}
        finally{quitPending=false;}
    }
    void WindowCommand(bool minimize){
        if(!ready||exiting||failed||dialogActive||!Enabled||playing||fullscreen.Switching)return;
        if(minimize)WindowState=FormWindowState.Minimized;
        else if(fullscreen.Active)fullscreen.RestoreFrame();
        else WindowState=WindowState==FormWindowState.Maximized?FormWindowState.Normal:FormWindowState.Maximized;
        NotifyState();
    }
    void NotifyState(){
        if(!ready||exiting||failed||stateQueued||IsDisposed)return;
        // Report the final state after WinForms finishes changing frame styles.
        stateQueued=true;
        BeginInvoke((Action)async delegate{
            stateQueued=false;
            if(exiting||failed||IsDisposed)return;
            bool maximized=fullscreen.Active||WindowState==FormWindowState.Maximized;
            try{await web.ExecuteScriptAsync("window.dokiMaximized36="+(maximized?"true":"false")+
                ";window.dispatchEvent(new Event('dokiWindowState36'));");}catch{}
        });
    }
    async void TrayAction(string action){
        if(exiting||failed||dialogActive||!Enabled||!ready||probe)return;
        Restore();
        if(playing)return;
        string js=
            action=="library"?"if(view!=='library')navigate('library')":"if(view!=='downloads')navigate('downloads')";
        try{await web.ExecuteScriptAsync("if(!document.querySelector('dialog[open],[aria-modal=true]:not([hidden])')){"+js+"}");}catch{}
    }
    readonly GameOverlay overlay=new GameOverlay();
    readonly GameScreen fullscreen;
    readonly ReturnSignal returnSignal=new ReturnSignal();
    readonly System.Windows.Forms.Timer shortcut=new System.Windows.Forms.Timer();
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern bool IsChild(IntPtr parent,IntPtr child);
    [DllImport("user32.dll")] static extern short GetAsyncKeyState(int key);
    bool held,tabHeld,shotHeld,capturing,silent;
    string shortcutId;
    readonly TransferProgress taskProgress=new TransferProgress();
    protected override bool ShowWithoutActivation {get{return probe||silent;}}
    static string Gallery(){
        string pictures=Environment.GetFolderPath(Environment.SpecialFolder.MyPictures);
        if(String.IsNullOrEmpty(pictures)||!Path.IsPathRooted(pictures))throw new IOException();
        var directory=Directory.CreateDirectory(Path.Combine(pictures,"DokiShelf"));
        if((directory.Attributes&FileAttributes.ReparsePoint)!=0)throw new IOException();
        return directory.FullName;
    }
    async void SaveScreenshot(){
        if(capturing||probe||exiting)return;
        capturing=true;
        string name="";
        try{
            int pid=overlay.Pid;
            if(overlay.Attached){
                var frame=Task.Run(()=>overlay.Capture(pid));
                if(await Task.WhenAny(frame,Task.Delay(3000))==frame&&frame.Result!=null&&frame.Result.Length<=48*1024*1024&&
                   overlay.Attached&&overlay.Pid==pid&&!exiting){
                    string file="DokiShelf-"+DateTime.Now.ToString("yyyyMMdd-HHmmss",System.Globalization.CultureInfo.InvariantCulture)+"-"+Guid.NewGuid().ToString("N")+".png";
                    using(var stream=new FileStream(Path.Combine(Gallery(),file),FileMode.CreateNew,FileAccess.Write))
                        stream.Write(frame.Result,0,frame.Result.Length);
                    name=file;
                }
            }
        }catch(Exception err){Debug.WriteLine(err);}
        finally{capturing=false;}
        if(exiting||IsDisposed)return;
        bool ok=name.Length>0;
        try{
            if(playing)tray.ShowBalloonTip(2000,"DokiShelf",ok?T("Capture enregistrée dans Images.","Screenshot saved to Pictures."):
                T("Capture impossible pour ce rendu.","This renderer cannot be captured."),ToolTipIcon.Info);
            await web.ExecuteScriptAsync("window.dispatchEvent(new CustomEvent('dokiShot40',{detail:{ok:"+
                (ok?"true":"false")+",name:'"+name+"'}}))");
        }catch{}
    }
    readonly AudioTransitions audio=new AudioTransitions();
    bool lowerWhenBrowsing;
    void SyncVolume(){
        int pid=lowerWhenBrowsing&&!playing&&!exiting&&overlay.Attached?overlay.Pid:0;
        audio.Change(pid,()=>overlay.Verified(pid));
    }
    async void SetVolume(int value){
        try{
            int pid=overlay.Pid;
            bool ok=overlay.Attached&&await audio.Manual(pid,value,()=>overlay.Verified(pid));
            if(!exiting)await web.ExecuteScriptAsync("window.dispatchEvent(new CustomEvent('dokiVolumeResult40',{detail:{ok:"+
                (ok?"true":"false")+",value:"+value+"}}))");
        }catch{}
    }
    async void DeliverShortcut(){
        if(!ready||dialogActive||playing||exiting||shortcutId==null||probe)return;
        string id=shortcutId;shortcutId=null;
        try{
            string result=await web.ExecuteScriptAsync("(()=>{if(!window.play40?.shortcut||typeof state==='undefined'||!Array.isArray(state.mods)||!state.data_path)return false;window.play40.shortcut('"+id+"');return true})()");
            if(result!="true"&&shortcutId==null)shortcutId=id;
        }catch{}
    }
    Game launchCandidate;
    string launchRequest="";
    long requestUntil, missingSince, nextCheck;
    const int AttachTimeout=90000;
    bool AutoAttach(Game game){
        if(overlay.Active&&overlay.Pid!=game.pid&&
            (launchRequest!=game.id||!GameOverlay.Available(game.pid,game.root)))return false;
        return SelectGame(game,false);
    }
    readonly GameBindings bindings=new GameBindings();
    readonly HungWatch watch=new HungWatch();
    bool Pressed(Keys key){
        return GetAsyncKeyState((int)key)<0&&(key!=Keys.Tab||GetAsyncKeyState((int)Keys.ShiftKey)<0);
    }
    async void WatchGame(){
        int previous=watch.Alert;
        if(!watch.Sample(overlay.Pid,overlay.Unresponsive,clock.ElapsedMilliseconds))return;
        int alert=watch.Alert;
        try{
            await web.ExecuteScriptAsync("window.dokiHung44="+alert+";window.dispatchEvent(new CustomEvent('dokiHang44',{detail:{pid:"+
                (alert>0?alert:previous)+",hung:"+(alert>0?"true":"false")+"}}));");
            if(exiting||IsDisposed)return;
            if(alert>0&&overlay.Pid==alert&&overlay.Unresponsive&&playing&&Visible&&WindowState!=FormWindowState.Minimized&&GetForegroundWindow()==Handle)
                Library();
            else if(alert==0&&playing)Align();
        }catch(Exception e){Debug.WriteLine(e);}
    }
    bool gameForeground;
    long restoreInputsUntil;
    long retryInputAt;
    void QueueInputRestore(){
        gameForeground=false;
        restoreInputsUntil=0;
        shortcut.Interval=16;
    }
    void RestoreInputAfterSwitch(IntPtr front){
        if(!playing||mini||openingPanel||dragSizing||fullscreen.Switching||
           front!=Handle||!stage.Visible||!overlay.Attached){
            gameForeground=false;
            return;
        }
        long now=clock.ElapsedMilliseconds;
        if(!gameForeground){
            gameForeground=true;
            restoreInputsUntil=now+800;
            retryInputAt=now;
        }
        if(now>restoreInputsUntil||now<retryInputAt)return;
        // Let Alt+Tab and WinForms activation finish. WebView2 can briefly
        // take focus back after the host's Activated event.
        if(GetAsyncKeyState((int)Keys.Menu)<0)return;
        retryInputAt=now+65;
        overlay.RestoreInput(Handle,stage,web);
    }
    void CheckShortcut(){
        // Idle background windows need no 60 Hz keyboard polling. Keep the
        // short cadence for native gameplay, initial attachment and F11.
        bool background=!Visible||WindowState==FormWindowState.Minimized||!ContainsFocus;
        int cadence=launchCandidate!=null?16:playing?(GetForegroundWindow()==Handle?16:100):background?240:48;
        if(shortcut.Interval!=cadence)shortcut.Interval=cadence;
        if(!ready||probe||exiting||dialogActive||failed||!Enabled||!Visible||WindowState==FormWindowState.Minimized)return;
        // For a brief launch burst, retry just the PID from the latest
        // authenticated snapshot without re-reading the whole web page.
        // Never hide the independent window before attachment succeeds.
        if(launchCandidate!=null){
            Game pending=launchCandidate;
            if(clock.ElapsedMilliseconds>=burstUntil)launchCandidate=null;
            else if(!reading&&AutoAttach(pending)){launchCandidate=null;return;}
        }
        // Do not wait for the slow catalogue timer once the child is gone.
        if((playing||mini)&&overlay.Active&&!overlay.Attached&&!reading&&clock.ElapsedMilliseconds>=nextCheck){UpdateGames();return;}
        var front=GetForegroundWindow();
        RestoreInputAfterSwitch(front);
        if(front!=Handle&&!IsChild(Handle,front))return;
        bool tab=playing&&Pressed(bindings.Panel);
        bool shot=playing&&Pressed(bindings.Shot);
        bool open=playing&&tab&&!tabHeld;
        bool capture=playing&&shot&&!shotHeld;
        tabHeld=tab;shotHeld=shot;
        if(open){OpenPanel();return;}
        if(capture)SaveScreenshot();
        bool down=playing&&Pressed(bindings.Library);
        if(down&&!held)Library();
        else if(fullscreen.CheckF11(GetAsyncKeyState((int)Keys.F11)<0)){
            NotifyState();
            if(playing){Align();overlay.Focus();}
            else web.Focus();
        }
        held=down;
    }
    readonly System.Windows.Forms.Timer monitor=new System.Windows.Forms.Timer();
    readonly Panel stage=new GamePanel{Dock=DockStyle.Fill,Visible=false,BackColor=Color.Black};
    readonly Dictionary<string,string> returns=new Dictionary<string,string>();
    readonly Dictionary<int,long> deadlines=new Dictionary<int,long>();
    readonly Stopwatch clock=Stopwatch.StartNew();
    const int NormalInterval=550, FastInterval=100, BurstInterval=45;
    long burstUntil;
    bool wakePending;
    void WakeMonitor(){
        if(exiting||IsDisposed)return;
        if(reading){wakePending=true;return;}
        UpdateGames();
    }
    bool reading,playing,dragSizing;
    readonly MiniSurface surface=new MiniSurface();
    bool mini,openingPanel;
    int stillEpoch;
    Task<byte[]> pendingStill;
    bool LocalPage(){
        return !exiting&&!failed&&!IsDisposed&&web.CoreWebView2!=null&&web.CoreWebView2.Source==local.AbsoluteUri;
    }
    void HideMini(){
        if(!mini)return;
        mini=false;
        surface.Hide();
        stage.Hide();
    }
    void PositionMini(string spec){
        if(playing||!overlay.Attached||exiting||failed||openingPanel||dialogActive||!Enabled||
           dragSizing||fullscreen.Switching||!Visible||WindowState==FormWindowState.Minimized){
            HideMini();return;
        }
        Rectangle area=MiniSurface.Placement(spec,web.Bounds);
        if(area.IsEmpty){HideMini();return;}
        if(mini&&area==stage.Bounds)return;
        if(surface.Handle==IntPtr.Zero||!surface.Ready){HideMini();return;}
        if(!mini||area.Size!=stage.Size){
            HideMini();
            stage.Dock=DockStyle.None;
            stage.Bounds=area;
            if(!overlay.Fit(area.Size))return;
        }else stage.Bounds=area;
        surface.Bounds=area;
        mini=true;
        stage.BringToFront();surface.BringToFront();
        surface.Show();stage.Show();
    }
    async void ClickMini(){
        if(!mini||playing||dialogActive||exiting||!overlay.Attached)return;
        int pid=overlay.Pid;
        try{
            if(!LocalPage()||!overlay.Verified(pid))return;
            await web.ExecuteScriptAsync(@"(()=>{
                if(!window.dokiMini42||!window.dokiRect42||document.querySelector('dialog[open]'))return;
                const m=state.mods.find(m=>m.running&&m.game_pid==="+pid+@");
                if(m&&window.dokiPid40===m.game_pid){
                    if(typeof resume316==='function')resume316(m.id);else window.dokiResume=m.id;
                }
            })()");
            WakeMonitor();
        }catch{}
    }
    async void OpenPanel(){
        if(openingPanel||!playing||!overlay.Attached||exiting||failed)return;
        int pid=overlay.Pid, epoch=++stillEpoch;
        openingPanel=true;
        try{
            if(!LocalPage()||!overlay.Verified(pid))return;
            Task<byte[]> capture=null;
            if(pendingStill==null||pendingStill.IsCompleted){
                capture=pendingStill=Task.Run(()=>{try{return overlay.Verified(pid)?overlay.Capture(pid,true):null;}catch{return null;}});
            }
            // Prepare the existing page behind the child; no navigation or
            // scroll reset. The original process remains attached throughout.
            await web.ExecuteScriptAsync("window.play40?.overlay?.("+pid+");void 0");
            bool immediate=capture!=null&&await Task.WhenAny(capture,Task.Delay(32))==capture;
            if(immediate)await SendBackdrop(capture.Result,pid,epoch);
            if(epoch!=stillEpoch||!playing||exiting||!overlay.Attached)return;
            ShowWeb();
            WakeMonitor();
            if(capture!=null&&!immediate&&await Task.WhenAny(capture,Task.Delay(600))==capture)
                await SendBackdrop(capture.Result,pid,epoch);
        }catch(Exception err){Debug.WriteLine(err);}
        finally{if(pendingStill!=null&&pendingStill.IsCompleted)pendingStill=null;openingPanel=false;}
    }
    async Task SendBackdrop(byte[] data,int pid,int epoch){
        if(data==null||data.Length>240000||epoch!=stillEpoch||!LocalPage()||!overlay.Verified(pid))return;
        await web.ExecuteScriptAsync("if(window.dokiPid40==="+pid+
            "&&document.querySelector('dialog[open] #overlay40'))document.documentElement.style.setProperty('--doki-still42','url(data:image/png;base64,"+
            Convert.ToBase64String(data)+")');");
    }

    sealed class Game {
        public int pid;
        public bool embed;
        public string id,root,title,signal,session;
    }
    async void ReportGame(){
        SyncVolume();
        if(!ready||failed||exiting||probe||IsDisposed)return;
        int pid=overlay.Attached?overlay.Pid:0;
        try{
            await web.ExecuteScriptAsync("window.dokiPid40="+pid+";window.dokiInGame40="+
                (pid>0&&playing?"true":"false")+";window.dispatchEvent(new Event('dokiGameState40'));");
        }catch{}
    }
    void ShowWeb(){
        gameForeground=false;
        playing=false;
        // The WebView stays rendered behind the game. Do not touch the frame
        // or the child size during library / game / game-exit transitions.
        HideMini();web.Show();web.BringToFront();
        stage.Hide();ReportGame();
        if(!exiting&&!IsDisposed)web.Focus();

    }
    async void Library(){
        stillEpoch++;
        ShowWeb();
        Restore();
        try{await web.ExecuteScriptAsync("if(view!=='library')navigate('library');");}catch{}
        UpdateGames();
    }
    bool Release(){
        stillEpoch++;HideMini();
        launchCandidate=null;missingSince=nextCheck=0;
        if(!overlay.Detach())return false;
        SyncVolume();
        returnSignal.Dispose();
        if(!failed)ShowWeb();
        return true;
    }
    void Align(){
        if(!playing||fullscreen.Switching||dragSizing||!overlay.Attached||WindowState==FormWindowState.Minimized||!Visible)return;
        overlay.Fit(stage.ClientSize);
    }
    void Resume(){
        if(!overlay.Attached)return;
        playing=false;
        stillEpoch++;
        // Keep the existing child visible during a mini-to-game transition.
        // Resize it once at the final DPI instead of hiding and re-showing SDL.
        if(mini){mini=false;surface.Hide();}
        audio.Change(0,null);
        fullscreen.Resume();NotifyState();
        if(stage.Dock!=DockStyle.Fill)stage.Dock=DockStyle.Fill;
        if(stage.Bounds!=DisplayRectangle)stage.Bounds=DisplayRectangle;
        overlay.Fit(stage.ClientSize);
        stage.BringToFront();
        if(!stage.Visible)stage.Show();
        playing=true;QueueInputRestore();ReportGame();
        Activate();overlay.Focus();
        held=false;shortcut.Start();
    }
    bool SelectGame(Game game,bool explain){
        if(overlay.Active&&overlay.Pid==game.pid&&!overlay.Matches(game.id,game.pid,game.root))return false;
        if(overlay.Active&&overlay.Pid!=game.pid&&(!GameOverlay.Available(game.pid,game.root)||!Release()))return false;
        if(!overlay.Active)stage.Size=fullscreen.FullOnPlay?Screen.FromHandle(Handle).Bounds.Size:DisplayRectangle.Size;
        if(!overlay.Attached&&!overlay.Attach(game.pid,game.root,stage,game.id)){
            if(explain)MessageBox.Show(this,T("Intégration indisponible. Vérifiez le mode fenêtré et la compatibilité DPI. Le jeu reste indépendant.","Embedding unavailable. Check windowed mode and DPI compatibility. The game stays separate."),"DokiShelf");
            return false;
        }
        returnSignal.Listen(this,game.session,delegate {
            if(playing&&!exiting&&overlay.Attached&&overlay.Pid==game.pid)Library();
        });
        deadlines[game.pid]=-1;
        launchRequest="";launchCandidate=null;
        burstUntil=0;
        monitor.Interval=NormalInterval;
        Resume();
        return true;
    }
    async void UpdateGames(){
        if(!ready||reading||exiting||probe||dialogActive||failed||!Enabled)return;
        WatchGame();
        DeliverShortcut();
        reading=true;
        try{
            if(overlay.Active&&!overlay.Attached){
                int ended=overlay.Pid;
                bool alive=overlay.SameProcess();
                if(alive){
                    if(missingSince==0)missingSince=clock.ElapsedMilliseconds;
                    long gap=clock.ElapsedMilliseconds-missingSince;
                    nextCheck=clock.ElapsedMilliseconds+80;
                    if(overlay.Recreate(stage)){
                        if(playing){stage.Show();Align();overlay.Focus();}
                        missingSince=nextCheck=0;
                        ReportGame();
                    }else if(overlay.Active&&gap<6000){
                        // Render device resets can recreate the SDL HWND. Keep
                        // the original PID/start time and session for a retry.
                        if(gap>400&&(playing||mini))ShowWeb();
                        monitor.Interval=100;
                        return;
                    }
                }
                if(!overlay.Attached&&Release()&&!alive)
                    await web.ExecuteScriptAsync("window.dokiEnded316="+ended);
            }
            string list=await web.ExecuteScriptAsync(@"(()=>{
                if(typeof syncPanel314==='function')syncPanel314();
                const close=window.dokiClose316||'';
                const resume=window.dokiResume||'';
                const rows=state.mods.filter(m=>m.running||m.game_return).map(m=>[
                  m.id,m.running?m.game_pid:0,m.game_root,m.title,m.game_embed===true?1:0,m.game_return,m.game_session
                ].map(x=>encodeURIComponent(x||'')).join(':'));
                if(close)window.dokiClose316='';
                if(resume)window.dokiResume='';
                const fast=Number(window.dokiLaunching316||0)>Date.now();
                const transfers=(state.downloads||[]).filter(r=>['downloading','importing','queued'].includes(r.status));
                const progress=!transfers.length?-2:transfers.some(r=>!(r.total>0)||r.status==='importing')?-1:
                  Math.round(10000*transfers.reduce((n,r)=>n+Number(r.bytes||0),0)/transfers.reduce((n,r)=>n+Number(r.total),0));
                const volume=Number.isInteger(window.dokiVolume40)?window.dokiVolume40:'';
                const capture=window.dokiCapture40===true;
                if(volume!=='')window.dokiVolume40=null;
                if(capture)window.dokiCapture40=false;
                const rect=window.dokiMini42===true&&window.dokiRect42;
                const mini=rect&&!window.dokiInGame40&&!document.hidden&&!document.querySelector('dialog[open],[aria-modal=true]:not([hidden])')
                    ?[rect.x,rect.y,rect.width,rect.height,innerWidth,innerHeight].map(Number).map(Math.round).join(','):'';
                const keys=window.dokiKeys44||{};
                const mapping=[keys.library,keys.shot,keys.panel].map(x=>typeof x==='string'&&/^(F[6-9]|F10|F12|Shift[+]Tab)$/.test(x)?x:'').join(',');
                const target=window.dokiLaunchId42||'';
                if(target)window.dokiLaunchId42='';
                return [fast?'1':'0',encodeURIComponent(resume),encodeURIComponent(close),progress,volume,capture?1:0,mini,encodeURIComponent(target),window.dokiDuck43===true?1:0,Number(window.dokiPid40)||0,mapping,...rows].join('|');
            })()");
            if(exiting||IsDisposed||list=="null")return;
            string value=list.Trim('"');
            string[] parts=value.Split('|');
            if(parts.Length<11)return;
            bindings.Set(parts[10]);
            bool nextDuck=parts[8]=="1";
            if(nextDuck!=lowerWhenBrowsing||(nextDuck&&!playing)){
                lowerWhenBrowsing=nextDuck;
                SyncVolume();
            }
            if(parts[7].Length>0){
                launchRequest=Uri.UnescapeDataString(parts[7]);
                requestUntil=clock.ElapsedMilliseconds+AttachTimeout;
                burstUntil=clock.ElapsedMilliseconds+3000;
            }
            if(clock.ElapsedMilliseconds>=requestUntil)launchRequest="";
            int progress,volume,volumePid;
            if(Int32.TryParse(parts[3],out progress))taskProgress.Update(Handle,progress);
            if(Int32.TryParse(parts[4],out volume)&&volume>=0&&volume<=100&&Int32.TryParse(parts[9],out volumePid)&&volumePid==overlay.Pid)SetVolume(volume);
            if(parts[5]=="1")SaveScreenshot();
            int pace=NormalInterval;
            if(clock.ElapsedMilliseconds<burstUntil)pace=BurstInterval;
            else if(launchRequest.Length>0)pace=200;
            else if(!overlay.Active&&parts[0]=="1")pace=FastInterval;
            else if(!overlay.Active&&(!Visible||WindowState==FormWindowState.Minimized))pace=1800;
            else if(!overlay.Active&&progress==-2)pace=900;
            else if(playing&&progress==-2)pace=900;
            // Miniature layout and dialog changes already issue a sync request.
            if(monitor.Interval!=pace)monitor.Interval=pace;
            string wanted=Uri.UnescapeDataString(parts[1]);
            string closeId=Uri.UnescapeDataString(parts[2]);
            var rows=new List<Game>();
            bool back=false;
            for(int i=11;i<parts.Length;i++){
                var fields=parts[i].Split(':');
                if(fields.Length!=7)continue;
                int pid;Int32.TryParse(fields[1],out pid);
                Game row=new Game{id=Uri.UnescapeDataString(fields[0]),pid=pid,root=Uri.UnescapeDataString(fields[2]),
                    title=Uri.UnescapeDataString(fields[3]),embed=fields[4]=="1",signal=fields[5],session=fields[6]};
                rows.Add(row);
                string seen;
                if(row.signal.Length>0&&(!returns.TryGetValue(row.id,out seen)||seen!=row.signal)){
                    returns[row.id]=row.signal;back=true;
                    if(pid>0)deadlines[pid]=-1;
                }
            }
            if(!playing&&closeId.Length==0&&wanted.Length==0&&!back)PositionMini(parts[6]);
            launchCandidate=null;
            // A session can end a few frames before SDL destroys its HWND.
            // Restoring that window prematurely flashes it over the library.
            // Wait for the HWND to go away. Explicit close/switch still detaches.
            if(closeId.Length>0||wanted.Length>0||back)launchRequest="";
            if(closeId.Length>0){
                Game chosen=rows.Find(g=>g.id==closeId&&g.pid>0);
                bool verified=chosen!=null&&overlay.Matches(chosen.id,chosen.pid,chosen.root);
                if(verified){
                    Restore();Resume();
                    verified=overlay.RequestClose(chosen.id,chosen.pid,chosen.root);
                }
                if(!verified)MessageBox.Show(this,T(
                    "Impossible de vérifier la fenêtre intégrée de ce jeu. Fermez-le depuis son propre menu. Aucune fermeture demandée.",
                    "Could not verify the embedded game window. Quit from the game menu. No close request was sent."),"DokiShelf",
                    MessageBoxButtons.OK,MessageBoxIcon.Information);
            }
            else if(back)Library();
            else if(wanted.Length>0){
                Game chosen=rows.Find(g=>g.id==wanted&&g.pid>0);
                if(chosen!=null){Restore();SelectGame(chosen,true);}
            }else if((!overlay.Active||launchRequest.Length>0)&&Visible&&WindowState!=FormWindowState.Minimized){
                foreach(var game in rows){
                    if(launchRequest.Length>0&&game.id!=launchRequest)continue;
                    if(!game.embed||game.pid<=0||game.root.Length==0||game.signal.Length>0)continue;
                    long until;
                    if(launchRequest.Length>0)deadlines[game.pid]=until=requestUntil;
                    else if(!deadlines.TryGetValue(game.pid,out until))
                        deadlines[game.pid]=until=clock.ElapsedMilliseconds+AttachTimeout;
                    if(until<0)continue;
                    if(clock.ElapsedMilliseconds<burstUntil)launchCandidate=game;
                    if(!AutoAttach(game)&&clock.ElapsedMilliseconds>=until){
                        launchCandidate=null;
                        deadlines[game.pid]=-1;
                        tray.ShowBalloonTip(3500,"DokiShelf",T("Fenêtre incompatible. Le jeu reste séparé.","Incompatible window. The game stays separate."),ToolTipIcon.Info);
                    }
                    break;
                }
            }

        }catch(Exception err){Debug.WriteLine(err);}finally{
            reading=false;
            if(wakePending&&!exiting&&!IsDisposed){
                wakePending=false;
                BeginInvoke((Action)WakeMonitor);
            }
        }
    }
    readonly string geometry=Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"DokiShelf","window.txt");
    void LoadBounds(){
        if(probe)return;
        try{
            var fields=File.ReadAllText(geometry).Split(',');
            if(fields.Length!=5)return;
            var rect=new Rectangle(int.Parse(fields[0]),int.Parse(fields[1]),int.Parse(fields[2]),int.Parse(fields[3]));
            if(rect.Width<MinimumSize.Width||rect.Height<MinimumSize.Height)return;
            foreach(var screen in Screen.AllScreens) {
                if(!screen.WorkingArea.Contains(rect))continue;
                StartPosition=FormStartPosition.Manual;
                Bounds=rect;
                if(fields[4]=="1")WindowState=FormWindowState.Maximized;
                return;
            }
        }catch{}
    }
    void SaveBounds(){
        if(probe||!ready||fullscreen.Active)return;
        try {
            var rect=WindowState==FormWindowState.Normal?Bounds:RestoreBounds;
            File.WriteAllText(geometry,String.Join(",",rect.X,rect.Y,rect.Width,rect.Height,WindowState==FormWindowState.Maximized?1:0));
        }catch{}
    }
    bool fr = System.Globalization.CultureInfo.CurrentUICulture.TwoLetterISOLanguageName=="fr";
    string T(string f,string e) {return fr?f:e;}
    static void Signal() { Console.WriteLine("READY"); Console.Out.Flush(); }
    void Stop() {
        if (exiting) return;
        exiting=true;
        BeginInvoke((Action)Close);
    }
    void Restore() {
        if(exiting||probe) return;
        if(silent){silent=false;ShowInTaskbar=true;Opacity=1;}
        Show();
        if(WindowState==FormWindowState.Minimized) WindowState=FormWindowState.Normal;
        Activate();
        if(playing)overlay.Focus();else web.Focus();
    }
    bool IsLocal(string uri) {
        Uri u;
        return Uri.TryCreate(uri,UriKind.Absolute,out u) && u.GetLeftPart(UriPartial.Authority)==local.GetLeftPart(UriPartial.Authority);
    }
    void External(string raw) {
        Uri u;
        if(!Uri.TryCreate(raw,UriKind.Absolute,out u) || (u.Scheme!="https" && u.Scheme!="http") || u.UserInfo.Length!=0 || u.IsLoopback) return;
        try {Process.Start(new ProcessStartInfo(u.AbsoluteUri){UseShellExecute=true});}
        catch(Exception ex){ MessageBox.Show(this,ex.Message,"DokiShelf"); }
    }
    void Download(object sender,CoreWebView2DownloadStartingEventArgs e) {
        var op=e.DownloadOperation;
        if(!op.Uri.StartsWith("blob:"+local.AbsoluteUri,StringComparison.OrdinalIgnoreCase) && !IsLocal(op.Uri)){
            e.Cancel=true;return;
        }
        var hold=e.GetDeferral();
        BeginInvoke((Action)delegate{
            try {
                string name=Path.GetFileName(e.ResultFilePath);
                if(probe){
                    if(name!="doki-probe.txt"){e.Cancel=true;return;}
                    string path=Path.Combine(Environment.CurrentDirectory,name);
                    if(File.Exists(path)){e.Cancel=true;return;}
                    e.ResultFilePath=path;
                    e.Handled=true;
                    op.StateChanged+=delegate {
                        Console.Error.WriteLine(op.State+" "+op.InterruptReason);if(op.State==CoreWebView2DownloadState.InProgress)return;
                        if(op.State==CoreWebView2DownloadState.Completed) {
                            Signal();ready=true;
                        }
                        Stop();
                    };
                } else {
                    using(var picker=new SaveFileDialog()){
                        picker.FileName=name;
                        picker.RestoreDirectory=true;
                        picker.OverwritePrompt=true;
                        picker.Title=T("Exporter depuis DokiShelf","Export from DokiShelf");
                        if(picker.ShowDialog(this)!=DialogResult.OK){e.Cancel=true;return;}
                        e.ResultFilePath=picker.FileName;
                        e.Handled=true;
                        op.StateChanged+=delegate{
                            if(op.State==CoreWebView2DownloadState.Interrupted && !exiting) {
                                tray.ShowBalloonTip(4000,"DokiShelf",T("Export interrompu","Export interrupted"),ToolTipIcon.Warning);
                            }
                        };
                    }
                }
            }catch{e.Cancel=true;}
            finally{hold.Complete();}
        });
    }
    async System.Threading.Tasks.Task ProbeCommand(string action,FormWindowState expected){
        if(controls){
            string id=action=="maximize"?"max36":"min36";
            await web.ExecuteScriptAsync("document.getElementById('"+id+"').click()");
        }else await web.ExecuteScriptAsync("fetch('/api/version?window36="+action+"');void 0");
        for(int i=0;i<60;i++){
            await System.Threading.Tasks.Task.Delay(40);
            if(WindowState==expected&&await web.ExecuteScriptAsync(
                "window.dokiControls36===true&&testState36>0&&window.dokiMaximized36==="+
                (expected==FormWindowState.Maximized?"true":"false"))=="true")return;
        }
        throw new Exception("Window command failed: "+action+" expected "+expected+" got "+WindowState);
    }
    async Task ProbeCinema(bool enter){
        await web.ExecuteScriptAsync("fetch('/api/version?window41="+(enter?"cinema":"leavecinema")+"');void 0");
        for(int i=0;i<60;i++){
            await Task.Delay(40);
            if(fullscreen.Active==enter&&await web.ExecuteScriptAsync(
               "window.dokiCinema41===true&&window.dokiMaximized36==="+(enter?"true":"false"))=="true")return;
        }
        throw new Exception("Native cinema switch failed");
    }
    async void Open(object sender,EventArgs args) {
        try {
            startup.Interval=18000;
            startup.Tick+=delegate {Stop();};
            startup.Start();
            string folder=probe?Path.Combine(Environment.CurrentDirectory,"WebViewTest"):
                Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"DokiShelf","WebView2");
            var env=await CoreWebView2Environment.CreateAsync(null,folder);
            await web.EnsureCoreWebView2Async(env);
            var core=web.CoreWebView2;
            core.Settings.IsNonClientRegionSupportEnabled=true;
            core.Settings.AreHostObjectsAllowed=false;
            core.Settings.IsWebMessageEnabled=false;
            core.Settings.AreDevToolsEnabled=false;
            core.Settings.IsPasswordAutosaveEnabled=false;
            core.Settings.IsGeneralAutofillEnabled=false;
            core.Settings.IsStatusBarEnabled=false;
            core.Settings.AreDefaultScriptDialogsEnabled=false;
            core.Settings.AreBrowserAcceleratorKeysEnabled=false;
            core.Settings.IsZoomControlEnabled=false;
            core.Settings.IsPinchZoomEnabled=false;
            core.Settings.IsSwipeNavigationEnabled=false;
            core.Settings.IsBuiltInErrorPageEnabled=false;
            web.ZoomFactor=1;
            core.ScriptDialogOpening+=ScriptDialog;
            core.ContextMenuRequested+=FilterMenu;
            core.PermissionRequested+=(s,e)=>{e.State=CoreWebView2PermissionState.Deny;};
            core.NewWindowRequested+=(s,e)=>{e.Handled=true; if(e.IsUserInitiated)External(e.Uri);};
            core.NavigationStarting+=(s,e)=>{
                if(!IsLocal(e.Uri)){ e.Cancel=true; if(e.IsUserInitiated)External(e.Uri); }
            };
            core.DownloadStarting+=Download;
            core.WindowCloseRequested+=delegate {Stop();};
            core.WebResourceResponseReceived+=(s,e)=>{
                if(e.Response.StatusCode!=200||exiting)return;
                string path=e.Request.Uri;
                string method=e.Request.Method;
                if(path==local.AbsoluteUri+"api/quit"&&method=="POST"){Stop();return;}
                if(!ready)return;
                if(!probe&&method=="GET"&&path==local.AbsoluteUri+"api/version?window40=gallery"){
                    try{Process.Start(new ProcessStartInfo(Gallery()){UseShellExecute=true});}
                    catch{tray.ShowBalloonTip(3000,"DokiShelf",T("Galerie indisponible.","Gallery unavailable."),ToolTipIcon.Warning);}
                    return;
                }
                if(method=="GET"&&(path==local.AbsoluteUri+"api/version?window41=cinema"||
                                    path==local.AbsoluteUri+"api/version?window41=leavecinema")){
                    BeginInvoke((Action)delegate{
                        if(exiting||failed||dialogActive||!Enabled||playing||WindowState==FormWindowState.Minimized)return;
                        fullscreen.Cinema(path.EndsWith("=cinema",StringComparison.Ordinal));
                        NotifyState();
                    });
                    return;
                }
                if(method=="GET"&&(path==local.AbsoluteUri+"api/version?window36=minimize"||
                                    path==local.AbsoluteUri+"api/version?window36=maximize")){
                    BeginInvoke((Action)delegate{WindowCommand(path.EndsWith("=minimize",StringComparison.Ordinal));});
                    return;
                }
                if(probe)return;
                if(method=="GET"&&path==local.AbsoluteUri+"api/version?window42=sync"){
                    BeginInvoke((Action)WakeMonitor);return;
                }
                if((path==local.AbsoluteUri+"api/launch"&&method=="POST")||
                   (path==local.AbsoluteUri+"api/version?resume316=1"&&method=="GET")){
                    if(method=="POST"){burstUntil=clock.ElapsedMilliseconds+3000;shortcut.Interval=16;}
                    monitor.Interval=BurstInterval;
                    BeginInvoke((Action)WakeMonitor);
                }
            };
            core.ProcessFailed+=(s,e)=>{
                if(e.ProcessFailedKind==CoreWebView2ProcessFailedKind.BrowserProcessExited||
                   e.ProcessFailedKind==CoreWebView2ProcessFailedKind.RenderProcessExited)OnFailure();
            };
            core.NavigationCompleted+=async(s,e)=>{
                if(ready||exiting)return;
                try {
                    if(!e.IsSuccess||!IsLocal(core.Source)){Stop();return;}
                    if(await web.ExecuteScriptAsync("!!document.querySelector('#app')")!="true"){Stop();return;}
                    fr=await web.ExecuteScriptAsync("document.documentElement.lang.startsWith('fr')")=="true";
                    controls=await web.ExecuteScriptAsync("typeof window.quitDesktop36==='function'")=="true";
                    if(probe){
                        if(await web.ExecuteScriptAsync("window.dokiNative44===true&&window.dokiNative43===true&&window.dokiNative42===true&&window.dokiNative40===true&&window.dokiPid40===0&&window.dokiInGame40===false")!="true")
                            throw new Exception("Native game bridge missing");
                        if(await web.ExecuteScriptAsync("window.dokiNative314===true && getComputedStyle(document.querySelector('.topbar')).getPropertyValue('-webkit-app-region')==='drag' && getComputedStyle(document.querySelector('.topbar button')).getPropertyValue('-webkit-app-region')==='no-drag'")!="true"){Stop();return;}
                        if(await web.ExecuteScriptAsync("(()=>{alert('doki-probe');return !confirm('doki-probe')&&prompt('doki-probe','abc')==='xyz'})()")!="true")
                            throw new Exception("Native dialogs failed");
                        Console.Error.WriteLine("Native dialogs passed");
                        ready=true;
                        await web.ExecuteScriptAsync("window.testState36=0;addEventListener('dokiWindowState36',()=>window.testState36++)");
                        NotifyState();
                        await ProbeCommand("maximize",FormWindowState.Maximized);
                        await ProbeCommand("maximize",FormWindowState.Normal);
                        var saved=Bounds;
                        await ProbeCinema(true);
                        await ProbeCinema(false);
                        if(Bounds!=saved)throw new Exception("Cinema failed to restore bounds");
                        Console.Error.WriteLine("Native cinema passed");
                        await ProbeCommand("minimize",FormWindowState.Minimized);
                        WindowState=FormWindowState.Normal;
                        ready=false;
                        Console.Error.WriteLine("Window controls passed");
                        await web.ExecuteScriptAsync("downloadBlob(new Blob(['DokiShelf export'],{type:'text/plain'}),'doki-probe.txt')");
                        return;
                    }
                    startup.Stop();
                    if(!probe){
                        var menu=new ContextMenuStrip();
                        menu.Items.Add(T("Afficher DokiShelf","Show DokiShelf"),null,delegate {Restore();});
                        menu.Items.Add(T("Téléchargements","Downloads"),null,delegate {TrayAction("downloads");});
                        menu.Items.Add(T("Bibliothèque","Library"),null,delegate {TrayAction("library");});
                        menu.Items.Add(T("Quitter…","Quit…"),null,delegate {RequestQuit();});
                        tray.ContextMenuStrip=menu;
                        tray.Icon=Icon;tray.Text="DokiShelf";
                        tray.DoubleClick+=delegate {Restore();};
                        tray.BalloonTipClicked+=delegate {Restore();};
                        tray.Visible=true;
                    }
                    if(!retrying)Signal();
                    ready=true;
                    if(silent)Hide();
                    NotifyState();monitor.Start();shortcut.Start();DeliverShortcut();

                } catch(Exception error){if(probe){ready=false;Console.Error.WriteLine(error);}Stop();}
            };
            await core.AddScriptToExecuteOnDocumentCreatedAsync(@"if(window===window.top){
                window.dokiNative314=true;
                window.dokiControls36=true;
                window.dokiNative40=true;
                window.dokiCinema41=true;
                window.dokiNative43=true;window.dokiNative44=true;window.dokiHung44=0;
                window.dokiNative42=true;window.dokiLaunchId42='';
                const clearStill=()=>document.documentElement.style.removeProperty('--doki-still42');
                document.addEventListener('close',clearStill,true);
                window.addEventListener('pagehide',clearStill);
                window.addEventListener('dokiGameState40',()=>{
                    if(!window.dokiPid40||window.dokiInGame40)clearStill();
                });
                window.dokiPid40=0;window.dokiInGame40=false;
                document.addEventListener('DOMContentLoaded',()=>{
                    const css=document.createElement('style');
                    css.textContent=`#app .topbar{-webkit-app-region:drag;app-region:drag}
                        #app .topbar :is(button,input,textarea,select,summary,label,a,[role=button],[tabindex],[contenteditable],.top-actions),
                        #app .topbar :is(button,label,a,[role=button],.top-actions) *{-webkit-app-region:no-drag;app-region:no-drag}`;
                    document.head.append(css);
                },{once:true});
            }");
            core.Navigate(local.AbsoluteUri);
        } catch(Exception error){if(probe)Console.Error.WriteLine(error);Stop();}
    }
    DokiWindow(Uri u,bool test) {
        local=u;probe=test;fullscreen=new GameScreen(this);
        Text="DokiShelf";
        BackColor=Color.FromArgb(31,25,40);
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        StartPosition=FormStartPosition.CenterScreen;
        AutoScaleMode=AutoScaleMode.Dpi;
        MinimumSize=new Size(650,490);
        var bounds=Screen.FromPoint(Cursor.Position).WorkingArea;
        Size=new Size(Math.Min(1450,bounds.Width),Math.Min(930,bounds.Height));
        LoadBounds();
        if(probe){ShowInTaskbar=false;Opacity=0;}
        web.Dock=DockStyle.Fill;
        web.DefaultBackgroundColor=Color.FromArgb(31,25,40);
        Controls.Add(web);
        Controls.Add(stage);
        Controls.Add(surface);
        surface.MouseUp+=(s,e)=>{if(e.Button==MouseButtons.Left&&surface.ClientRectangle.Contains(e.Location))ClickMini();};
        EnabledChanged+=delegate{if(!Enabled)HideMini();};
        // WinForms forwards WebView2 AcceleratorKeyPressed through KeyDown.
        // Consume F11 synchronously, then use one shared physical edge detector
        // for browser and native child, never a second browser toggle.
        web.KeyDown+=(s,e)=>{
            if(e.KeyCode!=Keys.F11)return;
            e.Handled=true;
            BeginInvoke((Action)CheckShortcut);
        };
        web.KeyUp+=(s,e)=>{if(e.KeyCode==Keys.F11)e.Handled=true;};
        shortcut.Interval=16;
        shortcut.Tick+=delegate {CheckShortcut();};
        monitor.Interval=NormalInterval;
        monitor.Tick+=delegate {UpdateGames();};
        ResizeBegin+=delegate {dragSizing=true;HideMini();};
        ResizeEnd+=delegate {dragSizing=false;Align();if(!playing&&overlay.Attached)WakeMonitor();};
        stage.Resize+=delegate {Align();};
        Resize+=delegate {HideMini();Align();NotifyState();};
        Deactivate+=delegate {gameForeground=false;};
        Activated+=delegate {QueueInputRestore();};
        Shown+=Open;
        FormClosing+=(s,e)=>{
            // A cancelled close must leave the running child attached. Only
            // the successful POST /api/quit can re-enter here with exiting set.
            if(!exiting&&!probe&&ready&&controls&&!failed&&e.CloseReason==CloseReason.UserClosing){
                e.Cancel=true;
                if(!quitPending&&!dialogActive&&!playing)BeginInvoke((Action)RequestQuit);
                return;
            }
            if(!Release()){
                exiting=false;e.Cancel=true;
                tray.ShowBalloonTip(4000,"DokiShelf",T("Attendez la réponse du jeu avant de fermer.","Wait for the game to respond before closing."),ToolTipIcon.Warning);
                return;
            }
            SaveBounds();
            if(exiting||probe||!ready||e.CloseReason!=CloseReason.UserClosing)return;
            e.Cancel=true;Hide();
            if(!hinted){
                hinted=true;
                tray.ShowBalloonTip(3000,"DokiShelf",T("Double-cliquez pour revenir. Clic droit pour quitter.","Double-click to return. Right-click to quit."),ToolTipIcon.Info);
            }
        };
        Disposed+=delegate {audio.Dispose();returnSignal.Dispose();};
        FormClosed+=delegate {audio.Dispose();taskProgress.Dispose();returnSignal.Dispose();tray.Visible=false;tray.Dispose();startup.Dispose();monitor.Dispose();shortcut.Dispose();};
    }
    [STAThread] static int Main(string[] args) {
        try{
            ushort port;
            if(args.Length<1 || !UInt16.TryParse(args[0],out port) || port==0)return 2;
            bool probe=args.Length==2&&args[1]=="--probe";
            bool quiet=false;
            string mod=null;
            for(int i=1;!probe&&i<args.Length;i++){
                if(args[i]=="--silent")quiet=true;
                else if(args[i]=="--mod"&&i+1<args.Length&&ShortcutSlot.Valid(args[i+1]))mod=args[++i];
                else return 2;
            }
            bool first;
            using(var slot=new ShortcutSlot(@"Local\DokiShelf.Shortcut."+port+(probe?".test":"")))
            using(var wake=new EventWaitHandle(false,EventResetMode.AutoReset,@"Local\DokiShelf.Restore."+port+(probe?".test":""),out first)){
                if(!first){
                    if(mod!=null)slot.Write(mod);
                    if(mod!=null||!quiet)wake.Set();
                    Signal();return 0;
                }
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                bool again=false;
                do using(var window=new DokiWindow(new Uri("http://127.0.0.1:"+port+"/"),probe)){
                    window.retrying=again;
                    window.shortcutId=mod;
                    if(!again&&quiet&&mod==null){
                        window.silent=true;window.ShowInTaskbar=false;window.Opacity=0;
                    }
                    mod=null;
                    var observer=ThreadPool.RegisterWaitForSingleObject(wake,delegate(object state,bool timeout){
                        try{window.BeginInvoke((Action)delegate{
                            var request=slot.Take();
                            if(request!=null)window.shortcutId=request;
                            window.Restore();window.DeliverShortcut();
                        });}catch(InvalidOperationException){}
                    },null,Timeout.Infinite,false);
                    try{Application.Run(window);}finally{observer.Unregister(null);}
                    again=window.restart;
                    if(!again){
                        if(window.retrying&&!window.ready)
                            MessageBox.Show("Relance impossible. Redémarrez DokiShelf. / Please restart DokiShelf.","DokiShelf");
                        return window.ready?0:1;
                    }
                }while(again);
                return 1;
            }
        }catch(Exception error){Console.Error.WriteLine(error);return 1;}
    }
}



