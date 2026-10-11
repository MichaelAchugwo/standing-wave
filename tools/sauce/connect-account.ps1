# Interactive account connection. Never pass an access key as a command argument.
$ErrorActionPreference = 'Stop'
$Host.UI.RawUI.WindowTitle = 'Sauce Labs - Connect test account'
Write-Host 'Connect Sauce Labs for Standing Wave phone tests.'
Write-Host 'In Sauce Labs, open Account > User Settings and find Username and Access Key.'
Write-Host 'Enter the key here only. Input is hidden; it will not enter shell history.'
Write-Host 'The key is encrypted with Windows DPAPI outside the repository.'
Write-Host ''
$sauceUser = Read-Host 'Sauce Labs username (not email unless it is your username)'
$sauceKey = Read-Host 'Sauce Labs access key' -AsSecureString
$sauceRegion = Read-Host 'Dashboard region: us-west-1 or eu-central-1 [us-west-1]'
if ([string]::IsNullOrWhiteSpace($sauceRegion)) { $sauceRegion = 'us-west-1' }
if ($sauceRegion -notin @('us-west-1', 'eu-central-1')) { throw 'Select the region shown in your Sauce Labs dashboard.' }
$sauceCredential = [PSCredential]::new($sauceUser.Trim(), $sauceKey)
$saucePrivateDir = Join-Path $env:LOCALAPPDATA 'StandingWave\SauceLabs'
try {
    $saucePair = '{0}:{1}' -f $sauceCredential.UserName, $sauceCredential.GetNetworkCredential().Password
    $sauceAuthorization = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($saucePair))
    $null = Invoke-RestMethod -Uri "https://api.$sauceRegion.saucelabs.com/v1/rdc/devices" -Headers @{ Authorization = $sauceAuthorization } -TimeoutSec 45
    $null = New-Item -ItemType Directory -Path $saucePrivateDir -Force
    $sauceCredential | Export-Clixml -LiteralPath (Join-Path $saucePrivateDir 'credential.clixml')
    @{ region = $sauceRegion; connectedAt = [DateTime]::UtcNow.ToString('o') } | ConvertTo-Json | Set-Content -LiteralPath (Join-Path $saucePrivateDir 'profile.json') -Encoding UTF8
    Write-Host 'Connected. You can close this terminal and tell Codex: Connected.' -ForegroundColor Green
} catch {
    $sauceStatus = $_.Exception.Response.StatusCode.value__
    Write-Host "Connection failed (HTTP status: $sauceStatus). Check the username, key and region, then run this helper again." -ForegroundColor Red
    Write-Host 'Connection setup did not complete. Re-run this helper before testing.'
} finally {
    $saucePair = $null
    $sauceAuthorization = $null
    $sauceCredential = $null
    $sauceKey = $null
}
$null = Read-Host 'Press Enter to close'
