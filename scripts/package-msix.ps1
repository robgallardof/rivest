[CmdletBinding(DefaultParameterSetName = 'Store')]
param(
    [Parameter(Mandatory, ParameterSetName = 'Store')]
    [ValidatePattern('^[A-Za-z0-9.-]{3,50}$')]
    [string] $IdentityName,

    [Parameter(Mandatory, ParameterSetName = 'Store')]
    [ValidateNotNullOrEmpty()]
    [string] $Publisher,

    [Parameter(Mandatory, ParameterSetName = 'Store')]
    [ValidateNotNullOrEmpty()]
    [string] $PublisherDisplayName,

    [Parameter(Mandatory, ParameterSetName = 'Test')]
    [switch] $LocalTest,

    [string] $MakeAppxPath
)

$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$config = Get-Content (Join-Path $root 'src-tauri/tauri.conf.json') -Raw | ConvertFrom-Json
$frontend = Get-Content (Join-Path $root 'package.json') -Raw | ConvertFrom-Json
if ($config.version -cne $frontend.version -or $config.version -notmatch '^\d+\.\d+\.\d+$') {
    throw 'Expected matching three-part versions in package.json and tauri.conf.json.'
}
$version = "$($config.version).0"
if ($LocalTest) {
    $IdentityName = 'Rivet.LocalTest'
    $Publisher = 'CN=Rivet Local Test, OID.2.25.311729368913984317654407730594956997722=1'
    $PublisherDisplayName = 'Rivet Local Test'
} elseif ($Publisher -match '2\.25\.311729368913984317654407730594956997722') {
    throw 'Use the exact Store publisher from Partner Center for submission builds.'
}

if (-not $MakeAppxPath) {
    $sdkBin = Join-Path ${env:ProgramFiles(x86)} 'Windows Kits/10/bin'
    $sdkTool = Get-ChildItem -LiteralPath $sdkBin -Directory -ErrorAction SilentlyContinue |
        Where-Object { $_.Name -match '^\d+(\.\d+){3}$' } |
        Sort-Object { [version]$_.Name } -Descending |
        ForEach-Object { Join-Path $_.FullName 'x64/MakeAppx.exe' } |
        Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } |
        Select-Object -First 1
    if (-not $sdkTool) { throw 'Install the Windows SDK or pass -MakeAppxPath.' }
    $MakeAppxPath = $sdkTool
}

$binary = Join-Path $root 'src-tauri/target/release/rivet.exe'
if (-not (Test-Path -LiteralPath $binary -PathType Leaf)) {
    throw 'Build the x64 release first with pnpm run tauri build --ci --no-bundle.'
}
if ((Get-Item -LiteralPath $binary).VersionInfo.FileVersion -ne $config.version) {
    throw 'The Windows executable version differs from the package version. Rebuild Rivest.'
}

$stage = New-Item -ItemType Directory -Path ([IO.Path]::Combine([IO.Path]::GetTempPath(), "rivet-msix-$([guid]::NewGuid())"))
try {
    $assets = New-Item -ItemType Directory -Path (Join-Path $stage.FullName 'Assets')
    $icons = Join-Path $root 'src-tauri/icons'
    foreach ($name in @('StoreLogo.png', 'Square150x150Logo.png', 'Square44x44Logo.png')) {
        Copy-Item -LiteralPath (Join-Path $icons $name) -Destination $assets.FullName
    }
    Copy-Item -LiteralPath $binary, (Join-Path $root 'LICENSE') -Destination $stage.FullName
    [xml]$manifest = Get-Content (Join-Path $PSScriptRoot 'AppxManifest.xml') -Raw
    $manifest.Package.Identity.SetAttribute('Name', $IdentityName)
    $manifest.Package.Identity.SetAttribute('Publisher', $Publisher)
    $manifest.Package.Identity.SetAttribute('Version', $version)
    $manifest.Package.Properties.PublisherDisplayName = $PublisherDisplayName
    $manifest.Save((Join-Path $stage.FullName 'AppxManifest.xml'))

    $outDir = Join-Path $root 'src-tauri/target/store'
    New-Item -ItemType Directory -Path $outDir -Force | Out-Null
    $channel = if ($LocalTest) { 'local-test' } else { 'store' }
    $output = Join-Path $outDir "Rivest_${version}_x64_${channel}.msix"
    & $MakeAppxPath pack /d $stage.FullName /p $output /o
    if ($LASTEXITCODE -ne 0) { throw "MakeAppx failed ($LASTEXITCODE)." }
    Get-Item -LiteralPath $output
} finally {
    $tempRoot = (Resolve-Path -LiteralPath ([IO.Path]::GetTempPath())).Path
    $stagePath = (Resolve-Path -LiteralPath $stage.FullName).Path
    if ([IO.Path]::GetDirectoryName($stagePath) -eq $tempRoot.TrimEnd('\', '/') -and $stage.Name -like 'rivet-msix-*') {
        Remove-Item -LiteralPath $stagePath -Recurse -Force
    }
}
