@echo off
cd /d "%~dp0"
echo ===== deploy %date% %time% ===== > deploy.log
if not exist .git (
  git init >> deploy.log 2>&1
  git branch -M main >> deploy.log 2>&1
)
git config user.email "ianmoon2004@snu.ac.kr"
git config user.name "InhaMoon"
git remote get-url origin >nul 2>&1
if errorlevel 1 git remote add origin https://github.com/InhaMoon/todo-app.git
git add -A >> deploy.log 2>&1
git commit -m "update %date% %time%" >> deploy.log 2>&1
git push -u origin main >> deploy.log 2>&1
echo exit code: %errorlevel% >> deploy.log
type deploy.log
echo.
echo ===== finished. close this window =====
pause
