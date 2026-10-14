#requires -Version 7.0
param([switch]$CheckLayout)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
[Windows.Forms.Application]::EnableVisualStyles()
$form = [Windows.Forms.Form]::new()
$form.Text = 'Standing Wave - Connect Sauce Labs'
$form.AutoScaleMode = 'None'
$form.ClientSize = [Drawing.Size]::new(500, 440)
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'FixedDialog'
$form.MaximizeBox = $false
$form.Font = [Drawing.Font]::new('Segoe UI', 10)
function Add-Label([string]$Text, [int]$Y, [int]$Height = 25) {
    $label = [Windows.Forms.Label]::new(); $label.Text = $Text
    $label.SetBounds(24, $Y, 452, $Height); $form.Controls.Add($label); return $label
}
$null = Add-Label 'Connect for real Android and iPhone tests.' 20
$null = Add-Label '1. Open settings. Copy your username and access key.' 54
$settings = [Windows.Forms.LinkLabel]::new(); $settings.Text = 'Open Sauce account settings'
$settings.SetBounds(24, 83, 350, 27); $form.Controls.Add($settings)
$null = Add-Label '2. Paste them here. Your access key stays hidden.' 121
$null = Add-Label 'Username' 157
$username = [Windows.Forms.TextBox]::new(); $username.SetBounds(130, 154, 346, 30); $username.MaxLength = 256; $form.Controls.Add($username)
$null = Add-Label 'Access key' 199
$key = [Windows.Forms.TextBox]::new(); $key.SetBounds(130, 196, 346, 30); $key.MaxLength = 512; $key.UseSystemPasswordChar = $true; $form.Controls.Add($key)
$null = Add-Label 'Region' 241
$region = [Windows.Forms.ComboBox]::new(); $region.SetBounds(130, 238, 346, 30)
$region.DropDownStyle = 'DropDownList'; $null = $region.Items.Add('Europe (eu-central-1)'); $null = $region.Items.Add('US West (us-west-1)'); $region.SelectedIndex = 0; $form.Controls.Add($region)
$connect = [Windows.Forms.Button]::new(); $connect.Text = 'Connect'; $connect.SetBounds(130, 282, 140, 38); $form.Controls.Add($connect)
$close = [Windows.Forms.Button]::new(); $close.Text = 'Close'; $close.SetBounds(336, 282, 140, 38); $form.Controls.Add($close)
$status = Add-Label 'Encrypted on this Windows account, outside the game folder. This only checks your account; it does not start a phone test.' 339 75
$settings.TabIndex = 0; $username.TabIndex = 1; $key.TabIndex = 2; $region.TabIndex = 3; $connect.TabIndex = 4; $close.TabIndex = 5
$form.AcceptButton = $connect; $form.CancelButton = $close
$script:sauceWorker = $null; $script:saucePending = $null
$modulePath = Join-Path $PSScriptRoot 'account.psm1'
$settings.Add_LinkClicked({
    $url = if ($region.SelectedIndex -eq 0) { 'https://app.eu-central-1.saucelabs.com/user-settings' } else { 'https://app.saucelabs.com/user-settings' }
    try { Start-Process $url } catch { $status.Text = 'Open saucelabs.com in your browser, then Account > User Settings.' }
})
$timer = [Windows.Forms.Timer]::new(); $timer.Interval = 200
$connect.Add_Click({
    if ($script:saucePending) { return }
    if ([string]::IsNullOrWhiteSpace($username.Text) -or [string]::IsNullOrWhiteSpace($key.Text)) {
        $status.ForeColor = [Drawing.Color]::Firebrick; $status.Text = 'Paste both the Sauce username and access key before connecting.'; return
    }
    $secureKey = ConvertTo-SecureString $key.Text.Trim() -AsPlainText -Force
    $credential = [PSCredential]::new($username.Text.Trim(), $secureKey)
    $key.Clear(); $secureKey = $null
    $selectedRegion = if ($region.SelectedIndex -eq 0) { 'eu-central-1' } else { 'us-west-1' }
    $connect.Enabled = $false; $close.Enabled = $false; $username.Enabled = $false; $key.Enabled = $false; $region.Enabled = $false; $settings.Enabled = $false
    $status.ForeColor = [Drawing.Color]::Black; $status.Text = 'Checking your account and saving it securely... This can take up to 45 seconds.'
    try {
        $script:sauceWorker = [PowerShell]::Create()
        $null = $script:sauceWorker.AddScript('param($modulePath, $credential, $region) Import-Module $modulePath -ErrorAction Stop; Connect-SauceAccount -Credential $credential -Region $region').AddArgument($modulePath).AddArgument($credential).AddArgument($selectedRegion)
        $script:saucePending = $script:sauceWorker.BeginInvoke()
        $timer.Start()
    } catch {
        if ($script:sauceWorker) { $script:sauceWorker.Dispose() }; $script:sauceWorker = $null
        $connect.Enabled = $true; $close.Enabled = $true; $username.Enabled = $true; $key.Enabled = $true; $region.Enabled = $true; $settings.Enabled = $true
        $status.ForeColor = [Drawing.Color]::Firebrick; $status.Text = 'Could not start the connection check. Close this window and try again.'
    } finally { $credential = $null }
})
$timer.Add_Tick({
    if (!$script:saucePending -or !$script:saucePending.IsCompleted) { return }
    $timer.Stop()
    try {
        $result = @($script:sauceWorker.EndInvoke($script:saucePending))
        if ($script:sauceWorker.HadErrors -or $result.Count -ne 1) { throw 'Connection helper failed.' }
        $status.Text = $result[0].Message
        $status.ForeColor = if ($result[0].Connected) { [Drawing.Color]::DarkGreen } else { [Drawing.Color]::Firebrick }
    } catch { $status.ForeColor = [Drawing.Color]::Firebrick; $status.Text = 'The connection check failed. Paste the key again and retry.' }
    finally {
        $script:sauceWorker.Dispose(); $script:sauceWorker = $null; $script:saucePending = $null
        $connect.Enabled = $true; $close.Enabled = $true; $username.Enabled = $true; $key.Enabled = $true; $region.Enabled = $true; $settings.Enabled = $true
    }
})
$close.Add_Click({ $form.Close() })
$form.Add_FormClosing({ param($sender, $eventArgs) if ($script:saucePending) { $eventArgs.Cancel = $true } })
$form.ClientSize = [Drawing.Size]::new(500, 440)
try {
    if ($CheckLayout) {
        if (!$key.UseSystemPasswordChar -or $region.SelectedIndex -ne 0 -or $key.Text.Length -or $username.Text.Length) { throw 'Unsafe initial prompt.' }
        $form.Show(); [Windows.Forms.Application]::DoEvents(); $form.PerformLayout()
        foreach ($control in $form.Controls) { if ($control.Right -gt $form.ClientSize.Width -or $control.Bottom -gt $form.ClientSize.Height) { throw ("A prompt control is clipped: {0}; client {1}; bounds {2}" -f $control.GetType().Name, $form.ClientSize, $control.Bounds) } }
        $bitmap = [Drawing.Bitmap]::new($form.Width, $form.Height)
        try {
            $form.DrawToBitmap($bitmap, [Drawing.Rectangle]::new(0, 0, $form.Width, $form.Height))
            $directory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\artifacts'))
            $null = New-Item -ItemType Directory -Path $directory -Force
            $bitmap.Save((Join-Path $directory 'sauce-connect-layout.png'))
        } finally { $bitmap.Dispose() }
        # Blank-form validation only: never connect, decrypt an existing key or capture user input.
        $connect.PerformClick()
        if ($script:saucePending -or $status.Text -notlike 'Paste both*') { throw 'Blank-input validation failed.' }
        # Exercise the actual asynchronous UI path with an invalid synthetic username.
        # The helper rejects it before any HTTP or credential-file access.
        $username.Text = 'invalid:synthetic'; $key.Text = 'test-only-not-a-real-sauce-key'; $connect.PerformClick()
        $deadline = [DateTime]::UtcNow.AddSeconds(10)
        while ($script:saucePending -and [DateTime]::UtcNow -lt $deadline) { [Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 20 }
        if ($script:saucePending -or !$connect.Enabled -or $key.Text.Length -or $status.Text -notlike 'Enter your Sauce username*') { throw 'Asynchronous invalid-input recovery failed.' }
        $username.Clear()
        Write-Output 'Prompt layout, masked/cleared key, blank-input rejection and asynchronous recovery passed; no account request made.'
    } else { $null = $form.ShowDialog() }
} finally { $key.Clear(); $timer.Dispose(); $form.Dispose() }
