param([switch]$Remove)
$ErrorActionPreference='Stop'
$name='HydraStack-Networking-Dev-Evaluation'
$worker=Join-Path $PSScriptRoot 'evaluate.py'
$arguments='"' + $worker + '" evaluate'
$task=Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
if ($task) {
    if ($task.Actions[0].Arguments -ne $arguments) { throw 'Conflicting task. Nothing changed.' }
    if ($Remove) { Unregister-ScheduledTask -TaskName $name -TaskPath '\' -Confirm:$false }
    else { Get-ScheduledTaskInfo -TaskName $name -TaskPath '\' }
    return
}
if ($Remove) { return }
$python=(& py -3 -c 'import sys; print(sys.executable)')
if ($LASTEXITCODE -ne 0 -or !(Test-Path -LiteralPath $python)) { throw 'Python missing' }
& $python $worker status
if ($LASTEXITCODE -ne 0) { throw 'Not scheduled. Check development authorisation and Ollama.' }
$action=New-ScheduledTaskAction -Execute $python -Argument $arguments -WorkingDirectory $PSScriptRoot
$trigger=New-ScheduledTaskTrigger -Daily -At '2:00AM'
$user=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal=New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings=New-ScheduledTaskSettingsSet -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 135)
Register-ScheduledTask -TaskName $name -TaskPath '\' -Action $action -Trigger $trigger -Principal $principal -Settings $settings
Get-ScheduledTaskInfo -TaskName $name -TaskPath '\'
