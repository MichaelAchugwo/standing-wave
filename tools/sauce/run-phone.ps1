#requires -Version 7.0
# Import the user-validated DPAPI credential; expose it only in the Node child environment.
param([Parameter(ValueFromRemainingArguments = $true)][string[]]$RunnerArguments)
$ErrorActionPreference = 'Stop'
$sauceChild = $null
$sauceStart = $null
$sauceCredential = $null
$sauceExitCode = 1
try {
    $sauceDirectory = Join-Path $env:LOCALAPPDATA 'StandingWave\SauceLabs'
    $sauceProfile = Get-Content -Raw -LiteralPath (Join-Path $sauceDirectory 'profile.json') | ConvertFrom-Json
    $sauceCredential = Import-Clixml -LiteralPath (Join-Path $sauceDirectory 'credential.clixml')
    if ($sauceCredential -isnot [PSCredential] -or [string]::IsNullOrWhiteSpace($sauceCredential.UserName)) {
        throw 'Encrypted credential is missing or invalid.'
    }
    if ($sauceProfile.region -notin @('eu-central-1', 'us-west-1')) { throw 'Unsupported Sauce region.' }
    $sauceStart = [Diagnostics.ProcessStartInfo]::new()
    $sauceStart.FileName = (Get-Command node.exe -ErrorAction Stop).Source
    $sauceStart.UseShellExecute = $false
    $sauceStart.CreateNoWindow = $true
    $sauceStart.RedirectStandardOutput = $true
    $sauceStart.RedirectStandardError = $true
    $sauceStart.WorkingDirectory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..'))
    $sauceStart.ArgumentList.Add((Join-Path $PSScriptRoot 'run-phone.mjs'))
    foreach ($sauceArgument in $RunnerArguments) { $sauceStart.ArgumentList.Add($sauceArgument) }
    $sauceStart.Environment['SAUCE_USERNAME'] = $sauceCredential.UserName
    $sauceStart.Environment['SAUCE_ACCESS_KEY'] = $sauceCredential.GetNetworkCredential().Password
    $sauceStart.Environment['SAUCE_REGION'] = $sauceProfile.region
    $sauceChild = [Diagnostics.Process]::Start($sauceStart)
    # Pump both streams without blocking one behind the other or buffering a full run.
    $sauceOutputTask = $sauceChild.StandardOutput.ReadLineAsync()
    $sauceErrorTask = $sauceChild.StandardError.ReadLineAsync()
    while ($null -ne $sauceOutputTask -or $null -ne $sauceErrorTask) {
        if ($null -ne $sauceOutputTask -and $sauceOutputTask.IsCompleted) {
            $sauceLine = $sauceOutputTask.GetAwaiter().GetResult()
            if ($null -eq $sauceLine) { $sauceOutputTask = $null }
            else { Write-Output $sauceLine; $sauceOutputTask = $sauceChild.StandardOutput.ReadLineAsync() }
        }
        if ($null -ne $sauceErrorTask -and $sauceErrorTask.IsCompleted) {
            $sauceLine = $sauceErrorTask.GetAwaiter().GetResult()
            if ($null -eq $sauceLine) { $sauceErrorTask = $null }
            else { Write-Output $sauceLine; $sauceErrorTask = $sauceChild.StandardError.ReadLineAsync() }
        }
        $saucePendingTasks = @($sauceOutputTask, $sauceErrorTask) | Where-Object { $null -ne $_ }
        if ($saucePendingTasks.Count) { $null = [Threading.Tasks.Task]::WaitAny([Threading.Tasks.Task[]]$saucePendingTasks, 1000) }
    }
    $sauceChild.WaitForExit()
    $sauceExitCode = $sauceChild.ExitCode
} catch {
    # Do not print exception objects: provider errors can contain sensitive context.
    Write-Error 'Phone runner could not start. Check the encrypted Sauce account profile, region and Node installation.' -ErrorAction Continue
} finally {
    if ($sauceStart) {
        $null = $sauceStart.Environment.Remove('SAUCE_USERNAME')
        $null = $sauceStart.Environment.Remove('SAUCE_ACCESS_KEY')
        $null = $sauceStart.Environment.Remove('SAUCE_REGION')
    }
    if ($sauceChild) { $sauceChild.Dispose() }
    $sauceCredential = $null
}
exit $sauceExitCode
