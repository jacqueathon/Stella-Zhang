$ErrorActionPreference = 'Stop'
# Fail closed if the primary schedule cannot be established.
$tasks = @(Get-ScheduledTask -TaskName 'HydraStack*Network*' |
    Where-Object { $_.State -ne 'Disabled' })
if (!$tasks.Count) { exit 1 }
foreach ($task in $tasks) {
    if ($task.State -ne 'Ready') { exit 1 }
    $next = ($task | Get-ScheduledTaskInfo).NextRunTime
    if (!$next -or $next -lt (Get-Date).AddMinutes(5)) { exit 1 }
}
$active = Get-CimInstance Win32_Process -Filter "Name='python.exe' OR Name='pythonw.exe'" |
    Where-Object { !$_.CommandLine -or $_.CommandLine -match '(nightly|device|pilot|evaluate|trial22)\.py|network-worker[\\/]worker\.py' }
if ($active) { exit 1 }
exit 0
