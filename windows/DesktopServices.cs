using System;
using System.IO;
using System.Collections.Generic;
using System.Threading.Tasks;
using System.Runtime.InteropServices;
using System.IO.MemoryMappedFiles;
using System.Text.RegularExpressions;

// A shortcut can carry a catalogue ID only, never a path or a command.
sealed class ShortcutSlot : IDisposable {
    MemoryMappedFile slot;
    public ShortcutSlot(string name){slot=MemoryMappedFile.CreateOrOpen(name,33);}
    public static bool Valid(string id){return id!=null&&Regex.IsMatch(id,@"\A[0-9a-fA-F]{32}\z");}
    public void Write(string id){
        if(!Valid(id))throw new ArgumentException();
        using(var view=slot.CreateViewAccessor()){
            view.WriteArray<byte>(1,System.Text.Encoding.ASCII.GetBytes(id),0,32);
            view.Write(0,(byte)1);
        }
    }
    public string Take(){
        using(var view=slot.CreateViewAccessor()){
            if(view.ReadByte(0)!=1)return null;
            var bytes=new byte[32];view.ReadArray<byte>(1,bytes,0,32);
            view.Write(0,(byte)0);
            string id=System.Text.Encoding.ASCII.GetString(bytes);
            return Valid(id)?id:null;
        }
    }
    public void Dispose(){slot.Dispose();}
}

