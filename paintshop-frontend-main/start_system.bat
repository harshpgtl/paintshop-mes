@echo off
setlocal enabledelayedexpansion
title PaintShop MES Station - Quick Launcher

echo ============================================================
echo           PaintShop MES - Quick System Launcher
echo ============================================================
echo.

:: 1. Check and launch Flume Vision Backend (Port 8000)
netstat -ano | findstr LISTENING | findstr :8000 >nul 2>&1
if %errorlevel% neq 0 (
    echo [1/2] Starting Flume Vision Backend on port 8000...
    start "Flume Vision Backend [Port 8000]" /D "D:\Projects\Flume" cmd /k "python app.py --port 8000"
) else (
    echo [1/2] Flume Vision Backend is already running on port 8000.
)

:: 2. Check and launch PaintShopMES Next.js Dashboard (Port 3000)
netstat -ano | findstr LISTENING | findstr :3000 >nul 2>&1
if %errorlevel% neq 0 (
    echo [2/2] Starting PaintShopMES Dashboard on port 3000...
    start "PaintShopMES Dashboard [Port 3000]" /D "D:\Projects\PaintShopMES" cmd /k "npm run dev -- --port 3000"
) else (
    echo [2/2] PaintShopMES Dashboard is already running on port 3000.
)

:: 3. Fast grace delay before launching browser
timeout /t 1 /nobreak >nul

:: 4. Open dashboard in default browser
echo.
echo Launching PaintShopMES in browser...
start http://localhost:3000

echo.
echo ============================================================
echo System Online:
echo   - Frontend: http://localhost:3000
echo   - Backend:  http://127.0.0.1:8000
echo ============================================================
timeout /t 2 /nobreak >nul
exit
