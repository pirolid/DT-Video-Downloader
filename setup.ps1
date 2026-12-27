$ErrorActionPreference='Stop'
$dir=Join-Path $env:LOCALAPPDATA 'VideoDownloader'
New-Item -ItemType Directory -Force -Path $dir | Out-Null
$log=Join-Path $dir 'setup.log'
$stage='Node.js lookup'
try {
 $node=(Get-Command node.exe).Source
 if ($node -like '*\WindowsApps\OpenAI.*') {
  Copy-Item -LiteralPath $node -Destination "$dir\node.exe" -Force
  $node="$dir\node.exe"
 }
 $stage='helper files'
 $hostScript=Join-Path $PSScriptRoot 'host.cjs'
 if (!(Test-Path -LiteralPath $hostScript)) {throw 'Extract the full ZIP before setup.'}
 $launcher=Join-Path $dir 'launch.cmd'
 $manifest=Join-Path $dir 'dt.video.json'
 $cmd=@('@echo off','chcp 65001 >nul',('"'+$node.Replace('%','%%')+'" "'+$hostScript.Replace('%','%%')+'"'))
 [IO.File]::WriteAllLines($launcher,[string[]]$cmd)
 $config=@{name='dt.video';description='DT Video Downloader';path=$launcher;type='stdio';allowed_origins=@('chrome-extension://ajfmhgikelkkllihcgefkljmncdobbjd/')}
 [IO.File]::WriteAllText($manifest,($config | ConvertTo-Json))
 $stage='native messaging self-test'
 & $node $hostScript --test $launcher
 if($LASTEXITCODE){throw 'Windows helper test failed. Check Node.js and WinGet dependencies.'}
 $stage='Chrome registration'
 $key='HKCU:\Software\Google\Chrome\NativeMessagingHosts\dt.video'
 New-Item $key -Force -Value $manifest | Out-Null
 if((Get-ItemPropertyValue $key -Name '(default)') -ne $manifest){throw 'Registration did not persist.'}
 "$(Get-Date -Format o) OK | Node $(& $node -v) | Chrome registration verified" | Set-Content $log
 Write-Host 'Reload DT Video Downloader in chrome://extensions and click Update Helper Test.'
} catch {
 "$(Get-Date -Format o) Failed | $stage | $($_.Exception.GetType().Name) | HRESULT $($_.Exception.HResult)" | Set-Content $log
 throw
}
