@echo off
setlocal
node --version >nul 2>&1
if errorlevel 1 (
  echo Node.js is not installed. Install Node.js 22.13 or newer from https://nodejs.org/
  pause
  exit /b 1
)
echo Installing project dependencies...
npm ci
if errorlevel 1 (
  echo Dependency installation failed. Check your internet connection and package registry access.
  pause
  exit /b 1
)
if not exist .env copy .env.example .env >nul
echo Setup complete. Edit .env if needed, then run start.bat.
pause
