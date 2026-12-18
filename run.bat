@echo off
echo ========================================
echo   Battle City - Vite Dev Server
echo ========================================
echo.
echo Open your browser and go to:
echo   http://localhost:5173
echo.
echo Press Ctrl+C to stop the server.
echo.

where npm >nul 2>nul || (echo ERROR: npm not found. Install Node.js ^(https://nodejs.org/^) first.& pause& exit /b 1)
if not exist node_modules call npm install
call npm run dev
