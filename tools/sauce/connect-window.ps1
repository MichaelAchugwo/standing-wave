#requires -Version 7.0
param([switch]$CheckLayout)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Drawing
$null = [Windows.Forms.Application]::SetHighDpiMode([Windows.Forms.HighDpiMode]::PerMonitorV2)
[Windows.Forms.Application]::EnableVisualStyles()
$form = [Windows.Forms.Form]::new()
$form.Text = 'Standing Wave - Connect Sauce Labs'
$form.AutoScaleMode = 'Dpi'
$form.StartPosition = 'CenterScreen'
$form.FormBorderStyle = 'Sizable'
$form.MaximizeBox = $true
$form.Font = [Drawing.Font]::new('Segoe UI', 24, [Drawing.FontStyle]::Regular, [Drawing.GraphicsUnit]::Pixel)
$screenArea = [Windows.Forms.Screen]::PrimaryScreen.WorkingArea
$form.ClientSize = [Drawing.Size]::new([Math]::Min(760, $screenArea.Width - 40), [Math]::Min(840, $screenArea.Height - 80))
$form.MinimumSize = [Drawing.Size]::new([Math]::Min(420, $screenArea.Width), [Math]::Min(480, $screenArea.Height))
$scroll = [Windows.Forms.Panel]::new(); $scroll.Dock = 'Fill'; $scroll.AutoScroll = $true; $form.Controls.Add($scroll)
$content = [Windows.Forms.Panel]::new(); $scroll.Controls.Add($content)
$script:sauceRows = [Collections.Generic.List[Windows.Forms.Control]]::new()
function Add-Row([Windows.Forms.Control]$Control) {
    $content.Controls.Add($Control); $script:sauceRows.Add($Control); return $Control
}
function Add-Label([string]$Text) {
    $label = [Windows.Forms.Label]::new(); $label.Text = $Text
    $label.AutoSize = $false; $null = Add-Row $label; return $label
}
$heading = Add-Label 'Connect Sauce Labs'
$heading.Font = [Drawing.Font]::new('Segoe UI', 30, [Drawing.FontStyle]::Bold, [Drawing.GraphicsUnit]::Pixel)
$null = Add-Label 'Copy your account details from Sauce Labs.'
$settings = [Windows.Forms.LinkLabel]::new(); $settings.Text = 'Open Sauce account settings'; $null = Add-Row $settings
$null = Add-Label 'Username'
$username = [Windows.Forms.TextBox]::new(); $username.AutoSize = $false; $username.MaxLength = 256; $null = Add-Row $username
$null = Add-Label 'Access key'
$key = [Windows.Forms.TextBox]::new(); $key.AutoSize = $false; $key.MaxLength = 512; $key.UseSystemPasswordChar = $true; $null = Add-Row $key
$null = Add-Label 'Region'
$region = [Windows.Forms.ComboBox]::new(); $region.DropDownStyle = 'DropDownList'
$null = $region.Items.Add('Europe (eu-central-1)'); $null = $region.Items.Add('US West (us-west-1)'); $region.SelectedIndex = 0; $null = Add-Row $region
$connect = [Windows.Forms.Button]::new(); $connect.Text = 'Connect'; $null = Add-Row $connect
$close = [Windows.Forms.Button]::new(); $close.Text = 'Close'; $null = Add-Row $close
$status = Add-Label 'Your key is encrypted on this Windows account, outside the game folder. Connecting does not start a phone test.'
function Update-SauceLayout {
    # A single wide column keeps fields readable on narrow remote desktops.
    # Reserve scrollbar space from the start, avoiding width/height oscillation.
    $contentWidth = [Math]::Max(280, $scroll.ClientSize.Width - [Windows.Forms.SystemInformation]::VerticalScrollBarWidth)
    $rowWidth = $contentWidth - 48; $nextY = 24
    $content.Width = $contentWidth
    foreach ($control in $script:sauceRows) {
        $rowHeight = if ($control -is [Windows.Forms.TextBox]) { [Math]::Max(52, $control.PreferredHeight + 16) }
            elseif ($control -is [Windows.Forms.ComboBox]) { $control.PreferredHeight }
            elseif ($control -is [Windows.Forms.Button]) { [Math]::Max(56, $control.Font.Height + 20) }
            else { [Math]::Max(32, $control.GetPreferredSize([Drawing.Size]::new($rowWidth, 0)).Height + 8) }
        $control.SetBounds(24, $nextY, $rowWidth, $rowHeight)
        $nextY = $control.Bottom + 12
    }
    $content.Height = $nextY + 12
    $scroll.AutoScrollMinSize = [Drawing.Size]::new(0, $content.Height)
}
$form.Add_Resize({ Update-SauceLayout })
$form.Add_Shown({ Update-SauceLayout; $username.Focus() })
$status.Add_TextChanged({
    Update-SauceLayout
    $scroll.AutoScrollPosition = [Drawing.Point]::new(0, [Math]::Max(0, $status.Bottom - $scroll.ClientSize.Height + 24))
})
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
Update-SauceLayout
try {
    if ($CheckLayout) {
        if (!$key.UseSystemPasswordChar -or $region.SelectedIndex -ne 0 -or $key.Text.Length -or $username.Text.Length) { throw 'Unsafe initial prompt.' }
        $form.Show(); [Windows.Forms.Application]::DoEvents()
        foreach ($size in @([Drawing.Size]::new(500, 740), [Drawing.Size]::new(740, 740))) {
            $form.ClientSize = $size; Update-SauceLayout; $scroll.AutoScrollPosition = [Drawing.Point]::Empty; [Windows.Forms.Application]::DoEvents()
            $previousBottom = 0
            foreach ($control in $script:sauceRows) {
                if ($control.Left -lt 0 -or $control.Right -gt $content.ClientSize.Width -or $control.Top -lt $previousBottom -or $control.Bottom -gt $content.Height) { throw 'A prompt control overlaps or is clipped.' }
                $previousBottom = $control.Bottom
            }
            foreach ($field in @($username, $key)) {
                if ($field.Width -lt 350 -or $field.Height -lt 52 -or $field.Font.Height -lt 24) { throw ('Account field is too small: {0} x {1}, font {2}, form {3}, content {4}' -f $field.Width, $field.Height, $field.Font.Size, $form.ClientSize, $content.Size) }
            }
            if ($connect.Height -lt 56 -or !$scroll.AutoScroll -or !$form.MaximizeBox) { throw 'Large-form navigation is unavailable.' }
            $bitmap = [Drawing.Bitmap]::new($form.Width, $form.Height)
            try {
                $form.DrawToBitmap($bitmap, [Drawing.Rectangle]::new(0, 0, $form.Width, $form.Height))
                $directory = [IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..\..\artifacts'))
                $null = New-Item -ItemType Directory -Path $directory -Force
                $bitmap.Save((Join-Path $directory ('sauce-connect-large-' + $size.Width + '.png')))
            } finally { $bitmap.Dispose() }
        }
        # Blank-form validation only: never connect, decrypt an existing key or capture user input.
        $connect.PerformClick()
        if ($script:saucePending -or $status.Text -notlike 'Paste both*') { throw 'Blank-input validation failed.' }
        # Exercise the actual asynchronous UI path with an invalid synthetic username.
        # The helper rejects it before any HTTP or credential-file access.
        $username.Text = 'invalid:synthetic'; $key.Text = 'test-only-not-a-real-sauce-key'; $connect.PerformClick()
        $deadline = [DateTime]::UtcNow.AddSeconds(10)
        while ($script:saucePending -and [DateTime]::UtcNow -lt $deadline) { [Windows.Forms.Application]::DoEvents(); Start-Sleep -Milliseconds 20 }
        if ($script:saucePending -or !$connect.Enabled -or $key.Text.Length -or $status.Text -notlike 'Enter your Sauce username*') { throw 'Asynchronous invalid-input recovery failed.' }
        $statusBounds = $status.RectangleToScreen($status.ClientRectangle)
        $viewportBounds = $scroll.RectangleToScreen($scroll.ClientRectangle)
        if ($statusBounds.Top -lt $viewportBounds.Top -or $statusBounds.Bottom -gt $viewportBounds.Bottom) { throw 'Connection result is outside the visible scroll area.' }
        $username.Clear()
        Write-Output 'Large prompt at 500/740 pixels, large full-width inputs, scrolling, masked/cleared key and asynchronous recovery passed; no account request made.'
    } else { $null = $form.ShowDialog() }
} finally { $key.Clear(); $timer.Dispose(); $form.Dispose() }
