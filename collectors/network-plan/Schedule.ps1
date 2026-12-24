# Run in a normal Windows PowerShell session after pairing and owner approval.
param([switch]$Remove)
$ErrorActionPreference = 'Stop'
$name = 'HydraStack-Jordan-Networking-Trial'
$worker = Join-Path $PSScriptRoot 'device.py'
$py = (& py -3 -c 'import sys;print(sys.executable)')
if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $py)) { throw 'Python 3 is required' }
$existing = Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
$argsText = '"' + $worker + '" trial'
if ($existing) {
    if ($existing.Actions[0].Arguments -ne $argsText -or $existing.Actions[0].Execute -ne $py) {
        throw 'A different task has this name. Nothing was changed.'
    }
    if ($Remove) {
        Unregister-ScheduledTask -TaskName $name -TaskPath '\' -Confirm:$false
        return
    }
    Get-ScheduledTaskInfo -TaskName $name -TaskPath '\'
    return
}
if ($Remove) { return }
& $py $worker status
if ($LASTEXITCODE -ne 0) { throw 'Pairing approval or local model required. Nothing scheduled.' }
$action = New-ScheduledTaskAction -Execute $py -Argument $argsText -WorkingDirectory $PSScriptRoot
$trigger = New-ScheduledTaskTrigger -Daily -At '11:00PM'
$settings = New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 75)
$user = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal = New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
Register-ScheduledTask -TaskName $name -Action $action -Trigger $trigger -Principal $principal -Settings $settings
Get-ScheduledTaskInfo -TaskName $name -TaskPath '\'
