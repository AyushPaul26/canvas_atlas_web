[CmdletBinding()]
param(
  [string]$ProjectRoot,
  [string]$LocalAppData = $env:LOCALAPPDATA,
  [switch]$ResolveOnly,
  [switch]$InspectPackagedTarget,
  [string]$RelativeExe = 'release/win-unpacked/Canvas Atlas.exe'
)
$ErrorActionPreference = 'Stop'

function Get-ProjectVersion([string]$Root) {
  $metadata = Get-Content -LiteralPath (Join-Path $Root 'package.json') -Raw | ConvertFrom-Json
  if ($metadata.version -isnot [string] -or $metadata.version -notmatch '^\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?$') { throw 'Project version metadata is invalid.' }
  return $metadata.version
}

function Get-VerifiedTarget([string]$Root, [string]$Relative, [string]$Version) {
  $normalized = $Relative.Replace('\', '/')
  if ([IO.Path]::IsPathRooted($Relative) -or $normalized.Split('/') -contains '..' -or $normalized -notmatch '^release/(?:[0-9A-Za-z ._-]+/)?win-unpacked/Canvas Atlas\.exe$') { throw 'Current-build target must be a project-relative packaged executable under release.' }
  $target = [IO.Path]::GetFullPath((Join-Path $Root $normalized))
  $releaseRoot = [IO.Path]::GetFullPath((Join-Path $Root 'release'))
  if (-not $target.StartsWith($releaseRoot + [IO.Path]::DirectorySeparatorChar, [StringComparison]::OrdinalIgnoreCase)) { throw 'Current-build target escapes the release directory.' }
  $component = $Root
  foreach ($part in $normalized.Split('/')) {
    $component = Join-Path $component $part
    if (-not (Test-Path -LiteralPath $component)) { throw 'Current-build target is missing. No historical build was selected.' }
    $item = Get-Item -LiteralPath $component -Force
    if (($item.Attributes -band [IO.FileAttributes]::ReparsePoint) -ne 0) { throw 'Current-build target contains a link or junction (reparse point).' }
  }
  if (-not (Test-Path -LiteralPath $target -PathType Leaf)) { throw 'Current-build target is not an executable file.' }
  $actual = [Diagnostics.FileVersionInfo]::GetVersionInfo($target).ProductVersion
  if ([string]::IsNullOrWhiteSpace($actual) -or ($actual -ne $Version -and $actual -ne ($Version + '.0'))) { throw "Packaged executable version does not match project version $Version." }
  $stream = [IO.File]::OpenRead($target)
  $algorithm = [Security.Cryptography.SHA256]::Create()
  try { $digest = [BitConverter]::ToString($algorithm.ComputeHash($stream)).Replace('-', '').ToLowerInvariant() }
  finally { $algorithm.Dispose(); $stream.Dispose() }
  return @{ Path = $target; version = $Version; relativeExe = $normalized; sha256 = $digest }
}

try {
  if (-not $PSBoundParameters.ContainsKey('ProjectRoot')) { $ProjectRoot = Split-Path -Parent $PSScriptRoot }
  $ProjectRoot = [IO.Path]::GetFullPath($ProjectRoot)
  if ($InspectPackagedTarget) {
    $version = Get-ProjectVersion $ProjectRoot
    $verified = Get-VerifiedTarget $ProjectRoot $RelativeExe $version
    @{ version = $verified.version; relativeExe = $verified.relativeExe; sha256 = $verified.sha256 } | ConvertTo-Json -Compress
    exit 0
  }
  # A selected project build is authoritative; never silently open an older installation.
  $manifestPath = Join-Path $ProjectRoot 'release/current-build.json'
  $installed = if ($LocalAppData) { Join-Path $LocalAppData 'Programs/Canvas Atlas/Canvas Atlas.exe' } else { '' }
  if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf) -and $installed -and (Test-Path -LiteralPath $installed -PathType Leaf)) { $target = $installed }
  else {
    $manifestPath = Join-Path $ProjectRoot 'release/current-build.json'
    if (-not (Test-Path -LiteralPath $manifestPath -PathType Leaf)) { throw 'The current-build manifest is missing.' }
    $manifest = Get-Content -LiteralPath $manifestPath -Raw | ConvertFrom-Json
    $names = @($manifest.PSObject.Properties.Name)
    if ($names.Count -ne 3 -or @($names | Where-Object { $_ -notin @('version', 'relativeExe', 'sha256') }).Count -ne 0 -or $manifest.version -isnot [string] -or $manifest.relativeExe -isnot [string] -or $manifest.sha256 -isnot [string] -or $manifest.sha256 -cnotmatch '^[0-9a-f]{64}$') { throw 'The current-build manifest schema is invalid.' }
    $version = Get-ProjectVersion $ProjectRoot
    if ($manifest.version -ne $version) { throw 'The current-build manifest version is stale.' }
    $verified = Get-VerifiedTarget $ProjectRoot $manifest.relativeExe $version
    if ($verified.sha256 -cne $manifest.sha256) { throw 'The current-build executable hash does not match its manifest.' }
    $target = $verified.Path
  }
  if ($ResolveOnly) { Write-Output $target }
  else { Start-Process -FilePath $target -WindowStyle Hidden }
  exit 0
} catch {
  [Console]::Error.WriteLine(('Canvas Atlas could not select a verified build: ' + $_.Exception.Message + ' Run npm run package successfully, or reinstall Canvas Atlas, then try again.'))
  exit 1
}
