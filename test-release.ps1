param([Parameter(Mandatory)][string]$Destination)
$ErrorActionPreference='Stop'
& "$PSScriptRoot/package.ps1" -Destination $Destination
$metadata=Get-Content "$Destination/version.json" -Raw | ConvertFrom-Json
$exe=(Resolve-Path "$Destination/DT-Video-Downloader-$($metadata.version)-setup.exe").Path
if ((Get-FileHash $exe).Hash.ToLowerInvariant() -ne $metadata.sha256) {throw 'Installer hash mismatch.'}
$php=Get-Content "$Destination/download.php" -Raw
if (!$php.Contains("DT-Video-Downloader-$($metadata.version)-setup.exe") -or !$php.Contains('domain-ip-access/bootstrap.php') -or $php.Contains('GoogleBrowserOwnerGuard')) {throw 'Invalid endpoint.'}
if ($php -notmatch "base64_decode\('([A-Za-z0-9+/=]+)'") {throw 'Missing installer.'}
if ([Convert]::ToBase64String([IO.File]::ReadAllBytes($exe)) -ne $Matches[1]) {throw 'Endpoint payload differs.'}
$assembly=[Reflection.Assembly]::Load([IO.File]::ReadAllBytes($exe))
$stream=$assembly.GetManifestResourceStream('payload.zip')
$zip=[IO.Compression.ZipArchive]::new($stream,[IO.Compression.ZipArchiveMode]::Read)
try {
 $expected='manifest.json','popup.html','popup.js','worker.js','README.md','host.cjs','setup.ps1','installer.ps1'
 $expected+='icon16.png','icon32.png','icon48.png','icon128.png'
 if (Compare-Object $expected $zip.Entries.FullName -CaseSensitive) {throw 'Unexpected installer contents.'}
 foreach ($entry in $zip.Entries) {
  $input=$entry.Open()
  try {
   if ((Get-FileHash -InputStream $input).Hash -ne (Get-FileHash (Join-Path $PSScriptRoot $entry.FullName)).Hash) {throw "Mismatch in $entry"}
  } finally {$input.Dispose()}
 }
} finally {$zip.Dispose();$stream.Dispose()}
Write-Host "Verified VideoDownloader $($metadata.version)"
