#requires -Version 5.1
<##
Checks the Windows x64 runtime used by the pinned whisper.cpp 1.8.2 binaries.
Compatible PCs perform no download or installation. Missing prerequisites are
downloaded directly from Microsoft and installed with the normal Windows UAC
prompt. No Microsoft binaries are embedded in Canvas Atlas.

Exit codes: 0 = ready, 3010 = restart required, 1 = missing/cancelled/error.
Dot-source this file to test functions without running the bootstrap.
##>
[CmdletBinding()]
param([switch]$CheckOnly, [string]$LogPath)

function Write-CanvasAtlasRuntimeLog([string]$Message, [string]$LogPath) {
  Write-Host $Message
  if ($LogPath) {
    try { Add-Content -LiteralPath $LogPath -Value ((Get-Date -Format 's') + ' ' + $Message) -Encoding UTF8 -ErrorAction Stop }
    catch { } # Diagnostics must not prevent launch.
  }
}

function Test-CanvasAtlasRuntimeFiles([object[]]$Files) {
  # The pinned Whisper binaries all declare MSVC linker version 14.44. Accept
  # that runtime family and newer; the downloaded 14.52 version is not required.
  $required = @('msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll', 'vcomp140.dll')
  foreach ($name in $required) {
    $matches = @($Files | Where-Object { $_.Name -eq $name })
    if ($matches.Count -ne 1 -or -not $matches[0].Exists) {
      return [pscustomobject]@{ Ready = $false; Reason = "The Windows x64 runtime is missing $name." }
    }
    $file = $matches[0]
    $version = $null
    if (-not [Version]::TryParse([string]$file.Version, [ref]$version) -or $version -lt [Version]'14.44.0.0') {
      return [pscustomobject]@{ Ready = $false; Reason = "The Windows x64 runtime needs an update ($name)." }
    }
    if ($file.LoadError -ne 0) {
      return [pscustomobject]@{ Ready = $false; Reason = "Windows could not load $name (error $($file.LoadError))." }
    }
  }
  return [pscustomobject]@{ Ready = $true; Reason = 'The required Windows x64 runtime is already available.' }
}

function Get-CanvasAtlasRuntimeStatus {
  if ([Environment]::OSVersion.Platform -ne [PlatformID]::Win32NT -or -not [Environment]::Is64BitOperatingSystem) {
    throw 'Canvas Atlas requires Windows 10 or Windows 11 on an x64 PC.'
  }
  if (-not [Environment]::Is64BitProcess) { throw 'Run this check with the 64-bit Windows PowerShell supplied with Windows.' }
  if (-not ('CanvasAtlasRuntime.NativeProbe' -as [type])) {
    Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
namespace CanvasAtlasRuntime {
  public static class NativeProbe {
    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    private static extern IntPtr LoadLibraryEx(string path, IntPtr reserved, uint flags);
    [DllImport("kernel32.dll")]
    private static extern bool FreeLibrary(IntPtr module);
    [DllImport("kernel32.dll", SetLastError=true)]
    private static extern bool SetThreadErrorMode(uint mode, out uint previous);
    public static int Load(string path) {
      uint previous;
      bool changed = SetThreadErrorMode(0x8001, out previous);
      try {
        // Resolve dependencies only from the DLL's directory and System32.
        IntPtr module = LoadLibraryEx(path, IntPtr.Zero, 0x100 | 0x800);
        if (module == IntPtr.Zero) return Marshal.GetLastWin32Error();
        FreeLibrary(module);
        return 0;
      } finally { if (changed) { uint ignored; SetThreadErrorMode(previous, out ignored); } }
    }
  }
}
'@ -ErrorAction Stop
  }
  $files = foreach ($name in @('msvcp140.dll', 'vcruntime140.dll', 'vcruntime140_1.dll', 'vcomp140.dll')) {
    $path = Join-Path ([Environment]::SystemDirectory) $name
    $exists = [IO.File]::Exists($path)
    $version = ''; $loadError = 126
    if ($exists) {
      $info = [Diagnostics.FileVersionInfo]::GetVersionInfo($path)
      $version = '{0}.{1}.{2}.{3}' -f $info.FileMajorPart, $info.FileMinorPart, $info.FileBuildPart, $info.FilePrivatePart
      $loadError = [CanvasAtlasRuntime.NativeProbe]::Load($path)
    }
    [pscustomobject]@{ Name = $name; Exists = $exists; Version = $version; LoadError = $loadError }
  }
  # Files/native loading are authoritative. Registry evidence is useful for
  # diagnostics, but a missing/stale entry alone must not trigger installation.
  $registryVersion = ''; $registryInstalled = $null; $baseKey = $null; $key = $null
  try {
    $baseKey = [Microsoft.Win32.RegistryKey]::OpenBaseKey([Microsoft.Win32.RegistryHive]::LocalMachine, [Microsoft.Win32.RegistryView]::Registry64)
    $key = $baseKey.OpenSubKey('SOFTWARE\Microsoft\VisualStudio\14.0\VC\Runtimes\x64')
    if ($key) { $registryVersion = [string]$key.GetValue('Version'); $registryInstalled = $key.GetValue('Installed') }
  } catch { } finally { if ($key) { $key.Dispose() }; if ($baseKey) { $baseKey.Dispose() } }
  $result = Test-CanvasAtlasRuntimeFiles -Files $files
  return [pscustomobject]@{ Ready = $result.Ready; Reason = $result.Reason; Files = @($files); RegistryVersion = $registryVersion; RegistryInstalled = $registryInstalled }
}

