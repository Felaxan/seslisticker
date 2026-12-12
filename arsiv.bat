@echo off
chcp 65001 >nul
cd /d "%~dp0"
title Stickerpop
if not exist node_modules\qrcode-generator call npm ci
node platform\server.js
pause
