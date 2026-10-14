#requires -Version 7.0
# Offline checks with synthetic credentials in a new OS temporary directory.
$ErrorActionPreference = 'Stop'
$module = Import-Module (Join-Path $PSScriptRoot 'account.psm1') -Force -PassThru
$testRoot = Join-Path ([IO.Path]::GetTempPath()) ('standing-wave-sauce-test-' + [Guid]::NewGuid().ToString('N'))
$null = New-Item -ItemType Directory -Path $testRoot
try {
    & $module {
        param($directory)
        $script:requests = 0; $script:failRequest = $false
        function Invoke-RestMethod {
            param($Uri, $Headers, $TimeoutSec, $MaximumRedirection)
            $script:requests++
            if ($Uri -ne 'https://api.eu-central-1.saucelabs.com/v1/rdc/devices' -or $TimeoutSec -ne 45 -or $MaximumRedirection -ne 0 -or !$Headers.Authorization.StartsWith('Basic ')) { throw 'Incorrect request contract.' }
            if ($script:failRequest) { throw 'synthetic-private-response-must-not-be-exposed' }
            return @(@{ id = 'synthetic-device' })
        }
        $credential = [PSCredential]::new('synthetic-user', (ConvertTo-SecureString 'test-only-not-a-real-sauce-key' -AsPlainText -Force))
        $result = Connect-SauceAccount -Credential $credential -Region 'invalid.example' -StorageDirectory $directory
        if ($result.Connected -or $script:requests) { throw 'Invalid region reached network.' }
        $invalid = [PSCredential]::new('invalid:user', $credential.Password)
        $result = Connect-SauceAccount -Credential $invalid -Region 'eu-central-1' -StorageDirectory $directory
        if ($result.Connected -or $script:requests) { throw 'Invalid username reached network.' }
        $result = Connect-SauceAccount -Credential $credential -Region 'eu-central-1' -StorageDirectory $directory
        if (!$result.Connected -or $script:requests -ne 1) { throw 'Synthetic connection failed.' }
        $keyPath = Join-Path $directory 'credential.clixml'; $profilePath = Join-Path $directory 'profile.json'
        $saved = Import-Clixml -LiteralPath $keyPath
        if ($saved.GetNetworkCredential().Password -cne $credential.GetNetworkCredential().Password) { throw 'DPAPI round trip failed.' }
        if ([IO.File]::ReadAllText($keyPath).Contains($credential.GetNetworkCredential().Password)) { throw 'Key stored in plaintext.' }
        if ((Get-Content $profilePath -Raw | ConvertFrom-Json).region -ne 'eu-central-1') { throw 'Wrong saved region.' }
        $beforeKey = (Get-FileHash $keyPath).Hash; $beforeProfile = (Get-FileHash $profilePath).Hash
        $script:failRequest = $true
        $result = Connect-SauceAccount -Credential $credential -Region 'eu-central-1' -StorageDirectory $directory
        if ($result.Connected -or $result.Message.Contains('synthetic-private') -or (Get-FileHash $keyPath).Hash -ne $beforeKey -or (Get-FileHash $profilePath).Hash -ne $beforeProfile) { throw 'Failed request leaked or replaced saved state.' }
        $script:failRequest = $false
        $result = Connect-SauceAccount -Credential $credential -Region 'eu-central-1' -StorageDirectory $keyPath
        if ($result.Connected -or $result.Message -notlike '*Windows could not save*') { throw 'Save failure was not reported.' }
        if (@(Get-ChildItem $directory -Filter '*.pending').Count) { throw 'Temporary credential files remain.' }
        Write-Output 'PASS: input/region validation, request contract, DPAPI round trip, encrypted storage, sanitized request failure, old-record preservation, save failure and temporary-file cleanup. No real account or network used.'
    } $testRoot
} finally {
    $resolved = [IO.Path]::GetFullPath($testRoot)
    $allowed = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\') + '\'
    if (!$resolved.StartsWith($allowed, [StringComparison]::OrdinalIgnoreCase) -or [IO.Path]::GetFileName($resolved) -notlike 'standing-wave-sauce-test-*') { throw 'Unsafe test cleanup path.' }
    Remove-Item -LiteralPath $resolved -Recurse -Force
}
