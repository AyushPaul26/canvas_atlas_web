$ErrorActionPreference = 'Stop'
$helper = Join-Path $PSScriptRoot 'ensure-windows-runtime.ps1'
if (Test-Path -LiteralPath $helper) { . $helper }
$script:passed = 0
$script:failed = 0

function Assert-Equal($Actual, $Expected, [string]$Message) {
  if ($Actual -ne $Expected) { throw "$Message (expected '$Expected', got '$Actual')" }
}
function Test-Case([string]$Name, [scriptblock]$Body) {
  try { & $Body; $script:passed++; Write-Host "PASS $Name" }
  catch { $script:failed++; Write-Host "FAIL $Name`: $($_.Exception.Message)" }
}
function New-TestOperations([bool[]]$Readiness, [int]$InstallCode = 0) {
  $state = @{ detection = 0; download = 0; verification = 0; installation = 0; cleanup = 0; messages = @(); readiness = $Readiness; installCode = $InstallCode; rejectDownload = $false; rejectVerification = $false; cancelInstall = $false }
  $operations = @{
    Detect = { $index = [Math]::Min($state.detection, $state.readiness.Length - 1); $state.detection++; [pscustomobject]@{ Ready = $state.readiness[$index]; Reason = 'test runtime status' } }.GetNewClosure()
    Download = { $state.download++; if ($state.rejectDownload) { throw 'test network unavailable' }; 'C:\test-runtime\vc_redist.x64.exe' }.GetNewClosure()
    Verify = { param($Path) $state.verification++; if ($state.rejectVerification) { throw 'test untrusted download' } }.GetNewClosure()
    Install = { param($Path, $LogPath) $state.installation++; if ($state.cancelInstall) { throw 'Installation was cancelled. You can retry when ready.' }; $state.installCode }.GetNewClosure()
    Cleanup = { param($Path) $state.cleanup++ }.GetNewClosure()
    Log = { param($Message, $LogPath) $state.messages += $Message }.GetNewClosure()
  }
  [pscustomobject]@{ State = $state; Operations = $operations }
}

