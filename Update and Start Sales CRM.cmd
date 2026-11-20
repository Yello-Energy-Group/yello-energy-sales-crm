@echo off
setlocal
cd /d "%~dp0"
for /f "delims=" %%b in ('git branch --show-current') do set "DEMO_BRANCH=%%b"
if not "%DEMO_BRANCH%"=="demo/sales-crm-60-prospects" (
  echo Open the demo/sales-crm-60-prospects checkout to use this launcher.
  goto failed
)
git pull --ff-only || goto failed
call pnpm install --frozen-lockfile || goto failed
call pnpm demo || goto failed
exit /b 0
:failed
pause
exit /b 1
