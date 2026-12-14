@echo off
chcp 936 >nul
title 乌合集 · 本地预览
cd /d "%~dp0.."
echo.
echo  乌合集 本地预览
echo  地址    http://127.0.0.1:8130/
echo  根目录  %CD%
echo  关掉这个窗口就停止服务
echo.
start "" /min cmd /c "python -m http.server 8130 --directory ""%CD%"""
timeout /t 2 >nul
start "" http://127.0.0.1:8130/
echo  浏览器已打开。按任意键停止服务...
pause >nul
taskkill /f /im python.exe >nul 2>&1