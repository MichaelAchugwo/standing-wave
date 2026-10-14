#requires -Version 7.0
# Creates a credential-free shortcut. The private window collects account details.
param([switch]$Open)
$ErrorActionPreference = 'Stop'
$scriptPath = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot 'connect-window.ps1'))
$pwshPath = (Get-Command pwsh.exe -ErrorAction Stop).Source
$desktopPath = [Environment]::GetFolderPath('Desktop')
$shortcutPath = Join-Path $desktopPath 'Standing Wave - Connect Sauce Labs.lnk'
$shell = New-Object -ComObject WScript.Shell
$shortcut = $shell.CreateShortcut($shortcutPath)
if ((Test-Path -LiteralPath $shortcutPath) -and $shortcut.Arguments -notlike '*connect-window.ps1*') { throw 'An unrelated shortcut already has this name.' }
$shortcut.TargetPath = $pwshPath
$shortcut.Arguments = '-NoProfile -STA -WindowStyle Hidden -File "' + $scriptPath + '"'
$shortcut.WorkingDirectory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
$shortcut.Description = 'Connect your Sauce Labs account for Standing Wave phone tests'
$shortcut.IconLocation = "$env:SystemRoot\System32\shell32.dll,13"
$shortcut.Save()
Write-Output "Desktop shortcut ready: $shortcutPath"
if ($Open) { Start-Process -FilePath $pwshPath -ArgumentList @('-NoProfile', '-STA', '-File', ('"' + $scriptPath + '"')) -WindowStyle Hidden }
