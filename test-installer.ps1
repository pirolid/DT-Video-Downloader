$ErrorActionPreference='Stop'
$oldLocal=$env:LOCALAPPDATA
$base=Join-Path ([IO.Path]::GetTempPath()) ('VideoDownloader-test-'+[guid]::NewGuid())
try {
 $source=Join-Path $base 'source'
 $global:vdTestDownloads=Join-Path $base 'downloads'
 $env:LOCALAPPDATA=Join-Path $base 'local'
 $packages=Join-Path $env:LOCALAPPDATA 'Microsoft\WinGet\Packages'
 $yt=Join-Path $packages 'yt-dlp.yt-dlp_Microsoft.Winget.Source_8wekyb3d8bbwe'
 $deno=Join-Path $packages 'DenoLand.Deno_Microsoft.Winget.Source_8wekyb3d8bbwe'
 $ff=Join-Path $packages 'yt-dlp.FFmpeg_Microsoft.Winget.Source_8wekyb3d8bbwe\bin'
 New-Item -ItemType Directory -Force $source,$global:vdTestDownloads,$yt,$deno,$ff | Out-Null
 Set-Content (Join-Path $yt 'yt-dlp.exe') 'test'
 Set-Content (Join-Path $deno 'deno.exe') 'test'
 Set-Content (Join-Path $ff 'ffmpeg.exe') 'test'
 foreach($name in 'manifest.json','popup.html','popup.js','worker.js','host.cjs','README.md','icon16.png','icon32.png','icon48.png','icon128.png') {
  Set-Content (Join-Path $source $name) "first-$name"
 }
 Set-Content (Join-Path $source 'setup.ps1') 'Write-Output "Test registration"'
 function New-Object {
  param($ComObject)
  if($ComObject -ne 'Shell.Application') {throw 'Unexpected COM request'}
  $fake=[pscustomobject]@{}
  $fake | Add-Member ScriptMethod NameSpace {param($name) [pscustomobject]@{Self=[pscustomobject]@{Path=$global:vdTestDownloads}}}
  return $fake
 }
 & "$PSScriptRoot/installer.ps1" -Source $source
 $target=Join-Path $global:vdTestDownloads 'VideoDownloader'
 if((Get-Content (Join-Path $target 'worker.js') -Raw).Trim() -ne 'first-worker.js'){throw 'Install failed.'}
 Set-Content (Join-Path $source 'worker.js') 'second-worker.js'
 Set-Content (Join-Path $source 'setup.ps1') 'throw "Simulated setup failure"'
 $failed=$false
 try {& "$PSScriptRoot/installer.ps1" -Source $source} catch {$failed=$true}
 if(!$failed -or (Get-Content (Join-Path $target 'worker.js') -Raw).Trim() -ne 'first-worker.js'){throw 'Rollback failed.'}
 Write-Output 'Isolated installer and rollback tests passed.'
} finally {
 $env:LOCALAPPDATA=$oldLocal
 Remove-Item Function:\New-Object -ErrorAction SilentlyContinue
 Remove-Variable vdTestDownloads -Scope Global -ErrorAction SilentlyContinue
}
