@echo off
cd /d "%~dp0"
title Bili DG-LAB
node.exe server.js --open
if errorlevel 1 pause
