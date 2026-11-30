@echo off
setlocal

echo.
echo  ============================================================
echo   CineView ^| Cinematic Movie Ticket Booking Platform
echo  ============================================================
echo.

:: Verify Node.js
where node >nul 2>&1
if %errorlevel% neq 0 (
    echo  [ERROR] Node.js is not installed or not in PATH.
    echo          Download from https://nodejs.org/
    pause & exit /b 1
)

:: Verify backend .env
if not exist "backend\.env" (
    echo  [ERROR] backend\.env not found.
    echo          Copy backend\.env.example to backend\.env and fill in credentials.
    pause & exit /b 1
)

:: Verify frontend installed
if not exist "frontend\node_modules" (
    echo  [INFO] Installing frontend dependencies...
    npm --prefix frontend install
)

:: Verify backend installed
if not exist "backend\node_modules" (
    echo  [INFO] Installing backend dependencies...
    npm --prefix backend install
)

echo  Starting backend on http://localhost:5000 ...
start "CineView Backend" cmd /k "cd /d %~dp0backend && npm run dev"

timeout /t 2 >nul

echo  Starting frontend on http://localhost:5173 ...
start "CineView Frontend" cmd /k "cd /d %~dp0frontend && npm run dev"

echo.
echo  Both servers are starting in separate windows.
echo  Frontend: http://localhost:5173
echo  Backend:  http://localhost:5000
echo  Health:   http://localhost:5000/api/health
echo.
echo  Close both windows or press Ctrl+C in each to stop.
echo.
pause
endlocal
