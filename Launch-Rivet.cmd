@echo off
setlocal
set "RIVET_TARGET_DIR=%~dp0src-tauri\target"
set "RIVET_EXE="
for /f "usebackq delims=" %%I in (`powershell.exe -NoProfile -Command "$files = @('release/rivet.exe','release/rivet-current.exe','x86_64-pc-windows-msvc/release/rivet.exe'); $latest = $null; foreach ($name in $files) { $file = Get-Item -LiteralPath (Join-Path $env:RIVET_TARGET_DIR $name) -ErrorAction SilentlyContinue; if ($file -and (!$latest -or $file.LastWriteTimeUtc -gt $latest.LastWriteTimeUtc)) { $latest = $file } }; if ($latest) { $latest.FullName }"`) do set "RIVET_EXE=%%I"
if not defined RIVET_EXE (
  echo Build the release first: pnpm run tauri build --no-bundle
  pause
  exit /b 1
)
if "%~1"=="--path" (
  echo %RIVET_EXE%
  exit /b 0
)
start "" "%RIVET_EXE%"