Test-Case 'compatible runtime skips network and installation' {
  $test = New-TestOperations @($true)
  Assert-Equal (Invoke-CanvasAtlasRuntimeBootstrap -Operations $test.Operations) 0 'Ready result'
  Assert-Equal $test.State.download 0 'No download'
  Assert-Equal $test.State.installation 0 'No installation'
}
Test-Case 'check-only reports missing without mutations' {
  $test = New-TestOperations @($false)
  Assert-Equal (Invoke-CanvasAtlasRuntimeBootstrap -CheckOnly -Operations $test.Operations) 1 'Missing result'
  Assert-Equal $test.State.download 0 'No download'
  Assert-Equal $test.State.cleanup 0 'No temporary files'
}
Test-Case 'missing runtime is verified, installed and checked again' {
  $test = New-TestOperations @($false, $true)
  Assert-Equal (Invoke-CanvasAtlasRuntimeBootstrap -Operations $test.Operations) 0 'Installed result'
  Assert-Equal $test.State.detection 2 'Rechecked compatibility'
  Assert-Equal $test.State.verification 1 'Verified before installation'
  Assert-Equal $test.State.installation 1 'Installed once'
  Assert-Equal $test.State.cleanup 1 'Downloaded file cleaned'
}
Test-Case 'untrusted download never executes' {
  $test = New-TestOperations @($false); $test.State.rejectVerification = $true
  Assert-Equal (Invoke-CanvasAtlasRuntimeBootstrap -Operations $test.Operations) 1 'Rejected result'
  Assert-Equal $test.State.installation 0 'No installation'
  Assert-Equal $test.State.cleanup 1 'Untrusted file cleaned'
}
Test-Case 'network failure never executes' {
  $test = New-TestOperations @($false); $test.State.rejectDownload = $true
  Assert-Equal (Invoke-CanvasAtlasRuntimeBootstrap -Operations $test.Operations) 1 'Network failure result'
  Assert-Equal $test.State.installation 0 'No installation'
}
Test-Case 'successful installer must leave a compatible runtime' {
  $test = New-TestOperations @($false, $false)
  Assert-Equal (Invoke-CanvasAtlasRuntimeBootstrap -Operations $test.Operations) 1 'Incomplete install result'
}
Test-Case 'reboot-required result is preserved' {
  $test = New-TestOperations @($false) 3010
  Assert-Equal (Invoke-CanvasAtlasRuntimeBootstrap -Operations $test.Operations) 3010 'Restart result'
  Assert-Equal $test.State.cleanup 1 'Downloaded file cleaned'
}
Test-Case 'newer-version installer result is accepted only after compatibility check' {
  $test = New-TestOperations @($false, $true) 1638
  Assert-Equal (Invoke-CanvasAtlasRuntimeBootstrap -Operations $test.Operations) 0 'Existing newer runtime'
  $test = New-TestOperations @($false, $false) 1638
  Assert-Equal (Invoke-CanvasAtlasRuntimeBootstrap -Operations $test.Operations) 1 'Incompatible newer runtime'
}
Test-Case 'cancelled installation is a friendly failure and cleans download' {
  $test = New-TestOperations @($false); $test.State.cancelInstall = $true
  Assert-Equal (Invoke-CanvasAtlasRuntimeBootstrap -Operations $test.Operations) 1 'Cancelled result'
  Assert-Equal $test.State.cleanup 1 'Downloaded file cleaned'
  Assert-Equal ($test.State.messages[-1] -match 'cancelled') $true 'Cancellation explanation'
}
Test-Case 'unexpected installer failure is not success' {
  $test = New-TestOperations @($false) 1603
  Assert-Equal (Invoke-CanvasAtlasRuntimeBootstrap -Operations $test.Operations) 1 'Installer failure result'
}
Test-Case 'compatible file versions and native loads establish readiness' {
  $files = @('msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll', 'vcomp140.dll') | ForEach-Object { [pscustomobject]@{ Name = $_; Exists = $true; Version = '14.44.35211.0'; LoadError = 0 } }
  Assert-Equal (Test-CanvasAtlasRuntimeFiles -Files $files).Ready $true 'Compatible older runtime'
  $files[0].Version = '14.38.33135.0'
  Assert-Equal (Test-CanvasAtlasRuntimeFiles -Files $files).Ready $false 'Old runtime is updated'
  $files[0].Version = '14.50.35719.0'; $files[1].LoadError = 126
  Assert-Equal (Test-CanvasAtlasRuntimeFiles -Files $files).Ready $false 'Native dependency failure'
  $files[1].LoadError = 0; $files[2].Exists = $false
  Assert-Equal (Test-CanvasAtlasRuntimeFiles -Files $files).Ready $false 'Missing DLL'
}
Test-Case 'download URL allows only pinned HTTPS Microsoft host' {
  Assert-Equal (Test-CanvasAtlasRuntimeDownloadUri 'https://download.visualstudio.microsoft.com/download/pr/example/VC_redist.x64.exe') $true 'Official host'
  foreach ($url in @('http://download.visualstudio.microsoft.com/file', 'https://download.visualstudio.microsoft.com.evil.invalid/file', 'https://example.com/file', 'https://user@download.visualstudio.microsoft.com/file', 'https://download.visualstudio.microsoft.com:444/file')) {
    Assert-Equal (Test-CanvasAtlasRuntimeDownloadUri $url) $false "Reject $url"
  }
}
Test-Case 'real integrity checker rejects altered bytes before execution' {
  $directory = Join-Path ([IO.Path]::GetTempPath()) ('canvas-atlas-runtime-' + [Guid]::NewGuid().ToString('N'))
  [IO.Directory]::CreateDirectory($directory) | Out-Null
  $path = Join-Path $directory 'vc_redist.x64.exe'
  [IO.File]::WriteAllBytes($path, [byte[]]@(77, 90))
  $rejected = $false
  try { Assert-CanvasAtlasRuntimeInstaller $path } catch { $rejected = $_.Exception.Message -match 'integrity check' }
  finally { Remove-CanvasAtlasRuntimeDownload $path }
  Assert-Equal $rejected $true 'Corrupt download rejected'
  Assert-Equal ([IO.Directory]::Exists($directory)) $false 'Owned temporary directory cleaned'
}
Test-Case 'cleanup refuses paths outside its owned temporary folder' {
  $directory = Join-Path ([IO.Path]::GetTempPath()) ('canvas-atlas-test-' + [Guid]::NewGuid().ToString('N'))
  [IO.Directory]::CreateDirectory($directory) | Out-Null
  $path = Join-Path $directory 'vc_redist.x64.exe'
  [IO.File]::WriteAllBytes($path, [byte[]]@(1))
  try {
    Remove-CanvasAtlasRuntimeDownload $path
    Assert-Equal ([IO.File]::Exists($path)) $true 'Unowned file preserved'
  } finally { [IO.File]::Delete($path); [IO.Directory]::Delete($directory, $false) }
}

Write-Host "$script:passed passed; $script:failed failed. No network requests or installations were performed."
if ($script:failed) { exit 1 }
