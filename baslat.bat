@echo off
chcp 65001 >nul
title WP Sesli Sticker Botu ve Web Studyosu
cd /d "%~dp0"

echo ====================================================
echo  WP Sesli Sticker Botu ^& Web Studyosu
echo ====================================================

where node >nul 2>nul
if %errorlevel% neq 0 (
    echo [HATA] Bilgisayarinizda Node.js kurulu degil!
    echo Lutfen https://nodejs.org adresinden LTS surumunu kurun
    echo veya PowerShell'e su komutu yazin: winget install OpenJS.NodeJS.LTS
    echo.
    pause
    exit /b 1
)

where ffmpeg >nul 2>nul
if %errorlevel% neq 0 (
    echo [UYARI] Bilgisayarinizda FFmpeg bulunamadi!
    echo Video ve ses donusumu icin FFmpeg gereklidir.
    echo Kurmak icin PowerShell veya CMD acip su komutu calistirin:
    echo   winget install Gyan.FFmpeg
    echo Kurduktan sonra bu pencereyi kapatip baslat.bat'i tekrar acin.
    echo.
    pause
    exit /b 1
)

if not exist "node_modules\" (
    echo [1/2] Ilk kurulum yapiliyor, gerekli paketler indiriliyor...
    call npm install
    if %errorlevel% neq 0 (
        echo [HATA] Paket kurulumu basarisiz oldu!
        pause
        exit /b 1
    )
    echo.
)

echo [BASLATILIYOR] Web Studyosu aciliyor: http://localhost:3030
start "" "http://localhost:3030"
node src/index.js
pause
