# Shared by the private desktop prompt and terminal fallback. Never log raw HTTP errors.
function Connect-SauceAccount {
    param(
        [Parameter(Mandatory)][PSCredential]$Credential,
        [Parameter(Mandatory)][string]$Region,
        [string]$StorageDirectory = (Join-Path $env:LOCALAPPDATA 'StandingWave\SauceLabs')
    )
    $ErrorActionPreference = 'Stop'
    if ($Region -notin @('eu-central-1', 'us-west-1')) {
        return [pscustomobject]@{ Connected = $false; Message = 'Choose Europe or US West.' }
    }
    if ([string]::IsNullOrWhiteSpace($Credential.UserName) -or $Credential.UserName.Length -gt 256 -or $Credential.UserName -match '[:\s\x00-\x1f]' -or $Credential.Password.Length -lt 1 -or $Credential.Password.Length -gt 512) {
        return [pscustomobject]@{ Connected = $false; Message = 'Enter your Sauce username and access key from Account > User Settings.' }
    }
    $pair = $null; $authorization = $null; $pendingKey = $null; $pendingProfile = $null; $stage = 'check'
    try {
        $pair = '{0}:{1}' -f $Credential.UserName, $Credential.GetNetworkCredential().Password
        $authorization = 'Basic ' + [Convert]::ToBase64String([Text.Encoding]::UTF8.GetBytes($pair))
        $null = Invoke-RestMethod -Uri "https://api.$Region.saucelabs.com/v1/rdc/devices" -Headers @{ Authorization = $authorization } -TimeoutSec 45 -MaximumRedirection 0
        $stage = 'save'
        $null = New-Item -ItemType Directory -Path $StorageDirectory -Force
        $suffix = [Guid]::NewGuid().ToString('N')
        $pendingKey = Join-Path $StorageDirectory "credential-$suffix.pending"
        $pendingProfile = Join-Path $StorageDirectory "profile-$suffix.pending"
        $Credential | Export-Clixml -LiteralPath $pendingKey
        # Confirm this Windows user can decrypt the new record before replacing the old one.
        $roundTrip = Import-Clixml -LiteralPath $pendingKey
        if ($roundTrip -isnot [PSCredential] -or $roundTrip.UserName -cne $Credential.UserName -or $roundTrip.GetNetworkCredential().Password -cne $Credential.GetNetworkCredential().Password) { throw 'Credential round trip failed.' }
        $roundTrip = $null
        @{ region = $Region; connectedAt = [DateTime]::UtcNow.ToString('o') } | ConvertTo-Json | Set-Content -LiteralPath $pendingProfile -Encoding UTF8
        Move-Item -LiteralPath $pendingKey -Destination (Join-Path $StorageDirectory 'credential.clixml') -Force
        Move-Item -LiteralPath $pendingProfile -Destination (Join-Path $StorageDirectory 'profile.json') -Force
        return [pscustomobject]@{ Connected = $true; Message = 'Connected. You can close this window and tell Codex: Connected.' }
    } catch {
        $status = 0
        if ($_.Exception.Response -and $_.Exception.Response.StatusCode) { $status = [int]$_.Exception.Response.StatusCode }
        $message = if ($stage -eq 'save') { 'The account checked successfully, but Windows could not save it. Close this window and try again.' }
            elseif ($status -eq 401 -or $status -eq 403) { 'Sauce rejected the connection. Check the username, access key and selected region, then try again.' }
            else { 'Could not reach Sauce Labs. Check your connection and selected region, then try again.' }
        return [pscustomobject]@{ Connected = $false; Message = $message }
    } finally {
        $pair = $null; $authorization = $null; $roundTrip = $null
        foreach ($pending in @($pendingKey, $pendingProfile)) {
            if ($pending -and (Test-Path -LiteralPath $pending)) { Remove-Item -LiteralPath $pending -Force -ErrorAction SilentlyContinue }
        }
    }
}
Export-ModuleMember -Function Connect-SauceAccount
