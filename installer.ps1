param([Parameter(Mandatory=$true)][string]$Source)
$ErrorActionPreference='Stop'
$log=Join-Path $env:LOCALAPPDATA 'VideoDownloader'
New-Item -ItemType Directory -Force -Path $log | Out-Null
Start-Transcript -Path (Join-Path $log 'installer.log') -Force | Out-Null
try {
$shell=New-Object -ComObject Shell.Application
$downloads=$shell.NameSpace('shell:Downloads').Self.Path
if (!$downloads -or !(Test-Path -LiteralPath $downloads)) {throw 'Windows Downloads folder is unavailable.'}
$target=Join-Path $downloads 'VideoDownloader'
New-Item -ItemType Directory -Force -Path $target | Out-Null
$node=Get-Command node.exe -ErrorAction SilentlyContinue
if (!$node) {
 & winget install --id OpenJS.NodeJS.LTS --exact --source winget --accept-package-agreements --accept-source-agreements --disable-interactivity
 if ($LASTEXITCODE -ne 0) {throw 'Node.js installation failed.'}
 $env:PATH=[Environment]::GetEnvironmentVariable('PATH','Machine')+';'+[Environment]::GetEnvironmentVariable('PATH','User')
}
$packages=Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages'
$suffix='_Microsoft.Winget.Source_8wekyb3d8bbwe'
$ytdlp=Join-Path $packages "yt-dlp.yt-dlp$suffix\yt-dlp.exe"
$deno=Join-Path $packages "DenoLand.Deno$suffix\deno.exe"
$ffroot=Join-Path $packages "yt-dlp.FFmpeg$suffix"
$ff=if(Test-Path $ffroot){Get-ChildItem $ffroot -Filter ffmpeg.exe -File -Recurse | Select-Object -First 1}
if (!(Test-Path $ytdlp) -or !(Test-Path $deno) -or !$ff) {
 & winget install --id yt-dlp.yt-dlp --exact --source winget --scope user --accept-package-agreements --accept-source-agreements --disable-interactivity
 if ($LASTEXITCODE -ne 0) {
  & winget install --id yt-dlp.FFmpeg --exact --source winget --scope user --accept-package-agreements --accept-source-agreements --disable-interactivity
  & winget install --id DenoLand.Deno --exact --source winget --scope user --accept-package-agreements --accept-source-agreements --disable-interactivity
 }
}
if (!(Test-Path $ytdlp) -or !(Test-Path $deno) -or !(Test-Path $ffroot)) {throw 'Required download tools were not installed. See installer.log.'}
$names='manifest.json','popup.html','popup.js','worker.js','host.cjs','setup.ps1','README.md'
$names+='icon16.png','icon32.png','icon48.png','icon128.png'
$backup=Join-Path ([IO.Path]::GetTempPath()) ('VideoDownloader-backup-'+[guid]::NewGuid())
New-Item -ItemType Directory -Path $backup | Out-Null
$existing=@()
$snapshotComplete=$false
try {
 foreach($name in $names) {
  $destination=Join-Path $target $name
  if(Test-Path -LiteralPath $destination) {
   Copy-Item -LiteralPath $destination -Destination (Join-Path $backup $name)
   $existing+= $name
  }
 }
 $snapshotComplete=$true
 foreach($name in $names) {
  Copy-Item -LiteralPath (Join-Path $Source $name) -Destination (Join-Path $target $name) -Force
 }
 & (Join-Path $target 'setup.ps1')
 if (!$?) {throw 'Helper registration failed.'}
} catch {
 if($snapshotComplete) {
  foreach($name in $names) {
   $destination=Join-Path $target $name
   if($name -in $existing) {Copy-Item -LiteralPath (Join-Path $backup $name) -Destination $destination -Force}
   elseif(Test-Path -LiteralPath $destination) {Remove-Item -LiteralPath $destination -Force}
  }
 }
 throw
} finally {
 Remove-Item -LiteralPath $backup -Recurse -Force
}
Write-Host "Installed in $target"
} finally {
 Stop-Transcript | Out-Null
}
