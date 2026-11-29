@echo off
chcp 65001 >nul
title TeleTerm 3D — Game Launcher
cd /d "%~dp0"

echo ========================================================
echo            TELETERM 3D — OFFICIAL DESKTOP CLIENT
echo ========================================================
echo.

:: 1. Kiem tra va khoi dong Server Node.js (cong 4000) neu chua chay
netstat -ano | findstr :4000 | findstr LISTENING >nul
if %ERRORLEVEL% equ 0 (
    echo [*] Server TeleTerm (cong 4000) da san sang.
) else (
    echo [*] Server chua chay, dang tu dong khoi dong Server o background...
    start "TeleTerm Backend Server" /min cmd /c "node src/server/index.js"
    ping -n 4 127.0.0.1 >nul
)

:: 2. Neu nguoi dung yeu cau chay ban packaged release bang co --dist
if "%1"=="--dist" (
    if exist "dist\win-unpacked\TeleTerm.exe" (
        echo [*] Dang khoi dong TeleTerm tu dist\win-unpacked...
        start "" "dist\win-unpacked\TeleTerm.exe" %*
        exit /b 0
    )
)

:: 3. Khoi dong qua Electron Client (luon dong bo 100% voi source code moi nhat)
echo [*] Dang khoi dong TeleTerm Desktop Client...
call .\node_modules\.bin\electron.cmd . %*
