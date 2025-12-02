@echo off
REM WhatsApp Multi-Session Setup Script for Windows
REM This script will install dependencies and start the application

echo ================================================
echo WhatsApp Multi-Session Manager - Setup
echo ================================================
echo.

REM Check if Node.js is installed
where node >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] Node.js is not installed!
    echo Please install Node.js from: https://nodejs.org/
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('node --version') do set NODE_VERSION=%%i
echo [OK] Node.js found: %NODE_VERSION%

REM Check if npm is installed
where npm >nul 2>nul
if %ERRORLEVEL% NEQ 0 (
    echo [ERROR] npm is not installed!
    pause
    exit /b 1
)

for /f "tokens=*" %%i in ('npm --version') do set NPM_VERSION=%%i
echo [OK] npm found: %NPM_VERSION%
echo.

REM Install dependencies
echo Installing dependencies...
call npm install

echo.
echo ================================================
echo Setup complete!
echo ================================================
echo.
echo To start the application, run:
echo   npm start
echo.
echo Keyboard shortcuts:
echo   Ctrl+T    - Add new session
echo   Ctrl+W    - Close current session
echo   Ctrl+H    - Hide/Show session
echo   Ctrl++/-  - Zoom in/out
echo   Ctrl+0    - Reset zoom
echo.
pause
