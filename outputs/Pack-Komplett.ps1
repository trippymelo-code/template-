param([string]$Destination = (Join-Path $PSScriptRoot '../../Releases'))
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.IO.Compression.FileSystem
$panel = Join-Path $PSScriptRoot TRIPPY-STUDIO-Premiere
$version = (Get-Content "$panel/package.json" -Raw | ConvertFrom-Json).version
if ($version -eq "0.2.8") { $version += "-r3" }
$name = "TRIPPY-STUDIO-$version-Komplett"
$root = Join-Path $Destination $name
if ((Test-Path $root) -or (Test-Path "$root.zip")) { throw "Release existiert bereits. Anderes -Destination angeben." }
foreach ($folder in 'Premiere','07 Meme Library','discord-exporter','09 Sound Library','sound-exporter') {
    New-Item -ItemType Directory -Path "$root/$folder" -Force | Out-Null
}
foreach ($file in 'Install.bat','LIESMICH.txt') { Copy-Item "$PSScriptRoot/Komplettpaket/$file" $root }
foreach ($file in 'Install.bat','Install-Fonts.ps1','ANLEITUNG.txt','panel') { Copy-Item "$panel/$file" "$root/Premiere" -Recurse }
foreach ($file in 'import.cjs','Start.cmd','Stopp.cmd') { Copy-Item "$PSScriptRoot/07 Meme Library/$file" "$root/07 Meme Library" }
foreach ($file in 'manifest.json','background.js','content.js','launch.js','popup.html','popup.js','README.md') {
    Copy-Item "$PSScriptRoot/discord-exporter/$file" "$root/discord-exporter"
}
foreach ($file in 'import.cjs','Start.cmd','Stopp.cmd','Einstellungen.json') { Copy-Item -LiteralPath "$PSScriptRoot/09 Sound Library/$file" -Destination "$root/09 Sound Library" }
foreach ($file in 'manifest.json','background.js','parse.js','popup.html','popup.js','README.md') {
    Copy-Item "$PSScriptRoot/sound-exporter/$file" "$root/sound-exporter"
}
$assets = '08 Deadlock Essentials'
New-Item -ItemType Directory -Path "$root/$assets/Tools" -Force | Out-Null
foreach ($file in 'Start.html','Paketmanager.cmd','Tools/library.py','Tools/export.py','Tools/manager.py','Tools/panel_sync.py') {
    Copy-Item -LiteralPath "$PSScriptRoot/$assets/$file" -Destination "$root/$assets/$file"
}
[IO.Compression.ZipFile]::CreateFromDirectory((Resolve-Path $root).Path, "$((Resolve-Path $root).Path).zip", 'Optimal', $true)
