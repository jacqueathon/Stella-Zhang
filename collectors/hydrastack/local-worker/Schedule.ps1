param([ValidateSet('Setup','Run','Remove')][string]$Mode = 'Setup')
$ErrorActionPreference = 'Stop'
$Name = 'HydraStack Atlas evidence review'
$Config = Join-Path $env:LOCALAPPDATA 'HydraStack-Atlas6.xml'
$Python = Join-Path $PSScriptRoot '..\.venv\Scripts\python.exe'
if ($Mode -eq 'Remove') {
    Unregister-ScheduledTask -TaskName $Name -Confirm:$false
    Write-Output 'Task removed. Revoke the worker token in Supabase separately.'
    return
}
if (!(Test-Path $Python)) { throw 'Place this folder immediately under HydraStack-AI beside .venv.' }
if ($Mode -eq 'Setup') {
    if (Get-ScheduledTask -TaskName $Name -ErrorAction SilentlyContinue) { throw 'Task already installed.' }
    if (!(Test-Path $Config)) {
        $Key = Read-Host 'Enter the Supabase sb_publishable_ key only'
        if ($Key -notmatch '^sb_publishable_[a-zA-Z0-9_-]+$') { throw 'Expected a publishable key.' }
        $Bytes = New-Object byte[] 32
        $Rng = [Security.Cryptography.RandomNumberGenerator]::Create()
        $Rng.GetBytes($Bytes)
        $Rng.Dispose()
        $Secret = [Convert]::ToBase64String($Bytes)
        $Secure = ConvertTo-SecureString $Secret -AsPlainText -Force
        [PSCredential]::new($Key,$Secure) | Export-Clixml -Path $Config -NoClobber
    }
    $Cred = Import-Clixml $Config
    $Sha = [Security.Cryptography.SHA256]::Create()
    $Hash = [BitConverter]::ToString($Sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($Cred.GetNetworkCredential().Password))).Replace('-','').ToLowerInvariant()
    $Sha.Dispose()
    Write-Output "Register only this digest in Supabase before enabling the task: $Hash"
    if ((Read-Host 'After registration type ENABLE, otherwise press Enter to exit') -ne 'ENABLE') { return }
    $Action = New-ScheduledTaskAction -Execute "$PSHOME\powershell.exe" -Argument ('-NoProfile -NonInteractive -File "' + $PSCommandPath + '" -Mode Run')
    $Trigger = New-ScheduledTaskTrigger -Daily -At '9:00PM'
    $Settings = New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Hours 3)
    $User = [Security.Principal.WindowsIdentity]::GetCurrent().Name
    $Principal = New-ScheduledTaskPrincipal -UserId $User -LogonType Interactive -RunLevel Limited
    Register-ScheduledTask -TaskName $Name -Trigger $Trigger -Action $Action -Settings $Settings -Principal $Principal
    return
}
$Cred = Import-Clixml $Config
$env:ATLAS_PUBLISHABLE_KEY = $Cred.UserName
$env:ATLAS_WORKER_TOKEN = $Cred.GetNetworkCredential().Password
try {
    & $Python (Join-Path $PSScriptRoot 'worker.py') --queue --limit 10
    if ($LASTEXITCODE -ne 0) { throw 'Worker failed. Check Ollama, queue registration and connectivity.' }
} finally {
    Remove-Item Env:ATLAS_WORKER_TOKEN,Env:ATLAS_PUBLISHABLE_KEY -ErrorAction SilentlyContinue
}
