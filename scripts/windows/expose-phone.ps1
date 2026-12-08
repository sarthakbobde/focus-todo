# Makes the app reachable from your phone over a private HTTPS address (Tailscale). Run after installing Tailscale and signing in.
#   powershell -ExecutionPolicy Bypass -File scripts\windows\expose-phone.ps1
$ErrorActionPreference = 'Stop'

$cmd = Get-Command tailscale -ErrorAction SilentlyContinue
$ts = if ($cmd) { $cmd.Source } elseif (Test-Path "$env:ProgramFiles\Tailscale\tailscale.exe") { "$env:ProgramFiles\Tailscale\tailscale.exe" } else { $null }
if (-not $ts) {
  Write-Host 'Tailscale is not installed. Install it with:  winget install Tailscale.Tailscale'
  Write-Host 'Then sign in from the Tailscale icon in the taskbar, and run this again.'
  exit 1
}

# Proxy HTTPS port 443 on your private Tailscale address to the local server. --bg keeps it after this window closes.
# It stays private to YOUR devices. (Public sharing is a different command, "funnel", which we do not use.)
& $ts serve --bg 8787
if ($LASTEXITCODE -ne 0) {
  Write-Host ''
  Write-Host 'If it asked you to enable HTTPS: open the link it printed (or https://login.tailscale.com/admin/dns),'
  Write-Host 'switch on "HTTPS Certificates", then run this script again.'
  exit 1
}

$name = ((& $ts status --json | ConvertFrom-Json).Self.DNSName).TrimEnd('.')
Write-Host ''
Write-Host "Open this on your phone (Tailscale must be running there):  https://$name"
Write-Host 'On THIS PC keep using http://localhost:8787 so your existing data stays in the same place.'