sealed class TransferProgress : IDisposable {
    [ComImport,Guid("56FDF344-FD6D-11d0-958A-006097C9A090")] class Taskbar {}
    [ComImport,Guid("EA1AFB91-9E28-4B86-90E9-9E9F8A5EEFAF"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface ITaskbarList3 {
        void HrInit();void AddTab();void DeleteTab();void ActivateTab();void SetActiveAlt();
        void MarkFullscreenWindow();void SetProgressValue(IntPtr window,ulong current,ulong total);
        void SetProgressState(IntPtr window,uint status);
    }
    ITaskbarList3 bar;
    int previous=-2;
    public void Update(IntPtr handle,int value){
        if(previous==value)return;
        try{
            if(bar==null){bar=(ITaskbarList3)new Taskbar();bar.HrInit();}
            bar.SetProgressState(handle,value==-2?0u:value==-1?1u:2u);
            if(value>=0)bar.SetProgressValue(handle,(ulong)Math.Min(10000,value),10000);
            previous=value;
        }catch{Dispose();}
    }
    public void Dispose(){if(bar!=null){Marshal.ReleaseComObject(bar);bar=null;}previous=-2;}
}

// WASAPI exposes one or more sessions belonging to the attached game.
// Never change endpoints, other applications, or a shared session.
static class GameAudio {
    [ComImport,Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")] class Enumerator {}
    [ComImport,Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface Devices {void Enumerate();void GetDefault(int flow,int role,out Device d);}
    [ComImport,Guid("D666063F-1587-4E43-81F1-B948E807363F"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface Device {void Activate(ref Guid iid,int cls,IntPtr args,[MarshalAs(UnmanagedType.IUnknown)]out object obj);}
    [ComImport,Guid("77AA99A0-1BD6-484F-8BC7-2C654C9A9B6F"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface Manager {void GetControl();void GetSimple();void GetEnumerator(out Sessions list);}
    [ComImport,Guid("E2F5BB11-0570-40CA-ACDD-3AA01277DEE8"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface Sessions {void Count(out int count);void Session(int i,[MarshalAs(UnmanagedType.IUnknown)]out object s);}
    [ComImport,Guid("BFB7FF88-7239-4FC9-8FA2-07C950BE9C6D"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface Session2 {
        void State();void Display();void SetDisplay();void Icon();void SetIcon();void Group();void SetGroup();
        void Register();void Unregister();void Id();void InstanceId([MarshalAs(UnmanagedType.LPWStr)]out string id);[PreserveSig]int ProcessId(out int pid);
    }
    [ComImport,Guid("87CE5498-68D6-44E5-9215-6DA47EF883D8"),InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface Volume {
        void SetMasterVolume(float level,ref Guid context);
        void GetMasterVolume(out float level);
    }
    sealed class Output : IGameOutput {
        object item;
        public Output(object session){item=session;}
        public bool PrivateTo(int pid){
            int owner;
            // AUDCLNT_S_NO_SINGLE_PROCESS is a success code, but not a private stream.
            return pid>0&&((Session2)item).ProcessId(out owner)==0&&owner==pid;
        }
        public string Key{get{string id;((Session2)item).InstanceId(out id);return id;}}
        public float Level{
            get{float level;((Volume)item).GetMasterVolume(out level);return level;}
            set{var context=Guid.Empty;((Volume)item).SetMasterVolume(value,ref context);}
        }
        public void Dispose(){Release(item);item=null;}
    }
    static void Release(object obj){if(obj!=null)Marshal.ReleaseComObject(obj);}
    public static bool Apply(int pid,int value){
        return new QuietSessions().Manual(pid,value,()=>true);
    }
    // Return true from visit only when retaining the exact WASAPI session.
    public static void Visit(int pid,Func<IGameOutput,bool> visit){
        if(pid<=0)return;
        Devices devices=null;Device device=null;Sessions list=null;object manager=null;
        try{
            devices=(Devices)new Enumerator();
            devices.GetDefault(0,1,out device);
            Guid iid=typeof(Manager).GUID;
            device.Activate(ref iid,23,IntPtr.Zero,out manager);
            ((Manager)manager).GetEnumerator(out list);
            int count;list.Count(out count);
            for(int i=0;i<count;i++){
                object session=null;
                try{
                    list.Session(i,out session);
                    var output=new Output(session);
                    if(output.PrivateTo(pid)&&visit(output))session=null;
                }catch{}finally{Release(session);}
            }
        }catch{}finally{Release(list);Release(manager);Release(device);Release(devices);}
    }
}

interface IGameOutput : IDisposable {
    bool PrivateTo(int pid);
    string Key {get;}
    float Level {get;set;}
}

// Keep the original COM sessions, not just a PID or an endpoint. This also
// prevents a new game with a recycled PID inheriting an old volume.
sealed class QuietSessions : IDisposable {
    sealed class Saved {
        public IGameOutput output;
        public float original,temporary;
    }
    readonly Dictionary<string,Saved> saved=new Dictionary<string,Saved>();
    int owner;
    public bool Lower(int pid,IGameOutput session){
        if(pid<=0||!session.PrivateTo(pid)||(owner!=0&&pid!=owner))return false;
        var key=session.Key;
        if(String.IsNullOrEmpty(key)||saved.ContainsKey(key))return false;
        float start=session.Level;
        if(!(start>0&&start<=1))return false;
        var item=new Saved{output=session,original=start,temporary=start*0.25f};
        if(!session.PrivateTo(pid))return false;
        session.Level=item.temporary;
        owner=pid;saved.Add(key,item);
        return true;
    }
    public bool Begin(int pid,Func<bool> valid){
        if(owner!=pid)Dispose();
        if(pid>0&&valid())GameAudio.Visit(pid,s=>valid()&&Lower(pid,s));
        return saved.Count>0;
    }
    public void Override(string key){
        Saved item;
        if(saved.TryGetValue(key,out item)){
            saved.Remove(key);
            item.output.Dispose();
        }
    }
    public bool Manual(int pid,int value,Func<bool> valid){
        if(pid<=0||value<0||value>100||!valid())return false;
        bool changed=false;
        GameAudio.Visit(pid,s=>{
            if(valid()&&s.PrivateTo(pid)){
                s.Level=value/100f;
                changed=true;
                if(saved.Count>0)Override(s.Key);
            }
            return false;
        });
        return changed;
    }
    public void Dispose(){
        foreach(var item in saved.Values){
            var session=item.output;
            try{
                if(session.PrivateTo(owner)&&session.Level==item.temporary&&session.PrivateTo(owner))
                    session.Level=item.original;
            }catch{}finally{try{session.Dispose();}catch{}}
        }
        saved.Clear();owner=0;
    }
}

// Serialize COM operations on MTA worker threads. A late transition can
// never overtake a slider change, a detach, or a switch to another game.
sealed class AudioTransitions : IDisposable {
    readonly QuietSessions levels=new QuietSessions();
    Task tail=Task.FromResult(false);
    int target,remaining;
    volatile bool retry;
    volatile int generation;
    bool closed;
    public void Change(int pid,Func<bool> valid){
        if(closed)return;
        if(pid==target){
            // A game may create its first stream just after the return to
            // the library. Use bounded retries on the existing UI monitor.
            if(pid==0||!retry||remaining<=0)return;
            remaining--;
        }else remaining=3;
        retry=false;
        target=pid;
        int ticket=++generation;
        tail=tail.ContinueWith(previous=>{
            levels.Dispose();
            if(pid!=0&&ticket==generation&&!levels.Begin(pid,()=>ticket==generation&&valid())&&ticket==generation)
                retry=true;
        },TaskScheduler.Default);
    }
    public Task<bool> Manual(int pid,int value,Func<bool> valid){
        if(closed)return Task.FromResult(false);
        retry=false;remaining=0;
        var next=tail.ContinueWith(previous=>levels.Manual(pid,value,valid),TaskScheduler.Default);
        tail=next;
        return next;
    }
    public void Dispose(){
        if(closed)return;
        closed=true;generation++;
        var done=tail.ContinueWith(previous=>levels.Dispose(),TaskScheduler.Default);
        try{done.Wait(1800);}catch{}
    }
}
