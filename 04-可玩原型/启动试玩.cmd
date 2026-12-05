@echo off
chcp 65001 >nul
cd /d "%~dp0"
where node >nul 2>nul
if errorlevel 1 (
  echo 需要本机已安装 Node.js。当前版本使用浏览器运行。
  pause
  exit /b 1
)
echo 猫咪挤一挤 - 完整20关试玩
echo 正在检查并启动后台服务...
node start-preview.mjs --open
if errorlevel 1 (
  echo 试玩未能启动，请查看 artifacts\service 中的日志。
  pause
  exit /b 1
)
echo 试玩已打开，后台服务会继续运行，可以关闭此窗口。
