using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Windows.Forms;

class Installer {
 [STAThread]
 static int Main(string[] args) {
  string temp=Path.Combine(Path.GetTempPath(),"VideoDownloader-"+Guid.NewGuid().ToString("N"));
  try {
   Directory.CreateDirectory(temp);
   using(var payload=Assembly.GetExecutingAssembly().GetManifestResourceStream("payload.zip"))
   using(var archive=new ZipArchive(payload,ZipArchiveMode.Read)) {
    foreach(var entry in archive.Entries) {
     if(entry.FullName.Contains("/") || entry.FullName.Contains("\\") || entry.FullName.Contains("..")) throw new Exception("Invalid package entry.");
     using(var input=entry.Open())
     using(var output=File.Create(Path.Combine(temp,entry.FullName))) input.CopyTo(output);
    }
   }
   var start=new ProcessStartInfo("powershell.exe","-NoProfile -ExecutionPolicy Bypass -File \""+Path.Combine(temp,"installer.ps1")+"\" -Source \""+temp+"\"") {UseShellExecute=false,CreateNoWindow=false};
   using(var process=Process.Start(start)) {
    process.WaitForExit();
    if(process.ExitCode!=0) throw new Exception("Setup could not complete. Check %LOCALAPPDATA%\\VideoDownloader\\installer.log for details.");
   }
   return 0;
  } catch(Exception e) {
   MessageBox.Show(e.Message,"DT Video Downloader setup",MessageBoxButtons.OK,MessageBoxIcon.Error);
   return 1;
  } finally {try {Directory.Delete(temp,true);} catch {}}
 }
}
