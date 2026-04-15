$WshShell = New-Object -ComObject WScript.Shell
$ShortcutName = "Lancer DesIAgn Renovaction Pr" + [char]0x00E9 + "vost.lnk"
$ShortcutPath = Join-Path $PSScriptRoot $ShortcutName
$IconPath = Join-Path $PSScriptRoot "DesIAgnRenovactionPrevost.ico"

$Shortcut = $WshShell.CreateShortcut($ShortcutPath)
$Shortcut.TargetPath = (Join-Path $PSScriptRoot "..\start-software.bat")
$Shortcut.WorkingDirectory = (Join-Path $PSScriptRoot "..")
$Shortcut.IconLocation = "$IconPath,0"
$Shortcut.Save()