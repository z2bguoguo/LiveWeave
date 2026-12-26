@echo off
cd /d "%~dp0"
title Bilibili Live Studio
node.exe update.js --launch
if errorlevel 1 pause
