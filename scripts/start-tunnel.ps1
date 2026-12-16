<#
.SYNOPSIS
Opens the installed Orbit (see publish-local.ps1) to the phone through an ngrok tunnel: starts Orbit if it is
not running, starts ngrok in the background and prints the https address to open on the phone (it is also
copied to the clipboard). If the tunnel is already open it only prints the address. stop-tunnel.ps1 closes it.

It refuses to open the tunnel while the Orbit it would expose still takes new accounts: anyone with the address
could create one. Run publish-local.ps1 again to update an Orbit installed before that was closed.

ngrok must be installed and signed in once (ngrok config add-authtoken <token>). A free account keeps the same
address across restarts.

.PARAMETER OrbitHome
Where Orbit is installed. Default: C:\Orbit.

.PARAMETER Url
A domain of your ngrok account to use, such as orbit.ngrok.app. Default: the one ngrok assigns the account.

.EXAMPLE
powershell -ExecutionPolicy Bypass -File scripts\start-tunnel.ps1
.EXAMPLE
powershell -ExecutionPolicy Bypass -File scripts\start-tunnel.ps1 -Url orbit.ngrok.app
#>
param([string] $OrbitHome = 'C:\Orbit', [string] $Url = '')
$ErrorActionPreference = 'Stop'

$port = 5050
$localUrl = "http://localhost:$port"
$logFile = Join-Path $OrbitHome 'data\logs\tunnel.log'
$timeoutSeconds = 30

function Get-TunnelProcess {
    Get-CimInstance Win32_Process -Filter "Name = 'ngrok.exe'" |
        Where-Object { $_.CommandLine -match "\bhttp\s+$port\b" } | Select-Object -First 1
}

# ngrok writes one JSON object per line; the address is on the line that announces the tunnel.
function Read-TunnelUrl {
    if (-not (Test-Path -LiteralPath $logFile)) { return $null }
    $started = Get-Content -LiteralPath $logFile | Where-Object { $_ -match '"msg":"started tunnel"' } |
        Select-Object -Last 1
    if (-not $started) { return $null }
    return ($started | ConvertFrom-Json).url
}

# A sign-up with an invalid e-mail is turned away before it is read when sign-ups are closed (403); an Orbit
# that takes them answers 400 instead, so nothing is created either way.
function Assert-RegistrationClosed {
    $probe = @{ name = 'probe'; email = 'not-an-email'; password = 'not-a-real-password' } | ConvertTo-Json
    try {
        Invoke-WebRequest -Uri "$localUrl/api/auth/register" -Method Post -Body $probe `
            -ContentType 'application/json' -UseBasicParsing | Out-Null
    }
    catch {
        $status = [int]$_.Exception.Response.StatusCode
        if ($status -eq 403) { return }
    }
    throw "The Orbit at $localUrl still takes new accounts, so it will not be opened to the internet. " +
        'Run scripts\publish-local.ps1 to install the version that closes them, then try again.'
}

function Start-Tunnel {
    New-Item -ItemType Directory -Force -Path (Split-Path $logFile) | Out-Null
    Remove-Item -LiteralPath $logFile -ErrorAction SilentlyContinue
    $arguments = @('http', $port, '--log', "`"$logFile`"", '--log-format', 'json')
    if ($Url) { $arguments += @('--url', $Url) }
    # No -Redirect options, for the reason start-orbit.ps1 gives: ngrok writes its own log instead.
    Start-Process -FilePath 'ngrok' -ArgumentList $arguments -WindowStyle Hidden | Out-Null
}

function Wait-TunnelUrl {
    $deadline = (Get-Date).AddSeconds($timeoutSeconds)
    while ((Get-Date) -lt $deadline) {
        $address = Read-TunnelUrl
        if ($address) { return $address }
        Start-Sleep -Milliseconds 300
    }
    throw "ngrok did not open the tunnel within $timeoutSeconds seconds; see $logFile"
}

if (-not (Get-Command ngrok -ErrorAction SilentlyContinue)) {
    throw 'ngrok is not installed. Install it (winget install ngrok.ngrok) and sign in once with ngrok config add-authtoken <token>.'
}
& (Join-Path $OrbitHome 'start-orbit.ps1') -NoBrowser
Assert-RegistrationClosed
if (-not (Get-TunnelProcess)) { Start-Tunnel }
$address = Wait-TunnelUrl
Set-Clipboard -Value $address
Write-Host "Orbit is open at $address (copied to the clipboard). Open it on the phone."
Write-Host 'Close the tunnel with scripts\stop-tunnel.ps1.'
