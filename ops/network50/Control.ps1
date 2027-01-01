param(
    [Parameter(Mandatory=$true)]
    [ValidateSet('Check','Start','Pause','Resume','Stop','Status','Dashboard','Smoke')]
    [string]$Action,
    [switch]$AuthorizeInference
)
$ErrorActionPreference = 'Stop'
$dir = Join-Path $env:LOCALAPPDATA 'HydraStack\Verification50'
$worker = Join-Path $PSScriptRoot 'worker.py'
$control = Join-Path $dir 'control'
$op = $Action.ToLowerInvariant()
if ($op -eq 'check') { & py -3 -B $worker check; exit $LASTEXITCODE }
if ($op -eq 'dashboard') {
    Invoke-Item -LiteralPath (Join-Path $dir 'dashboard.html')
    return
}
if ($op -in 'pause','stop','resume') {
    if ($op -eq 'resume') {
        if ((Get-Content -LiteralPath $control -Raw).Trim() -ne 'pause') { throw 'Worker is not paused' }
        $op = 'start'
    }
    $tmp = Join-Path $dir ([guid]::NewGuid().ToString())
    Set-Content -LiteralPath $tmp -Value $op -Encoding ascii
    if (Test-Path -LiteralPath $control) { [IO.File]::Replace($tmp,$control,$tmp+'.bak'); Remove-Item -LiteralPath ($tmp+'.bak') }
    else { [IO.File]::Move($tmp,$control) }
    Write-Output 'Signal saved. Verify timestamp and state on dashboard.'
    return
}
if ($op -in 'start','smoke' -and !$AuthorizeInference) { throw 'Jordan must explicitly authorize inference' }
if ($op -eq 'smoke') { & py -3 -B $worker smoke --authorized; exit $LASTEXITCODE }
$secure = Import-Clixml -LiteralPath (Join-Path $dir 'device.xml')
[Net.NetworkCredential]::new('', $secure).Password | & py -3 -B $worker $op --authorized
if ($LASTEXITCODE) { throw 'V5 failed. Check setup and pairing.' }
