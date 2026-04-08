@echo off
:: Script de inicio portable para Windows
title AulaInteractiva - Servidor
echo 🚀 Iniciando AulaInteractiva...

:: Verificar si Node.js está disponible
where node >nul 2>nul
if %errorlevel% neq 0 (
    echo ❌ Node.js no está instalado. Instálalo desde https://nodejs.org/
    pause
    exit /b
)

:: El modo prioritario es el "dist" (portable)
if exist server-dist.cjs (
    if exist dist (
        echo 📦 Iniciando versión optimizada...
        set NODE_ENV=production
        node server-dist.cjs
        exit /b
    )
)

:: Si no hay build, intentar generar o usar dev
echo ⚠️ Versión optimizada no encontrada. Intentando modo desarrollo...

if not exist node_modules (
    echo 📦 No se encontró node_modules. Instalando dependencias (requiere internet)...
    npm install
)

echo 🛠️ Generando versión portable por primera vez...
call npm run bundle
set NODE_ENV=production
node server-dist.cjs
pause

