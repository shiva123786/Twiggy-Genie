@echo off
if not exist node_modules (
  echo Dependencies are missing. Run setup.bat first.
  pause
  exit /b 1
)
if not exist .env copy .env.example .env >nul
npm start
pause
