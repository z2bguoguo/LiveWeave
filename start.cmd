@echo off
cd /d "%~dp0"
title LiveWeave
node.exe update.js --launch
if errorlevel 1 pause
