param([ValidateSet('Check','Install','Remove','Tick')][string]$Action='Check')
$ErrorActionPreference='Stop'
$name='HydraStack-Networking-Dev-V2'
$worker=Join-Path $PSScriptRoot 'worker.py'
$task=Get-ScheduledTask -TaskName $name -TaskPath '\' -ErrorAction SilentlyContinue
$arguments='-NoProfile -NonInteractive -File "' + $PSCommandPath + '" -Action Tick'
if ($task -and ($task.Actions.Count -ne 1 -or $task.Actions[0].Arguments -ne $arguments)) {
    throw 'Conflicting task. Nothing changed.'
}
if ($Action -eq 'Remove') {
    if ($task) { Unregister-ScheduledTask -TaskName $name -TaskPath '\' -Confirm:$false }
    return
}
if ($Action -eq 'Check') {
    & py -3 $worker check
    exit $LASTEXITCODE
}
$legacy=Get-ScheduledTask -TaskName 'HydraStack-Networking-Dev-Evaluation' -TaskPath '\' -ErrorAction SilentlyContinue
if ($legacy -and $legacy.State -ne 'Disabled') { throw 'Legacy lab task active. Nothing changed.' }
if ($Action -eq 'Tick') {
    $folder=Join-Path $env:LOCALAPPDATA 'HydraStack\NetworkLab\WorkerV2'
    New-Item -ItemType Directory -Force -Path $folder | Out-Null
    $marker=Join-Path $folder 'alert.txt'
    $code=1
    try {
        & py -3 $worker tick *> (Join-Path $folder 'latest.log')
        $code=$LASTEXITCODE
    } catch { $code=1 }
    if ($code -ne 0) {
        if (!(Test-Path $marker) -or (Get-Item $marker).LastWriteTime -lt (Get-Date).AddHours(-6)) {
            $msg=if ($code -eq 2) {'Prompt update rejected. Bundled prompt used.'} else {'Check local worker log and lab status.'}
            Set-Content -Path $marker -Value $msg
            $shell=New-Object -ComObject WScript.Shell
            $null=$shell.Popup($msg,15,'HydraStack Networking V2',48)
        }
    } elseif (Test-Path $marker) { Remove-Item -LiteralPath $marker }
    exit $code
}
if ($task) { Get-ScheduledTaskInfo -TaskName $name -TaskPath '\'; return }
& py -3 $worker check
if ($LASTEXITCODE -ne 0) { throw 'Smoke failed. Nothing scheduled.' }
& py -3 $worker status
if ($LASTEXITCODE -ne 0) { throw 'Development authorisation required. Nothing scheduled.' }
$exec=New-ScheduledTaskAction -Execute "$env:SystemRoot\System32\WindowsPowerShell\v1.0\powershell.exe" -Argument $arguments -WorkingDirectory $PSScriptRoot
$trigger=New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1) -RepetitionInterval (New-TimeSpan -Minutes 15)
$user=[System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$principal=New-ScheduledTaskPrincipal -UserId $user -LogonType Interactive -RunLevel Limited
$settings=New-ScheduledTaskSettingsSet -StartWhenAvailable -MultipleInstances IgnoreNew -ExecutionTimeLimit (New-TimeSpan -Minutes 135)
Register-ScheduledTask -TaskName $name -TaskPath '\' -Action $exec -Trigger $trigger -Principal $principal -Settings $settings
