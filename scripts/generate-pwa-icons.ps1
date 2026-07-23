$root = Split-Path $PSScriptRoot -Parent
$iconsDir = Join-Path $root "public\icons"
New-Item -ItemType Directory -Force -Path $iconsDir | Out-Null
Add-Type -AssemblyName System.Drawing

function Save-ImisIcon {
  param([int]$Size, [string]$Path)
  $bmp = New-Object System.Drawing.Bitmap $Size, $Size
  $g = [System.Drawing.Graphics]::FromImage($bmp)
  $g.SmoothingMode = "AntiAlias"
  $g.Clear([System.Drawing.Color]::FromArgb(15, 56, 96))
  $brush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(215, 240, 255))
  $g.FillEllipse($brush, [int]($Size * 0.28), [int]($Size * 0.18), [int]($Size * 0.22), [int]($Size * 0.22))
  $font = New-Object System.Drawing.Font("Segoe UI", [single]($Size * 0.09), [System.Drawing.FontStyle]::Bold)
  $sf = New-Object System.Drawing.StringFormat
  $sf.Alignment = "Center"
  $g.DrawString("IMIS", $font, $brush, [single]($Size / 2), [single]($Size * 0.82), $sf)
  $bmp.Save($Path, [System.Drawing.Imaging.ImageFormat]::Png)
  $g.Dispose()
  $bmp.Dispose()
}

Save-ImisIcon -Size 192 -Path (Join-Path $iconsDir "icon-192.png")
Save-ImisIcon -Size 512 -Path (Join-Path $iconsDir "icon-512.png")
Write-Host "Created PWA icons in $iconsDir"
