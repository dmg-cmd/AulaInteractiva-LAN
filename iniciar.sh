# Script de inicio portable para Linux/macOS
echo "🚀 Iniciando AulaInteractiva..."

# Verificar si Node.js está instalado
if ! command -v node &> /dev/null
then
    echo "❌ Node.js no está instalado. Por favor instálalo desde https://nodejs.org/"
    read -p "Presiona Enter para salir..."
    exit
fi

# El modo prioritario es el "dist" (portable)
if [ -f "server-dist.cjs" ] && [ -d "dist" ]; then
    echo "📦 Iniciando versión optimizada..."
    NODE_ENV=production node server-dist.cjs
else
    echo "⚠️ Versión optimizada no encontrada. Intentando modo desarrollo..."
    # Verificar si node_modules existe
    if [ ! -d "node_modules" ]; then
        echo "📦 No se encontró node_modules. Instalando dependencias (requiere internet)..."
        npm install
    fi
    echo "🛠️ Generando versión portable por primera vez..."
    npm run bundle
    NODE_ENV=production node server-dist.cjs
fi

