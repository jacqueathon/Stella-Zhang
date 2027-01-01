[CmdletBinding()]
param([string]$Project, [string]$Key)
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'HydraStack\Verification50'
& py -3 -c "import sys; assert sys.version_info >= (3,10), 'Python 3.10+ required'"
if ($LASTEXITCODE) { throw 'Install Python 3.10+ with py launcher' }
& py -3 -B (Join-Path $PSScriptRoot 'test_worker.py')
if ($LASTEXITCODE) { throw 'Offline tests failed' }
& py -3 -B (Join-Path $PSScriptRoot 'worker.py') check
if ($LASTEXITCODE -eq 2) { Write-Warning 'Idle or hardware checks pending. Stay disabled.' }
elseif ($LASTEXITCODE) { throw 'Readiness check failed' }
if (!$Project -and !$Key) { Write-Output 'Inspection only. No activation.'; return }
if ($Project -cnotmatch '^[a-z0-9]{20}$' -or $Key -cnotmatch '^sb_publishable_[A-Za-z0-9_-]+$') {
    throw 'Use project ref and publishable key only'
}
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$config = Join-Path $dir 'config.json'
$path = Join-Path $dir 'device.xml'
if (Test-Path -LiteralPath $config) {
    $saved = Get-Content -Raw -LiteralPath $config | ConvertFrom-Json
    if ($saved.project -cne $Project -or $saved.key -cne $Key) { throw 'Existing pairing differs. Follow rollback first.' }
}
if (!(Test-Path -LiteralPath $path)) {
    $bytes = New-Object byte[] 32
    $rng = [Security.Cryptography.RandomNumberGenerator]::Create()
    try { $rng.GetBytes($bytes) } finally { $rng.Dispose() }
    $secret = [BitConverter]::ToString($bytes).Replace('-','').ToLowerInvariant()
    ConvertTo-SecureString $secret -AsPlainText -Force | Export-Clixml -LiteralPath $path -NoClobber
}
if (!(Test-Path -LiteralPath $config)) {
    @{project=$Project;key=$Key;model='qwen2.5:14b'} | ConvertTo-Json | Set-Content -LiteralPath $config -Encoding ascii
}
$secure = Import-Clixml -LiteralPath $path
$token = [Net.NetworkCredential]::new('', $secure).Password
$hash = [Security.Cryptography.SHA256]::Create()
try {
    $digest = $hash.ComputeHash([Text.Encoding]::ASCII.GetBytes($token))
    Write-Output ('Owner fingerprint: ' + [BitConverter]::ToString($digest).Replace('-','').ToLowerInvariant())
} finally { $hash.Dispose() }
Write-Output 'Setup complete. No worker started.'
