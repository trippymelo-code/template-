param([string]$Destination = (Join-Path $PSScriptRoot '../../Releases'),
      [string]$CliZip = (Join-Path $PSScriptRoot '08 Deadlock Essentials/Tools/cli-windows-x64.zip'))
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
# Source 2 Viewer CLI 21.2 (MIT, offizielles Release) fuer die Offline-Einrichtung beilegen
$cliUrl = 'https://github.com/ValveResourceFormat/ValveResourceFormat/releases/download/21.2/cli-windows-x64.zip'
$cliHash = 'BAF2C34A5D6A7B8424A9F67444823871BDF585F3A3BE8D1BD1C2E92974DA41BA'
if (-not (Test-Path -LiteralPath $CliZip)) { Invoke-WebRequest -Uri $cliUrl -OutFile $CliZip -UseBasicParsing }
if ((Get-FileHash -LiteralPath $CliZip -Algorithm SHA256).Hash -ne $cliHash) { throw 'Source 2 Viewer CLI: Pruefsumme falsch.' }
Copy-Item -LiteralPath $CliZip -Destination "$root/$assets/Tools/cli-windows-x64.zip"
foreach ($file in 'Start.html','Paketmanager.cmd','Tools/library.py','Tools/export.py','Tools/manager.py','Tools/panel_sync.py') {
    Copy-Item -LiteralPath "$PSScriptRoot/$assets/$file" -Destination "$root/$assets/$file"
}
[IO.Compression.ZipFile]::CreateFromDirectory((Resolve-Path $root).Path, "$((Resolve-Path $root).Path).zip", 'Optimal', $true)
