# Keep the credential in this process/child environment, never in command arguments or logs.
$ErrorActionPreference = 'Stop'
$sauceDirectory = Join-Path $env:LOCALAPPDATA 'StandingWave\SauceLabs'
$sauceProfile = Get-Content -Raw -LiteralPath (Join-Path $sauceDirectory 'profile.json') | ConvertFrom-Json
$sauceCredential = Import-Clixml -LiteralPath (Join-Path $sauceDirectory 'credential.clixml')
$sauceExecutable = Join-Path $sauceDirectory 'tools\sauce-connect.exe'
$env:SAUCE_USERNAME = $sauceCredential.UserName
$env:SAUCE_ACCESS_KEY = $sauceCredential.GetNetworkCredential().Password
$sauceRegion = $sauceProfile.region -replace '-1$', ''
try {
    & $sauceExecutable run --region $sauceRegion --tunnel-name 'standing-wave-preflight' --tunnel-domains '^benchmark\.standing-wave\.test$' --deny-domains 'all,-^benchmark\.standing-wave\.test$' --tls-resign-domains '^benchmark\.standing-wave\.test$' --cacert-file (Join-Path $sauceDirectory 'benchmark.pem') --proxy 'http://127.0.0.1:8033' --proxy-localhost allow --api-address '127.0.0.1:8032' --log-level error --log-http none
    exit $LASTEXITCODE
} finally {
    Remove-Item Env:SAUCE_USERNAME -ErrorAction SilentlyContinue
    Remove-Item Env:SAUCE_ACCESS_KEY -ErrorAction SilentlyContinue
    $sauceCredential = $null
}
