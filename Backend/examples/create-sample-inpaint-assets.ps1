param(
    [string]$OutputDir = ".\examples\generated"
)

Add-Type -AssemblyName System.Drawing

if (-not (Test-Path $OutputDir)) {
    New-Item -ItemType Directory -Path $OutputDir | Out-Null
}

$resolvedOutputDir = (Resolve-Path $OutputDir).Path

$sourcePath = Join-Path $resolvedOutputDir "source-room.png"
$maskPath = Join-Path $resolvedOutputDir "source-room-mask.png"

$bitmap = New-Object System.Drawing.Bitmap 512, 512
$graphics = [System.Drawing.Graphics]::FromImage($bitmap)
$graphics.Clear([System.Drawing.Color]::FromArgb(236, 230, 220))

$floorBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(201, 188, 170))
$wallBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(248, 246, 241))
$counterBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(156, 123, 88))
$sinkBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::FromArgb(245, 245, 245))

$graphics.FillRectangle($wallBrush, 0, 0, 512, 330)
$graphics.FillRectangle($floorBrush, 0, 330, 512, 182)
$graphics.FillRectangle($counterBrush, 120, 220, 280, 110)
$graphics.FillEllipse($sinkBrush, 210, 245, 100, 50)

$floorBrush.Dispose()
$wallBrush.Dispose()
$counterBrush.Dispose()
$sinkBrush.Dispose()
$graphics.Dispose()
$bitmap.Save($sourcePath, [System.Drawing.Imaging.ImageFormat]::Png)
$bitmap.Dispose()

$maskBitmap = New-Object System.Drawing.Bitmap 512, 512
$maskGraphics = [System.Drawing.Graphics]::FromImage($maskBitmap)
$maskGraphics.Clear([System.Drawing.Color]::Black)
$whiteBrush = New-Object System.Drawing.SolidBrush ([System.Drawing.Color]::White)
$maskGraphics.FillRectangle($whiteBrush, 120, 220, 280, 110)
$whiteBrush.Dispose()
$maskGraphics.Dispose()
$maskBitmap.Save($maskPath, [System.Drawing.Imaging.ImageFormat]::Png)
$maskBitmap.Dispose()

Write-Output ("SOURCE=" + (Resolve-Path $sourcePath))
Write-Output ("MASK=" + (Resolve-Path $maskPath))