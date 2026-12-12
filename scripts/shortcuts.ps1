# Creates "Desktop Clock" shortcuts (Start Menu and Desktop) that start the app
# without a terminal window. Run again any time; it overwrites the old shortcuts.
#   powershell -ExecutionPolicy Bypass -File scripts\shortcuts.ps1            # both
#   powershell -ExecutionPolicy Bypass -File scripts\shortcuts.ps1 -NoDesktop # Start Menu only
#   powershell -ExecutionPolicy Bypass -File scripts\shortcuts.ps1 -Remove    # delete them
param([switch]$NoDesktop, [switch]$Remove)
$ErrorActionPreference = 'Stop'

$root = Split-Path -Parent $PSScriptRoot
$electron = Join-Path $root 'node_modules\electron\dist\electron.exe'
$icon = Join-Path $root 'assets\icon.ico'

$targets = @([Environment]::GetFolderPath('Programs'))
if (-not $NoDesktop) { $targets += [Environment]::GetFolderPath('Desktop') }

foreach ($dir in $targets) {
  $lnk = Join-Path $dir 'Desktop Clock.lnk'
  if ($Remove) {
    if (Test-Path $lnk) { Remove-Item $lnk -Confirm:$false; "Removed $lnk" }
    continue
  }
  if (-not (Test-Path $electron)) { throw "Electron not found at $electron. Run 'npm install' first." }
  $s = (New-Object -ComObject WScript.Shell).CreateShortcut($lnk)
  $s.TargetPath = $electron
  $s.Arguments = '"' + $root + '"'
  $s.WorkingDirectory = $root
  $s.Description = 'Transparent desktop clock'
  if (Test-Path $icon) { $s.IconLocation = "$icon,0" }
  $s.Save()
  "Created $lnk"
}