function Test-CanvasAtlasRuntimeDownloadUri([string]$Value) {
  $uri = $null
  if (-not [Uri]::TryCreate($Value, [UriKind]::Absolute, [ref]$uri)) { return $false }
  return $uri.Scheme -eq 'https' -and $uri.DnsSafeHost -eq 'download.visualstudio.microsoft.com' -and $uri.IsDefaultPort -and -not $uri.UserInfo
}

function Remove-CanvasAtlasRuntimeDownload([string]$Path) {
  # Delete only our uniquely named temporary download and its empty directory.
  $fullPath = [IO.Path]::GetFullPath($Path)
  $directory = [IO.Path]::GetDirectoryName($fullPath)
  $tempRoot = [IO.Path]::GetFullPath([IO.Path]::GetTempPath()).TrimEnd('\')
  if ([IO.Path]::GetDirectoryName($directory) -ne $tempRoot -or [IO.Path]::GetFileName($directory) -notmatch '^canvas-atlas-runtime-[a-f0-9]{32}$' -or [IO.Path]::GetFileName($fullPath) -ne 'vc_redist.x64.exe') { return }
  try { if ([IO.File]::Exists($fullPath)) { [IO.File]::Delete($fullPath) }; if ([IO.Directory]::Exists($directory)) { [IO.Directory]::Delete($directory, $false) } } catch { }
}

function Receive-CanvasAtlasRuntimeInstaller {
  # Immutable Microsoft URL from https://aka.ms/vc14/vc_redist.x64.exe on
  # 2026-11-15. Do not pair a rolling aka.ms URL with a fixed checksum.
  $url = 'https://download.visualstudio.microsoft.com/download/pr/78d061c5-9ef3-42ab-98ed-3309d1095dc4/9C02C9ED120F671B900E6B9471D890E3B2414117A7E53F4AE2E855466FA2B7C9/VC_redist.x64.exe'
  $directory = Join-Path ([IO.Path]::GetTempPath()) ('canvas-atlas-runtime-' + [Guid]::NewGuid().ToString('N'))
  [IO.Directory]::CreateDirectory($directory) | Out-Null
  $path = Join-Path $directory 'vc_redist.x64.exe'
  $response = $null; $inputStream = $null; $outputStream = $null
  $oldProtocol = [Net.ServicePointManager]::SecurityProtocol
  try {
    [Net.ServicePointManager]::SecurityProtocol = $oldProtocol -bor [Net.SecurityProtocolType]::Tls12
    for ($redirect = 0; $redirect -le 5; $redirect++) {
      if (-not (Test-CanvasAtlasRuntimeDownloadUri $url)) { throw 'The runtime download did not come from the expected secure Microsoft server.' }
      $request = [Net.HttpWebRequest]::Create($url)
      $request.AllowAutoRedirect = $false; $request.Timeout = 30000; $request.ReadWriteTimeout = 30000
      $request.UserAgent = 'CanvasAtlas-Windows-Runtime/1'
      $response = $request.GetResponse()
      if ([int]$response.StatusCode -in @(301, 302, 303, 307, 308)) {
        $next = New-Object Uri ([Uri]$url), $response.Headers['Location']
        $url = $next.AbsoluteUri; $response.Dispose(); $response = $null
        continue
      }
      if ([int]$response.StatusCode -ne 200) { throw 'Microsoft could not provide the runtime installer. Please try again.' }
      if ($response.ContentLength -ne -1 -and $response.ContentLength -ne 18863624) { throw 'The Microsoft runtime download has an unexpected size. Please use an updated Canvas Atlas release.' }
      $inputStream = $response.GetResponseStream()
      $outputStream = New-Object IO.FileStream $path, ([IO.FileMode]::CreateNew), ([IO.FileAccess]::Write), ([IO.FileShare]::None)
      $buffer = New-Object byte[] 65536; $received = 0
      while (($count = $inputStream.Read($buffer, 0, $buffer.Length)) -gt 0) {
        $received += $count
        if ($received -gt 18863624) { throw 'The Microsoft runtime download exceeded its expected size.' }
        $outputStream.Write($buffer, 0, $count)
      }
      if ($received -ne 18863624) { throw 'The runtime download was incomplete. Check your internet connection and try again.' }
      $outputStream.Dispose(); $outputStream = $null
      return $path
    }
    throw 'The Microsoft runtime download redirected too many times. Please try again.'
  } catch {
    if ($outputStream) { $outputStream.Dispose(); $outputStream = $null }
    Remove-CanvasAtlasRuntimeDownload $path
    throw ('Could not download the required Windows runtime. Check your internet or proxy settings and try again. ' + $_.Exception.Message)
  } finally {
    if ($outputStream) { $outputStream.Dispose() }; if ($inputStream) { $inputStream.Dispose() }; if ($response) { $response.Dispose() }
    [Net.ServicePointManager]::SecurityProtocol = $oldProtocol
  }
}

function Assert-CanvasAtlasRuntimeInstaller([string]$Path) {
  if ((Get-Item -LiteralPath $Path -ErrorAction Stop).Length -ne 18863624 -or (Get-FileHash -LiteralPath $Path -Algorithm SHA256 -ErrorAction Stop).Hash -ne '9C02C9ED120F671B900E6B9471D890E3B2414117A7E53F4AE2E855466FA2B7C9') {
    throw 'The runtime download failed its integrity check. No installer was started. Please try again.'
  }
  $signature = Get-AuthenticodeSignature -LiteralPath $Path -ErrorAction Stop
  if ($signature.Status -ne 'Valid' -or -not $signature.SignerCertificate -or $signature.SignerCertificate.Subject -notmatch '(^|,\s*)O=Microsoft Corporation(,|$)') {
    throw 'Windows could not verify the Microsoft runtime signature. No installer was started. Check your clock and Windows certificate updates, then try again.'
  }
}

function Start-CanvasAtlasRuntimeInstaller([string]$Path, [string]$LogPath) {
  $identity = [Security.Principal.WindowsIdentity]::GetCurrent()
  $principal = New-Object Security.Principal.WindowsPrincipal $identity
  $arguments = @('/install', '/passive', '/norestart')
  if ($LogPath) { $arguments += @('/log', ('"' + $LogPath + '.installer.log"')) }
  $options = @{ FilePath = $Path; ArgumentList = $arguments; Wait = $true; PassThru = $true; WindowStyle = 'Normal'; ErrorAction = 'Stop' }
  if (-not $principal.IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)) { $options.Verb = 'RunAs' }
  try { return (Start-Process @options).ExitCode }
  catch {
    $errorItem = $_.Exception
    while ($errorItem) {
      if ($errorItem -is [ComponentModel.Win32Exception] -and $errorItem.NativeErrorCode -eq 1223) { throw 'Runtime installation was cancelled. You can retry when ready.' }
      $errorItem = $errorItem.InnerException
    }
    throw ('Windows could not start the Microsoft runtime installer. ' + $_.Exception.Message)
  } finally { $identity.Dispose() }
}

