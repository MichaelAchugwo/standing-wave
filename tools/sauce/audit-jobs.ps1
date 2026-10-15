#requires -Version 7.0
# Read-only cleanup evidence. Never print credentials, job IDs or raw responses.
param([string]$OutputPath = 'artifacts/sauce/full-solver-job-audit.json')
$ErrorActionPreference = 'Stop'
$sauceCredential = $null
try {
    $sauceDirectory = Join-Path $env:LOCALAPPDATA 'StandingWave/SauceLabs'
    $sauceProfile = Get-Content -Raw -LiteralPath (Join-Path $sauceDirectory 'profile.json') | ConvertFrom-Json
    if ($sauceProfile.region -notin @('eu-central-1', 'us-west-1')) { throw 'Unsupported region' }
    $sauceCredential = Import-Clixml -LiteralPath (Join-Path $sauceDirectory 'credential.clixml')
    $sauceResponse = Invoke-RestMethod -Uri "https://api.$($sauceProfile.region).saucelabs.com/v1/rdc/jobs?limit=100" -Authentication Basic -Credential $sauceCredential
    $sauceJobs = @($sauceResponse.entities | Where-Object { ($_.name -like 'Standing Wave full solver*' -or $_.name -like 'Standing Wave room solver*' -or $_.name -like 'Standing Wave monster-floors solver*') } | Select-Object name,status,consolidated_status,start_time,end_time,device_name)
    $sauceAudit = [ordered]@{ checkedAt=[DateTime]::UtcNow.ToString('o'); scope='Matching full-solver/room/monster-floor jobs in the latest 100 RDC results'; count=$sauceJobs.Count; active=@($sauceJobs | Where-Object { $_.status -notin @('complete','passed','failed','error','stopped','finished') -or -not $_.end_time }).Count; jobs=$sauceJobs }
    $sauceTarget = [IO.Path]::GetFullPath($OutputPath)
    $null = [IO.Directory]::CreateDirectory([IO.Path]::GetDirectoryName($sauceTarget))
    $sauceAudit | ConvertTo-Json -Depth 5 | Set-Content -LiteralPath $sauceTarget -Encoding utf8
    [ordered]@{count=$sauceAudit.count;active=$sauceAudit.active;output=$sauceTarget} | ConvertTo-Json
} catch {
    Write-Error 'Sanitized Sauce inventory request failed; no cleanup conclusion is available.' -ErrorAction Continue
    exit 1
} finally { $sauceCredential=$null; $sauceResponse=$null }
