# Removes the automatic start. Your data (server\focus.db) is not touched.
$ErrorActionPreference = 'Stop'
if (Get-ScheduledTask -TaskName 'FocusTodoServer' -ErrorAction SilentlyContinue) {
  Stop-ScheduledTask -TaskName 'FocusTodoServer' -ErrorAction SilentlyContinue
  Unregister-ScheduledTask -TaskName 'FocusTodoServer' -Confirm:$false
  Write-Host 'Removed. If the server is still running, close it with:  Get-Process node | Stop-Process   (this stops every Node program)'
} else { Write-Host 'The automatic start was not installed.' }
