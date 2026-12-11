$ErrorActionPreference = 'Stop'
# 0.2.5: Bereits installierte, unveraenderte Schriften werden nicht neu kopiert (sie sind gesperrt, solange Premiere laeuft).
$target = Join-Path ([Environment]::GetFolderPath('LocalApplicationData')) 'Microsoft\Windows\Fonts'
$registry = 'HKCU:\Software\Microsoft\Windows NT\CurrentVersion\Fonts'
New-Item -ItemType Directory -Force -Path $target | Out-Null
if (!(Test-Path $registry)) { New-Item $registry -Force | Out-Null }
$families = [ordered]@{
  'Anton' = 'Anton-Regular.ttf'
  'Luckiest Guy' = 'LuckiestGuy-Regular.ttf'
  'Poppins' = 'Poppins-Regular.ttf'
  'Roboto' = 'Roboto[wdth,wght].ttf'
  'Roboto Italic' = 'Roboto-Italic[wdth,wght].ttf'
}
foreach ($family in $families.Keys) {
  $source = Join-Path $PSScriptRoot ('panel\fonts\' + $families[$family])
  $dest = Join-Path $target ('TrippyStudio-' + $families[$family])
  if (!(Test-Path -LiteralPath $dest) -or (Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $dest).Hash) { Copy-Item -LiteralPath $source -Destination $dest -Force }
  if ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $dest).Hash) { throw "Font copy failed: $family" }
  New-ItemProperty -LiteralPath $registry -Name "$family (TrueType)" -Value $dest -PropertyType String -Force | Out-Null
}
# 0.2.5: Deadlock-Schriften (Gruppe "Deadlock" in der Schriftauswahl).
Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'panel\fonts\deadlock') -File | Where-Object { $_.Extension -match '^\.(ttf|otf)$' } | ForEach-Object {
  $dest = Join-Path $target ('TrippyStudio-Deadlock-' + $_.Name)
  if (!(Test-Path -LiteralPath $dest) -or (Get-FileHash -LiteralPath $_.FullName).Hash -ne (Get-FileHash -LiteralPath $dest).Hash) { Copy-Item -LiteralPath $_.FullName -Destination $dest -Force }
  if ((Get-FileHash -LiteralPath $_.FullName).Hash -ne (Get-FileHash -LiteralPath $dest).Hash) { throw "Font copy failed: $($_.Name)" }
  $kind = if ($_.Extension -eq '.otf') { 'OpenType' } else { 'TrueType' }
  New-ItemProperty -LiteralPath $registry -Name "TrippyStudio Deadlock $($_.BaseName) ($kind)" -Value $dest -PropertyType String -Force | Out-Null
}
