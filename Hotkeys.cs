using System;
using System.Windows.Forms;
using System.Runtime.InteropServices;
public class Bindings : Form {
 [DllImport("user32.dll")] static extern bool RegisterHotKey(IntPtr hWnd,int id,uint mods,uint key);
 string[] keys;
 public Bindings(string[] list){
 keys=list;
 for(int i=0;i<keys.Length;i++){
 string[] parts=keys[i].Split('+');
 uint mods=0x4000;
 foreach(string part in parts){
 if(part=="Ctrl")mods|=2;
 if(part=="Alt")mods|=1;
 if(part=="Shift")mods|=4;
 }
 string key=parts[parts.Length-1];
 if(Char.IsDigit(key[0]))key="D"+key;
 uint code=(uint)(Keys)Enum.Parse(typeof(Keys),key);
 Console.WriteLine((RegisterHotKey(Handle,i+1,mods,code)?"OK ":"FAIL ")+keys[i]);
 }
 }
 protected override void WndProc(ref Message msg){
 if(msg.Msg==0x312)Console.WriteLine("KEY "+keys[msg.WParam.ToInt32()-1]);
 base.WndProc(ref msg);
 }
}
public static class Program {
 [STAThread]
 public static void Main(string[] args){
   var parent=System.Diagnostics.Process.GetProcessById(int.Parse(args[0]));
   using(var f=new Bindings(args[1].Split(',')))
   using(var t=new Timer()){
     t.Interval=1000;
     t.Tick+=delegate { if(parent.HasExited) Application.ExitThread(); };
     t.Start();
     Application.Run();
   }
 }
}
