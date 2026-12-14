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
$registered = @()
foreach ($family in $families.Keys) {
  $source = Join-Path $PSScriptRoot ('panel\fonts\' + $families[$family])
  $dest = Join-Path $target ('TrippyStudio-' + $families[$family])
  if (!(Test-Path -LiteralPath $dest) -or (Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $dest).Hash) { Copy-Item -LiteralPath $source -Destination $dest -Force }
  if ((Get-FileHash -LiteralPath $source).Hash -ne (Get-FileHash -LiteralPath $dest).Hash) { throw "Font copy failed: $family" }
  New-ItemProperty -LiteralPath $registry -Name "$family (TrueType)" -Value $dest -PropertyType String -Force | Out-Null
  $registered += $dest
}
# 0.2.5: Deadlock-Schriften (Gruppe "Deadlock" in der Schriftauswahl).
Get-ChildItem -LiteralPath (Join-Path $PSScriptRoot 'panel\fonts\deadlock') -File | Where-Object { $_.Extension -match '^\.(ttf|otf)$' } | ForEach-Object {
  $dest = Join-Path $target ('TrippyStudio-Deadlock-' + $_.Name)
  if (!(Test-Path -LiteralPath $dest) -or (Get-FileHash -LiteralPath $_.FullName).Hash -ne (Get-FileHash -LiteralPath $dest).Hash) { Copy-Item -LiteralPath $_.FullName -Destination $dest -Force }
  if ((Get-FileHash -LiteralPath $_.FullName).Hash -ne (Get-FileHash -LiteralPath $dest).Hash) { throw "Font copy failed: $($_.Name)" }
  $kind = if ($_.Extension -eq '.otf') { 'OpenType' } else { 'TrueType' }
  New-ItemProperty -LiteralPath $registry -Name "TrippyStudio Deadlock $($_.BaseName) ($kind)" -Value $dest -PropertyType String -Force | Out-Null
  $registered += $dest
}
# A-14: Schriften sofort fuer die laufende Windows-Sitzung registrieren (ohne Ab-/Anmeldung).
if ($registered.Count -gt 0) {
  try {
    if (-not ('TrippyFonts.Native' -as [type])) {
      Add-Type -Namespace TrippyFonts -Name Native -MemberDefinition @'
        [DllImport("gdi32.dll", CharSet = CharSet.Unicode)]
        public static extern int AddFontResourceW(string lpFileName);
        [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        public static extern IntPtr SendMessageTimeout(IntPtr hWnd, uint Msg, UIntPtr wParam, IntPtr lParam, uint fuFlags, uint uTimeout, out UIntPtr lpdwResult);
'@
    }
    foreach ($fontPath in $registered) {
      [void][TrippyFonts.Native]::AddFontResourceW($fontPath)
    }
    $broadcastResult = [UIntPtr]::Zero
    [void][TrippyFonts.Native]::SendMessageTimeout([IntPtr]0xffff, 0x001D, [UIntPtr]::Zero, [IntPtr]::Zero, 0x0002, 2000, [ref]$broadcastResult)
  } catch {
    # Kein Abbruch, falls GDI-Benachrichtigung in eingeschraenkter Sitzung fehlschlaegt.
  }
}
