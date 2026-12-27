param([Parameter(Mandatory)][string]$Destination)
$ErrorActionPreference='Stop'
if ($PSVersionTable.PSVersion.Major -ge 6 -and !$IsWindows) {throw 'Build the Windows installer on Windows.'}
$version=(Get-Content "$PSScriptRoot/manifest.json" -Raw | ConvertFrom-Json).version
if ($version -notmatch '^\d+\.\d+\.\d+$') {throw 'Invalid version'}
New-Item -ItemType Directory -Force $Destination | Out-Null
$destPath=(Resolve-Path $Destination).Path
$temp=Join-Path ([IO.Path]::GetTempPath()) ("VideoDownloader-build-"+[guid]::NewGuid())
New-Item -ItemType Directory $temp | Out-Null
try {
 $names='manifest.json','popup.html','popup.js','worker.js','README.md','host.cjs','setup.ps1','installer.ps1'
 $names+='icon16.png','icon32.png','icon48.png','icon128.png'
 $items=$names | ForEach-Object {Join-Path $PSScriptRoot $_}
 $zip=Join-Path $temp 'payload.zip'
 Compress-Archive -Path $items -DestinationPath $zip
 $exeName="DT-Video-Downloader-$version-setup.exe"
 $exe=Join-Path $destPath $exeName
 $csc=Join-Path $env:WINDIR 'Microsoft.NET/Framework64/v4.0.30319/csc.exe'
 $source=Join-Path $PSScriptRoot 'Installer.cs'
 & $csc /nologo /target:winexe /r:System.IO.Compression.dll /r:System.IO.Compression.FileSystem.dll /r:System.Windows.Forms.dll "/resource:$zip,payload.zip" "/out:$exe" $source
 if($LASTEXITCODE -ne 0) {throw 'Installer compilation failed.'}
 $data=[Convert]::ToBase64String([IO.File]::ReadAllBytes($exe))
 $template=Get-Content "$PSScriptRoot/download.php.in" -Raw
 $utf8NoBom=[System.Text.UTF8Encoding]::new($false)
 [System.IO.File]::WriteAllText((Join-Path $destPath 'download.php'), $template.Replace('@VERSION@',$version).Replace('@ZIP@',$data), $utf8NoBom)
 $sha256=(Get-FileHash $exe -Algorithm SHA256).Hash.ToLowerInvariant()
 $tag="v$version"
 $manifest=[ordered]@{
  version=$version
  file=$exeName
  downloadUrl="https://github.com/pirolid/DT-Video-Downloader/releases/download/$tag/$exeName"
  releaseUrl="https://github.com/pirolid/DT-Video-Downloader/releases/tag/$tag"
  sha256=$sha256
 } | ConvertTo-Json -Compress
 [System.IO.File]::WriteAllText((Join-Path $destPath 'version.json'), "$manifest`n", $utf8NoBom)
} finally {
 if(Test-Path $temp){Remove-Item -LiteralPath $temp -Recurse -Force}
}
