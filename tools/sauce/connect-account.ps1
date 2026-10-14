# Interactive terminal fallback. Never pass an access key as a command argument.
$ErrorActionPreference = 'Stop'
Import-Module (Join-Path $PSScriptRoot 'account.psm1') -Force
$Host.UI.RawUI.WindowTitle = 'Sauce Labs - Connect test account'
Write-Host 'Connect Sauce Labs for Standing Wave phone tests.'
Write-Host 'Find your Username and Access Key in Account > User Settings.'
Write-Host 'Enter the key here only. It is hidden and encrypted outside the repository.'
Write-Host ''
$sauceKey = $null; $sauceCredential = $null
try {
    $sauceUser = Read-Host 'Sauce Labs username'
    $sauceKey = Read-Host 'Sauce Labs access key' -AsSecureString
    $sauceRegion = Read-Host 'Region: eu-central-1 or us-west-1 [eu-central-1]'
    if ([string]::IsNullOrWhiteSpace($sauceRegion)) { $sauceRegion = 'eu-central-1' }
    if ([string]::IsNullOrWhiteSpace($sauceUser) -or !$sauceKey.Length) { throw 'Missing account details.' }
    $sauceCredential = [PSCredential]::new($sauceUser.Trim(), $sauceKey)
    $result = Connect-SauceAccount -Credential $sauceCredential -Region $sauceRegion
    Write-Host $result.Message -ForegroundColor $(if ($result.Connected) { 'Green' } else { 'Red' })
} catch { Write-Host 'Connection setup did not complete. Run the helper again and enter both account details.' -ForegroundColor Red }
finally { $sauceCredential = $null; $sauceKey = $null }
$null = Read-Host 'Press Enter to close'
