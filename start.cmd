@echo off
cd /d "%~dp0"
title Bili DG-LAB
node.exe update.js --launch
if errorlevel 1 pause
