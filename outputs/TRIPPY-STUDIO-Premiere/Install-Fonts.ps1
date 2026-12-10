$ErrorActionPreference = 'Stop'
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
  Copy-Item -LiteralPath $source -Destination $dest -Force
  if ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $dest).Hash) { throw "Font copy failed: $family" }
  New-ItemProperty -LiteralPath $registry -Name "$family (TrueType)" -Value $dest -PropertyType String -Force | Out-Null
}