function Invoke-CanvasAtlasRuntimeBootstrap([switch]$CheckOnly, [string]$LogPath, [hashtable]$Operations) {
  if (-not $Operations) {
    $Operations = @{
      Detect = { Get-CanvasAtlasRuntimeStatus }; Download = { Receive-CanvasAtlasRuntimeInstaller }
      Verify = { param($Path) Assert-CanvasAtlasRuntimeInstaller $Path }
      Install = { param($Path, $LogPath) Start-CanvasAtlasRuntimeInstaller $Path $LogPath }
      Cleanup = { param($Path) Remove-CanvasAtlasRuntimeDownload $Path }
      Log = { param($Message, $LogPath) Write-CanvasAtlasRuntimeLog $Message $LogPath }
    }
  }
  $installer = $null
  try {
    $status = & $Operations.Detect
    & $Operations.Log $status.Reason $LogPath
    if ($status.Ready) { return 0 }
    if ($CheckOnly) { return 1 }
    & $Operations.Log 'Downloading the required Microsoft Windows runtime. Windows may ask you to approve its installation.' $LogPath
    $installer = & $Operations.Download
    & $Operations.Verify $installer
    $result = & $Operations.Install $installer $LogPath
    if ($result -eq 3010) { & $Operations.Log 'The Windows runtime was installed. Restart Windows, then open Canvas Atlas again.' $LogPath; return 3010 }
    if ($result -eq 1223) { throw 'Runtime installation was cancelled. You can retry when ready.' }
    if ($result -notin @(0, 1638)) { throw "The Microsoft runtime installer could not finish (code $result). Please try again." }
    $status = & $Operations.Detect
    if (-not $status.Ready) { throw ('The runtime is still unavailable after installation. Restart Windows and try again. ' + $status.Reason) }
    & $Operations.Log 'The required Windows runtime is ready.' $LogPath
    return 0
  } catch {
    & $Operations.Log ('Canvas Atlas could not prepare the Windows runtime. ' + $_.Exception.Message) $LogPath
    return 1
  } finally { if ($installer) { & $Operations.Cleanup $installer } }
}

if ($MyInvocation.InvocationName -ne '.') {
  $ErrorActionPreference = 'Stop'
  exit (Invoke-CanvasAtlasRuntimeBootstrap -CheckOnly:$CheckOnly -LogPath $LogPath)
}
