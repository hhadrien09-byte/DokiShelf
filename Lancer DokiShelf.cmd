@echo off
setlocal
cd /d "%~dp0"
if exist "%~dp0DokiShelf.exe" (
  start "" "%~dp0DokiShelf.exe"
  exit /b
)
title DokiShelf - Mod Launcher
where py >nul 2>&1
if not errorlevel 1 (
  py -3 -c "import sys; sys.exit(0 if sys.version_info >= (3,9) else 1)" >nul 2>&1
  if not errorlevel 1 goto runpy
)
where python >nul 2>&1
if not errorlevel 1 (
  python -c "import sys; sys.exit(0 if sys.version_info >= (3,9) else 1)" >nul 2>&1
  if not errorlevel 1 goto runpython
)
echo DokiShelf a besoin de Python 3.9 ou plus recent.
echo Aucune bibliotheque externe n'est requise.
echo.
where winget >nul 2>&1
if errorlevel 1 goto manual
choice /C ON /N /M "Installer Python 3.12 avec Windows Package Manager ? [O/N] "
if errorlevel 2 goto manual
winget install --id Python.Python.3.12 --exact
echo.
echo Ferme cette fenetre, puis relance DokiShelf.
pause
exit /b
:manual
echo Installe Python depuis https://www.python.org/downloads/windows/
echo Coche "Add python.exe to PATH", puis relance le lanceur.
start "" "https://www.python.org/downloads/windows/"
pause
exit /b
:runpy
for /f "usebackq delims=" %%P in (`py -3 -c "import sys; print(sys.executable)"`) do set "PYEXE=%%P"
goto silent
:runpython
for /f "usebackq delims=" %%P in (`python -c "import sys; print(sys.executable)"`) do set "PYEXE=%%P"
:silent
if not defined PYEXE goto manual
for %%P in ("%PYEXE%") do set "PYW=%%~dpPpythonw.exe"
if exist "%PYW%" (
  start "" "%PYW%" "%~dp0app.py"
  exit /b
)
rem Fallback for nonstandard Python installations: minimize the console.
start "DokiShelf" /min "%PYEXE%" "%~dp0app.py"
exit /b

