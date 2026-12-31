using System;
using System.Collections.Generic;
using System.Windows.Forms;
using System.IO;
using System.Drawing;
using System.Reflection;
using System.Text;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using Microsoft.Web.WebView2.Core;
using Microsoft.Web.WebView2.WinForms;
[assembly:AssemblyTitle("EZLight")]
[assembly:AssemblyProduct("EZLight Illumination Studio")]
[assembly:AssemblyVersion("1.0.0.0")]
[assembly:AssemblyFileVersion("1.0.0.0")]
static class Program {
    public static readonly string Base=AppDomain.CurrentDomain.BaseDirectory;
    [System.Runtime.InteropServices.DllImport("kernel32.dll",CharSet=System.Runtime.InteropServices.CharSet.Unicode)]
    private static extern bool SetDllDirectory(string path);
    [STAThread]
    public static void Main(string[] args) {
        string temp=Path.Combine(Base,"work","temp");
        Directory.CreateDirectory(temp);
        Environment.SetEnvironmentVariable("TEMP",temp);
        Environment.SetEnvironmentVariable("TMP",temp);
        string runtime=Path.Combine(Base,"lib");
        SetDllDirectory(runtime);
        AppDomain.CurrentDomain.AssemblyResolve += delegate(object sender,ResolveEventArgs e){
            string name=new AssemblyName(e.Name).Name;
            if(name=="Microsoft.Web.WebView2.Core"||name=="Microsoft.Web.WebView2.WinForms")return Assembly.LoadFrom(Path.Combine(runtime,name+".dll"));
            return null;
        };
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        Application.Run(new Studio(args));
    }
}
sealed class Studio : Form {
    WebView2 view;
    Label splash;
    static readonly string root=Program.Base;
    static readonly string address="https://ezlight.example/";
    JavaScriptSerializer js=new JavaScriptSerializer {MaxJsonLength=33554432};
    bool dirty, allowClose, testing, startupLoaded, capturing;
    string filename, pending, startup;
    int step;
    System.Windows.Forms.Timer timeout;
    string Test(string name){return Path.Combine(root,"work","test",name);}
    public Studio(string[] args){
        Text="EZLight   |   照明光学仿真";
        StartPosition=FormStartPosition.CenterScreen;
        Icon=Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        BackColor=Color.White;
        splash=new Label {Text="EZLight     /     正在初始化光学工作区…",Dock=DockStyle.Fill,TextAlign=ContentAlignment.MiddleCenter,ForeColor=Color.FromArgb(28,82,163),Font=new Font("Microsoft YaHei UI",14,FontStyle.Regular)};
        Controls.Add(splash);
        AutoScaleMode=AutoScaleMode.None;
        testing=args.Length>0&&args[0]=="--selftest";
        if(args.Length>0&&!testing)startup=Path.GetFullPath(args[0]);
        if(testing&&args.Length>1) startup=Path.GetFullPath(args[1]);
        int dpi;
        using(Graphics g=CreateGraphics()){dpi=(int)Math.Round(g.DpiX);}
        Rectangle screen=Screen.FromControl(this).WorkingArea;
        MinimumSize=new Size(Math.Min(screen.Width,(int)(972*dpi/96.0)),Math.Min(screen.Height,(int)(696*dpi/96.0)));
        Width=Math.Min(screen.Width-20,1540*dpi/96); Height=Math.Min(screen.Height-14,972*dpi/96);
        if(!testing && (screen.Width*96/dpi<1500||screen.Height*96/dpi<920))WindowState=FormWindowState.Maximized;
        if(testing){
            Directory.CreateDirectory(Test(""));
            File.WriteAllText(Test("native.log"),"EZLight native test\r\n");
            StartPosition=FormStartPosition.Manual;Location=new Point(-18000,-18000);ShowInTaskbar=false;
            Size=new Size(1470*dpi/96,940*dpi/96);
            timeout=new System.Windows.Forms.Timer{Interval=55000};
            timeout.Tick+=delegate{Fail("Test timed out");};timeout.Start();
        }
        Shown += async delegate {await Init();};
        FormClosing+=delegate(object s,FormClosingEventArgs e){
            if(!allowClose&&dirty&&view!=null&&view.CoreWebView2!=null){e.Cancel=true;Send(new{action="closing"});}
        };
    }
    void Fail(string error){
        if(testing){File.AppendAllText(Test("native.log"),"FAIL "+error+"\r\n");Environment.ExitCode=2;}
        else MessageBox.Show(this,"EZLight 启动失败。请确认已安装 Microsoft Edge WebView2 运行时，且 app 和 lib 目录完整。\r\n"+error,"EZLight",MessageBoxButtons.OK,MessageBoxIcon.Error);
        allowClose=true;Close();
    }
    async Task Init(){
      try{
        Directory.CreateDirectory(Path.Combine(root,"projects"));Directory.CreateDirectory(Path.Combine(root,"exports"));
        string profile=testing?Test("profile"):Path.Combine(root,"work","profile");
        Directory.CreateDirectory(profile);
        var environment=await CoreWebView2Environment.CreateAsync(null,profile);
        view=new WebView2{Dock=DockStyle.Fill,DefaultBackgroundColor=Color.White};
        Controls.Add(view);await view.EnsureCoreWebView2Async(environment);
        var v=view.CoreWebView2;
        v.SetVirtualHostNameToFolderMapping("ezlight.example",Path.Combine(root,"app"),CoreWebView2HostResourceAccessKind.Deny);
        v.Settings.AreDefaultContextMenusEnabled=false;v.Settings.AreDevToolsEnabled=false;
        v.Settings.IsStatusBarEnabled=false;v.Settings.IsZoomControlEnabled=false;
        v.Settings.IsPinchZoomEnabled=false;
        v.Settings.AreBrowserAcceleratorKeysEnabled=false;
        v.Settings.IsWebMessageEnabled=true;
        v.NavigationStarting+=delegate(object o,CoreWebView2NavigationStartingEventArgs a){if(!a.Uri.StartsWith(address+"index.html",StringComparison.OrdinalIgnoreCase))a.Cancel=true;};
        v.NewWindowRequested+=delegate(object o,CoreWebView2NewWindowRequestedEventArgs a){a.Handled=true;};
        v.WebMessageReceived+=Receive;
        v.DocumentTitleChanged+=delegate{if(!dirty)Text="EZLight    |    照明光学仿真";};
        view.Resize+=delegate{Fit();};Fit();
        v.Navigate(address+"index.html"+(testing?"?test":startup!=null?"?file":""));
      }catch(Exception ex){Fail(ex.ToString());}
    }
    void Fit(){
      if(view==null||view.Width<100||view.Height<100)return;
      using(Graphics g=CreateGraphics()){
        double f=Math.Min(1.0,Math.Min(view.Width*96/g.DpiX/1040.0,view.Height*96/g.DpiY/690.0));
        view.ZoomFactor=Math.Max(.4,f);
      }
    }
    void Send(object message){view.CoreWebView2.PostWebMessageAsJson(js.Serialize(message));}
    void OpenPath(string file){
      if(!String.Equals(Path.GetExtension(file),".ezl",StringComparison.OrdinalIgnoreCase))throw new IOException("只接受 .ezl 工程文件");
      if(new FileInfo(file).Length>2000000)throw new IOException("工程文件超过 2 MB。");
      pending=file;Send(new{action="load",text=File.ReadAllText(file,Encoding.UTF8)});
    }
    void Write(Dictionary<string,object> data){
      string kind=(string)data["kind"],name=(string)data["name"],text=(string)data["text"];
      if(kind!="png"&&kind!="csv"&&kind!="ezl")return;
      if(name!=Path.GetFileName(name))return;
      string file=null;
      try{
        if(testing)file=Test("roundtrip."+kind);
        else if(kind=="ezl"&&filename!=null&&!(bool)data["as"])file=filename;
        else using(SaveFileDialog d=new SaveFileDialog()){
          d.Title=kind=="ezl"?"保存工程":"导出分析结果";
          d.DefaultExt=kind;d.Filter=kind.ToUpperInvariant()+" 文件 (*."+kind+")|*."+kind;
          d.FileName=name+"."+kind;d.AddExtension=true;d.RestoreDirectory=true;
          d.InitialDirectory=Path.Combine(root,kind=="ezl"?"projects":"exports");
          if(d.ShowDialog(this)!=DialogResult.OK){Send(new{action="result",kind,ok=false});return;}
          file=d.FileName;
        }
        if(!String.Equals(Path.GetExtension(file),"."+kind,StringComparison.OrdinalIgnoreCase))throw new IOException("请保留 ."+kind+" 扩展名。");
        string tmp=file+"."+Guid.NewGuid().ToString("N")+".tmp";
        try{
          if(kind=="png"){
            if(!text.StartsWith("data:image/png;base64,"))throw new IOException("PNG 格式无效");
            File.WriteAllBytes(tmp,Convert.FromBase64String(text.Substring(text.IndexOf(',')+1)));
          }else File.WriteAllText(tmp,text,new UTF8Encoding(kind=="csv"));
          if(File.Exists(file))File.Replace(tmp,file,null);else File.Move(tmp,file);
        }finally{if(File.Exists(tmp))File.Delete(tmp);}
        if(kind=="ezl"){filename=file;Text="EZLight   |   "+Path.GetFileName(file);}
        Send(new{action="result",kind,ok=true,path=file});
      }catch(Exception ex){if(testing)throw;Send(new{action="result",kind,ok=false,error=ex.Message});}
    }
    async void Receive(object sender,CoreWebView2WebMessageReceivedEventArgs e){
      try{
        if(!e.Source.StartsWith(address,StringComparison.OrdinalIgnoreCase))return;
        string raw=e.TryGetWebMessageAsString();
        var d=js.Deserialize<Dictionary<string,object>>(raw);string cmd=(string)d["cmd"];
        if(testing&&cmd!="write"&&cmd!="dirty")File.AppendAllText(Test("native.log"),raw+"\r\n");
        switch(cmd){
          case "dirty":dirty=(bool)d["value"];break;
          case "exit":allowClose=true;Close();break;
          case "boot":splash.Visible=false;view.BringToFront();if(startup!=null&&!startupLoaded){startupLoaded=true;OpenPath(startup);}break;
          case "clearpath":filename=null;Text="EZLight   |   照明光学仿真";break;
          case "accept":filename=pending;pending=null;Text="EZLight   |   "+Path.GetFileName(filename);break;
          case "reject":pending=null;break;
          case "failure":if(testing)Fail((string)d["message"]);break;
          case "open":
            using(OpenFileDialog f=new OpenFileDialog{Filter="EZLight 工程 (*.ezl)|*.ezl",InitialDirectory=Path.Combine(root,"projects"),RestoreDirectory=true}){
              if(f.ShowDialog(this)==DialogResult.OK)OpenPath(f.FileName);
            }break;
          case "write":Write(d);break;
          case "ready":if(testing&&!capturing)await Check(d);break;
        }
      }catch(Exception ex){if(testing)Fail(ex.ToString());else Send(new{action="error",text=ex.Message});}
    }
    double first;
    async Task Check(Dictionary<string,object> d){
      capturing=true;
      double flux=Convert.ToDouble(d["received"]);
      if(Convert.ToInt32(d["invalid"])!=0||Math.Abs(Convert.ToDouble(d["error"]))>1e-6||flux<=0)throw new Exception("Invalid trace");
      await Task.Delay(260);
      var core=view.CoreWebView2;
      if(step==0){
        first=flux;
        using(var fs=File.Create(Test("native.png")))await core.CapturePreviewAsync(CoreWebView2CapturePreviewImageFormat.Png,fs);
        step=1;
        await core.ExecuteScriptAsync("['save','csv','png'].forEach(k=>document.getElementById(k).click())");
        await Task.Delay(220);
        foreach(string ext in new[]{"csv","ezl","png"})if(new FileInfo(Test("roundtrip."+ext)).Length<100)throw new Exception("Failed export "+ext);
        capturing=false;
        await core.ExecuteScriptAsync("EZApp.select(0);const powerEl=document.querySelector('[data-key=power]');powerEl.value=Number(powerEl.value)*2;powerEl.dispatchEvent(new Event('change',{bubbles:true}));");
      }else if(step==1){
        if(Math.Abs(flux-2*first)>1e-6)throw new Exception("Edit did not double flux");
        step=2;capturing=false;OpenPath(Test("roundtrip.ezl"));
      }else{
        if(Math.Abs(flux-first)>1e-6)throw new Exception("Roundtrip mismatch");
        File.AppendAllText(Test("native.log"),"PASS native roundtrip + power x2 + CSV and PNG\r\n");
        timeout.Stop();allowClose=true;Close();
      }
    }
}
