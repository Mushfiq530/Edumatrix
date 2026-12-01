@echo off
title Edumatrix
cd /d "%~dp0"

echo.
echo  ============================================
echo    Edumatrix - Online Learning Platform
echo  ============================================
echo.
echo  Demo logins (local testing only, from database/seed.sql):
echo    Student: rahul.verma@email.com / Password@123
echo    Teacher: aarav.sharma@email.com / Password@123
echo    Admin:   admin@edumatrix.com / Admin@12345
echo.

if not exist "backend\.env" (
    echo  [!] backend\.env is missing.
    echo      Copy backend\.env.example to backend\.env and fill in the DB passwords,
    echo      JWT_SECRET and JWT_REFRESH_SECRET - two DIFFERENT long random values.
    echo.
    pause
    exit /b 1
)

if not exist "backend\node_modules" (
    echo  [1/4] Installing backend dependencies...
    pushd backend
    call npm install
    popd
    echo.
)

if not exist "web\node_modules" (
    echo  [2/4] Installing web app dependencies...
    pushd web
    call npm install
    popd
    echo.
)

if not exist "web\dist\index.html" (
    echo  [3/4] Building the web app...
    pushd web
    call npm run build
    popd
    echo.
)

echo  [4/4] Starting Edumatrix ^(web + API^) on http://localhost:5000 (Ctrl+C to stop)
echo.
pushd backend
call npm start
popd
pause
