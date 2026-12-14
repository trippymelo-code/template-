param([switch]$ToolsOnly,[switch]$PrintFolders)
$ErrorActionPreference='Stop'
$desktop=[Environment]::GetFolderPath('DesktopDirectory','DoNotVerify')
$downloads=[Microsoft.Win32.Registry]::GetValue('HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Explorer\User Shell Folders','{374DE290-123F-4565-9164-39C4925E467B}',$null)
if (!$downloads) {$downloads=Join-Path $env:USERPROFILE 'Downloads'}
if ($env:TRIPPY_DESKTOP) {$desktop=$env:TRIPPY_DESKTOP}
if ($env:TRIPPY_DOWNLOADS) {$downloads=$env:TRIPPY_DOWNLOADS}
foreach ($folder in $desktop,$downloads) {
    if (!$folder -or ![IO.Path]::IsPathRooted($folder)) {throw 'Windows-Ordner nicht gefunden.'}
}
if ($PrintFolders) {
    "TRIPPY_DESKTOP=$desktop"
    "TRIPPY_DOWNLOADS=$downloads"
    return
}
$base=[IO.Path]::GetFullPath((Join-Path $desktop 'TRIPPY STUDIO - Lokale Daten'))
$studio=[IO.Path]::GetFullPath((Join-Path $base '01 Studio'))
function Assert-StudioDirectory([string]$folder) {
    if (Test-Path -LiteralPath $folder) {
        $item=Get-Item -LiteralPath $folder -Force
        if (!$item.PSIsContainer -or ($item.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
            throw "Kein normaler Ordner: $folder"
        }
    }
}
function Move-StudioData($old,$target,$marker,[switch]$Hide,[switch]$Panel,[switch]$Check) {
    $old=[IO.Path]::GetFullPath($old)
    $target=[IO.Path]::GetFullPath($target)
    if (!$target.StartsWith("$studio\",[StringComparison]::OrdinalIgnoreCase)) {throw $target}
    Assert-StudioDirectory (Split-Path -LiteralPath $target)
    Assert-StudioDirectory $target
    $source=Get-Item -LiteralPath $old -Force -ErrorAction SilentlyContinue
    if ($source -and ($source.Attributes -band [IO.FileAttributes]::ReparsePoint)) {
        if ($source.LinkType -ne 'Junction' -or @($source.Target)[0] -ne $target -or ![IO.Directory]::Exists($target)) {throw "Verweis pruefen: $old"}
        return
    }
    if ($source) {
        if ($source.FullName -ne $old -or !$source.PSIsContainer -or ($marker -and !(Test-Path -LiteralPath (Join-Path $old $marker) -PathType Leaf))) {throw "Unbekannter Inhalt: $old"}
        if (Test-Path -LiteralPath $target) {throw "Beide Ordner enthalten Daten. Bitte zuerst vergleichen: $old und $target"}
        if ([IO.Path]::GetPathRoot($old) -ne [IO.Path]::GetPathRoot($target)) {throw "Anderes Laufwerk: $old"}
    }
    if ($Check -or (!$source -and !$Panel)) {return}
    [IO.Directory]::CreateDirectory((Split-Path -LiteralPath $target)) | Out-Null
    [IO.Directory]::CreateDirectory((Split-Path -LiteralPath $old)) | Out-Null
    if ($source) {
        [IO.Directory]::Move($old,$target)
    } else {
        [IO.Directory]::CreateDirectory($target) | Out-Null
    }
    try {
        New-Item -ItemType Junction -Path $old -Target $target -ErrorAction Stop | Out-Null
    } catch {
        if ($source -and !(Test-Path -LiteralPath $old)) {[IO.Directory]::Move($target,$old)}
        throw
    }
    if ($Hide) {
        [IO.File]::SetAttributes($target,([IO.File]::GetAttributes($target) -band (-bnot [IO.FileAttributes]::Hidden)))
        [IO.File]::SetAttributes($old,([IO.File]::GetAttributes($old) -bor [IO.FileAttributes]::Hidden))
    }
}
Assert-StudioDirectory $base
Assert-StudioDirectory $studio
$tools=@{'07 Meme Library'='import.cjs';'08 Deadlock Essentials'='Tools\panel_sync.py';'09 Sound Library'='import.cjs';'trippy-exporter'='.trippy-exporter'}
if (!$ToolsOnly -and (Get-Process 'Adobe Premiere Pro' -ErrorAction SilentlyContinue)) {throw 'Bitte Premiere zuerst schliessen.'}
foreach ($checkOnly in $true,$false) {
    foreach ($name in $tools.Keys) {
        $dest=Join-Path $studio $name
        if ($name -eq 'trippy-exporter' -and (Test-Path -LiteralPath $dest) -and !(Test-Path -LiteralPath "$dest\.trippy-exporter")) {throw "Exporter-Ziel belegt: $dest"}
        Move-StudioData "$base\$name" $dest $tools[$name] -Hide -Check:$checkOnly
    }
    if (!$ToolsOnly) {
        Assert-StudioDirectory "$studio\Presets"
        $cep=Join-Path $env:APPDATA 'Adobe\CEP\extensions\TrippyStudio'
        Move-StudioData $cep "$studio\Premiere-Panel" 'TrippyStudio.id' -Panel -Check:$checkOnly
        Move-StudioData "$env:USERPROFILE\Documents\Adobe\Premiere Pro\26.0\TRIPPY STUDIO Medien" "$studio\Short-Medien\Premiere 26" '' -Check:$checkOnly
    }
}
if (!$ToolsOnly) {
    foreach ($dir in 'Presets','Short-Medien') {
        Assert-StudioDirectory "$studio\$dir"
        [IO.Directory]::CreateDirectory("$studio\$dir") | Out-Null
    }
}