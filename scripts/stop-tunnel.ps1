<#
.SYNOPSIS
Closes the ngrok tunnel start-tunnel.ps1 opened. Orbit itself keeps running on this computer (stop-orbit.ps1
stops it). Safe to run when the tunnel is not open.

.EXAMPLE
powershell -ExecutionPolicy Bypass -File scripts\stop-tunnel.ps1
#>
$ErrorActionPreference = 'Stop'

$port = 5050

# Only the ngrok forwarding Orbit's port: other tunnels on this computer stay open.
$tunnels = Get-CimInstance Win32_Process -Filter "Name = 'ngrok.exe'" |
    Where-Object { $_.CommandLine -match "\bhttp\s+$port\b" }

if (-not $tunnels) {
    Write-Host 'The tunnel is not open.'
    return
}

foreach ($tunnel in $tunnels) { Stop-Process -Id $tunnel.ProcessId -Force }
Write-Host 'Tunnel closed. Orbit is only reachable from this computer again.'
