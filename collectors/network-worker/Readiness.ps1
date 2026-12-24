# Local validation only. No scheduling, pairing, secret creation or upload.
$ErrorActionPreference='Stop'
foreach ($suite in @('network-plan','network-lab','network-worker')) {
    $path=Join-Path (Split-Path $PSScriptRoot -Parent) $suite
    & py -3 -m unittest discover -s $path
    if ($LASTEXITCODE -ne 0) { throw "Unit tests failed in $suite" }
}
& py -3 (Join-Path $PSScriptRoot 'worker.py') offline
if ($LASTEXITCODE -ne 0) { throw 'Local model checks incomplete. Stay locked.' }
Write-Output 'Local checks passed. No device authorisation or schedule changed.'
