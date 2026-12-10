<#
.SYNOPSIS
    1-Click Native Windows Installer for ArkOS Desktop Studio.
.DESCRIPTION
    Sets up ArkOS as a real native Windows desktop app (Edge WebView2 + silent
    Node.js backend), installs dependencies cleanly inside this folder, and adds
    Start Menu + Desktop shortcuts with the ArkOS icon.
    Never overwrites an existing .env file or your .arkos-data folder.
#>
[CmdletBinding()]
param(
    [switch]$NoLaunch,
    [switch]$SkipBuild
)

$ErrorActionPreference = "Stop"
$AppDir = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $AppDir

Write-Host ""
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host "  ArkOS Desktop Studio — Windows Setup   " -ForegroundColor Cyan
Write-Host "=========================================" -ForegroundColor Cyan
Write-Host ""

# 1. Check Node.js
$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Host "[ERROR] Node.js 22+ is required." -ForegroundColor Red
    Write-Host "Download it from: https://nodejs.org/en/download" -ForegroundColor Yellow
    exit 1
}
$nodeVer = (& node -v).Trim()
Write-Host "[OK] Node.js found: $nodeVer" -ForegroundColor Green

# 2. Check Python 3 (for the OS-signed native WebView2 desktop window)
$pyExe = $null
foreach ($candidate in @("python", "py")) {
    $cmd = Get-Command $candidate -ErrorAction SilentlyContinue
    if ($cmd) {
        $pyExe = $candidate
        break
    }
}
if (-not $pyExe) {
    Write-Host "[ERROR] Python 3.10+ is required for the native Windows desktop window." -ForegroundColor Red
    Write-Host "Download it from: https://www.python.org/downloads/windows/" -ForegroundColor Yellow
    exit 1
}
Write-Host "[OK] Python launcher found: $pyExe" -ForegroundColor Green

# 3. Ensure .env exists (never overwrite user keys!)
$envFile = Join-Path $AppDir ".env"
$envExample = Join-Path $AppDir ".env.example"
if (-not (Test-Path $envFile) -and (Test-Path $envExample)) {
    Copy-Item $envExample $envFile
    Write-Host "[OK] Created .env from .env.example (edit anytime inside ArkOS Settings)" -ForegroundColor Green
}

# 4. Install npm packages & build if needed
$nodeModules = Join-Path $AppDir "node_modules"
$prevErrPref = $ErrorActionPreference
$ErrorActionPreference = "Continue"
if (-not (Test-Path $nodeModules)) {
    Write-Host "[..] Installing ArkOS Node.js packages (first run only)..." -ForegroundColor Cyan
    & npm.cmd install --no-audit --no-fund
    if ($LASTEXITCODE -ne 0) {
        $ErrorActionPreference = $prevErrPref
        throw "npm install failed with exit code $LASTEXITCODE"
    }
}

$serverEntry = Join-Path $AppDir "server\dist\index.js"
$webIndex = Join-Path $AppDir "web\dist\index.html"
if (-not $SkipBuild -and ((-not (Test-Path $serverEntry)) -or (-not (Test-Path $webIndex)))) {
    Write-Host "[..] Building ArkOS server and desktop UI..." -ForegroundColor Cyan
    & npm.cmd run build
    if ($LASTEXITCODE -ne 0) {
        $ErrorActionPreference = $prevErrPref
        throw "npm run build failed with exit code $LASTEXITCODE"
    }
}
$ErrorActionPreference = $prevErrPref
Write-Host "[OK] ArkOS application files are ready." -ForegroundColor Green

# 5. Create isolated Python virtual environment for Microsoft Edge WebView2 shell
$venvDir = Join-Path $AppDir ".desktop-venv"
$venvPython = Join-Path $venvDir "Scripts\python.exe"
$venvPythonw = Join-Path $venvDir "Scripts\pythonw.exe"

if (-not (Test-Path $venvPython)) {
    Write-Host "[..] Creating isolated desktop window runtime (.desktop-venv)..." -ForegroundColor Cyan
    if ($pyExe -eq "py") {
        & py -3 -m venv $venvDir
    } else {
        & python -m venv $venvDir
    }
    if ($LASTEXITCODE -ne 0) { throw "Failed to create Python virtual environment." }
}

# Use PSF-signed python.exe -m pip (compatible with Windows Smart App Control)
Write-Host "[..] Ensuring pywebview desktop shell is installed..." -ForegroundColor Cyan
$prevErrPref = $ErrorActionPreference
$ErrorActionPreference = "Continue"
& $venvPython -c "import webview" *> $null
$hasWebview = ($LASTEXITCODE -eq 0)
if (-not $hasWebview) {
    & $venvPython -m pip install --disable-pip-version-check --quiet -r (Join-Path $AppDir "desktop\requirements.txt")
    if ($LASTEXITCODE -ne 0) {
        $ErrorActionPreference = $prevErrPref
        throw "Failed to install pywebview."
    }
}
$ErrorActionPreference = $prevErrPref
Write-Host "[OK] Native WebView2 desktop runtime ready." -ForegroundColor Green

# 6. Create Start Menu, Desktop & Folder Shortcuts with ArkOS Icon
$desktopScript = Join-Path $AppDir "desktop\arkos_desktop.py"
$iconPath = Join-Path $AppDir "build\icon.ico"
$targetExe = if (Test-Path $venvPythonw) { $venvPythonw } else { $venvPython }

$wsh = New-Object -ComObject WScript.Shell
$shortcutTargets = @(
    (Join-Path ([Environment]::GetFolderPath("Programs")) "ArkOS.lnk"),
    (Join-Path ([Environment]::GetFolderPath("Desktop")) "ArkOS.lnk"),
    (Join-Path $AppDir "ArkOS.lnk")
)

foreach ($lnkPath in $shortcutTargets) {
    $sc = $wsh.CreateShortcut($lnkPath)
    $sc.TargetPath = $targetExe
    $sc.Arguments = "`"$desktopScript`""
    $sc.WorkingDirectory = $AppDir
    $sc.Description = "ArkOS — Native Desktop AI Creative Studio"
    if (Test-Path $iconPath) {
        $sc.IconLocation = "$iconPath,0"
    }
    $sc.Save()
    Write-Host "[OK] Shortcut created: $lnkPath" -ForegroundColor Green
}

Write-Host ""
Write-Host "ArkOS is installed! Open it anytime from your Desktop or Start Menu." -ForegroundColor Cyan
Write-Host "Updates are delivered automatically from github.com/Hishamahmer/ArkOS." -ForegroundColor Gray
Write-Host ""

if (-not $NoLaunch) {
    Start-Process -FilePath $targetExe -ArgumentList "`"$desktopScript`"" -WorkingDirectory $AppDir
    Write-Host "[OK] Launched ArkOS Desktop." -ForegroundColor Green
}
