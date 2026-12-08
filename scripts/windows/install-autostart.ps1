# Starts the Focus To-Do server automatically whenever you sign in to Windows.
# Run once from the project folder:  powershell -ExecutionPolicy Bypass -File scripts\windows\install-autostart.ps1
# Remove it later with:              powershell -ExecutionPolicy Bypass -File scripts\windows\uninstall-autostart.ps1
$ErrorActionPreference = 'Stop'

$repo = (Resolve-Path (Join-Path $PSScriptRoot '..\..')).Path
$node = Get-Command node -ErrorAction SilentlyContinue | Select-Object -First 1
if (-not $node) { Write-Host 'Node.js was not found. Install it from https://nodejs.org (version 22 or newer) and run this again.'; exit 1 }
if (-not (Test-Path (Join-Path $repo 'server\node_modules'))) { Write-Host 'Run "npm install" and "npm --prefix server install" in the project folder first.'; exit 1 }

# What runs: node scripts\serve.mjs, from the project folder, in a hidden window.
$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument "-NoProfile -WindowStyle Hidden -Command `"Set-Location -LiteralPath '$repo'; & '$($node.Source)' scripts\serve.mjs *>> server\serve.log`"" `
  -WorkingDirectory $repo

# When: every time you sign in.
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $env:USERNAME

# How: works on battery, is never stopped for running long, and Windows retries it if it fails.
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries `
  -ExecutionTimeLimit ([TimeSpan]::Zero) -RestartCount 5 -RestartInterval (New-TimeSpan -Minutes 1) -StartWhenAvailable

Register-ScheduledTask -TaskName 'FocusTodoServer' -Action $action -Trigger $trigger -Settings $settings `
  -Description 'Focus To-Do server (http://localhost:8787)' -Force | Out-Null
Start-ScheduledTask -TaskName 'FocusTodoServer'

Write-Host 'Done. The server now starts when you sign in, and it is starting now.'
Write-Host 'Open http://localhost:8787 in a minute. Logs: server\serve.log'
