param([Parameter(Mandatory=$true)][string]$FontPath)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Drawing
$fonts = New-Object Drawing.Text.PrivateFontCollection
$fonts.AddFontFile((Resolve-Path $FontPath).Path)
$atlas = [ordered]@{}
$fmt = [Drawing.StringFormat]::GenericTypographic
$font = New-Object Drawing.Font($fonts.Families[0],64,[Drawing.FontStyle]::Bold,[Drawing.GraphicsUnit]::Pixel)
foreach($code in (@(32..126) + @(160..255) + @(8211,8212,8216,8217,8220,8221,8230,8364))) {
 $bitmap = New-Object Drawing.Bitmap(112,96)
 $g = [Drawing.Graphics]::FromImage($bitmap)
 $g.TextRenderingHint = 'AntiAliasGridFit'
 $letter = [string][char]$code
 $g.DrawString($letter,$font,[Drawing.Brushes]::White,3,0,$fmt)
 $advance = [Math]::Max(1,[Math]::Round($g.MeasureString($letter,$font,180,$fmt).Width))
 if($code -in 32,160){$advance=16}
 $runs = New-Object 'Collections.Generic.List[byte]'
 for($y=0;$y -lt 96;$y++){
  $x=0
  while($x -lt 112){
   $alpha=$bitmap.GetPixel($x,$y).A
   if($alpha -eq 0){$x++;continue}
   $begin=$x
   while($x -lt 112 -and $bitmap.GetPixel($x,$y).A -eq $alpha){$x++}
   $runs.Add([byte]$y);$runs.Add([byte]$begin);$runs.Add([byte]($x-$begin));$runs.Add([byte]$alpha)
  }
 }
 $atlas[[string]$code]=@($advance,[Convert]::ToBase64String($runs.ToArray()))
 $g.Dispose();$bitmap.Dispose()
}
$target=Join-Path $PSScriptRoot '../assets/glyphs.json'
[IO.File]::WriteAllText($target,($atlas | ConvertTo-Json -Compress),[Text.UTF8Encoding]::new($false))
$font.Dispose();$fonts.Dispose()

