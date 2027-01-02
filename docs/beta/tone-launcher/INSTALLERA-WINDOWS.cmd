@echo off
setlocal
set "JDIR=%LOCALAPPDATA%\JUMP-Launcher"
if not exist "%JDIR%" mkdir "%JDIR%"
copy /y "%~dp0JUMP-Tone70.ps1" "%JDIR%\JUMP-Tone70.ps1" >nul || goto fail
reg add "HKCU\Software\Classes\jump-tone" /ve /d "URL:JUMP Tone Launcher" /f >nul || goto fail
reg add "HKCU\Software\Classes\jump-tone" /v "URL Protocol" /d "" /f >nul || goto fail
reg add "HKCU\Software\Classes\jump-tone\shell\open\command" /ve /d "\"%SystemRoot%\System32\WindowsPowerShell\v1.0\powershell.exe\" -NoProfile -File \"%JDIR%\JUMP-Tone70.ps1\" \"%%1\"" /f >nul || goto fail
echo JUMP Launcher installerad. Python behovs inte. Windows kan blockera osignerade PowerShell-skript enligt lokal policy.
pause
exit /b 0
:fail
echo Installationen misslyckades.
pause
exit /b 1
