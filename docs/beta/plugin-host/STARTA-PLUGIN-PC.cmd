@echo off
setlocal
cd /d "%~dp0"
if not exist ".venv\Scripts\python.exe" (
  echo Skapa forst en separat miljö med Python 3.12 64-bitars och installera requirements.txt enligt README.
  pause
  exit /b 1
)
".venv\Scripts\python.exe" JUMP-Plugin70.py
pause
