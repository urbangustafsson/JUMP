@echo off
setlocal
set "JDIR=%LOCALAPPDATA%\JUMP-Launcher"
if not exist "%JDIR%" mkdir "%JDIR%"
> "%JDIR%\open-tone.cmd" echo @echo off
>> "%JDIR%\open-tone.cmd" echo setlocal
>> "%JDIR%\open-tone.cmd" echo for %%%%B in ("%%ProgramFiles%%" "%%ProgramFiles(x86)%%") do for %%%%D in ("BOSS\BOSS TONE STUDIO for ME-80" "Roland\BOSS TONE STUDIO for ME-80" "BOSS TONE STUDIO for ME-80") do if exist "%%%%~B\%%%%~D\BOSS TONE STUDIO for ME-80.exe" (
>> "%JDIR%\open-tone.cmd" echo start "" "%%%%~B\%%%%~D\BOSS TONE STUDIO for ME-80.exe"
>> "%JDIR%\open-tone.cmd" echo exit /b 0
>> "%JDIR%\open-tone.cmd" echo )
>> "%JDIR%\open-tone.cmd" echo echo BOSS TONE STUDIO hittades inte pa standardplatsen.
>> "%JDIR%\open-tone.cmd" echo pause
reg add "HKCU\Software\Classes\jump-tone" /ve /d "URL:JUMP Tone Launcher" /f >nul || goto fail
reg add "HKCU\Software\Classes\jump-tone" /v "URL Protocol" /d "" /f >nul || goto fail
reg add "HKCU\Software\Classes\jump-tone\shell\open\command" /ve /d "\"%SystemRoot%\System32\cmd.exe\" /d /c \"\"%JDIR%\open-tone.cmd\"\"" /f >nul || goto fail
echo JUMP Launcher installerad. Ingen Python behovs.
pause
exit /b 0
:fail
echo Installationen misslyckades.
pause
exit /b 1
