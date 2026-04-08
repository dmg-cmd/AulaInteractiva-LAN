# 📘 Guía Técnica de AulaInteractiva

Esta guía contiene la documentación técnica detallada sobre la arquitectura, componentes y lógica de la aplicación. Es ideal para replicar su estructura en otros proyectos o entender su funcionamiento interno.

---

## 🏗️ 1. Arquitectura del Sistema
La aplicación utiliza un modelo **Cliente-Servidor** robusto:
- **Tecnologías**: Node.js, Express, Socket.io, React, TypeScript y Vite.
- **Modo de Operación**: Tiempo real (Full Duplex).
- **Entorno**: Diseñado para redes locales (LAN) con capacidad de portabilidad total mediante bundling.

## 📊 2. Modelos de Datos (Interfaces Clave)

### Estudiante
```typescript
{
  id: string; // ID único generado desde el nombre
  name: string; // Nombre completo del alumno
  connected: boolean; // Estado de conexión actual
  points: number; // Puntos acumulados en la sesión
}
```

### Pregunta y Cuestionario
```typescript
{
  id: number;
  text: string;
  options: [{ id: string, text: string }];
  correct: string; // ID de la opción (A, B, C...)
  feedback?: string; // Explicación de la respuesta
}
```

### Estado Global (GameState)
Es el objeto principal de sincronización que el servidor emite a todos los clientes:
- Alumnos conectados y ranking.
- Pregunta actual y estado del cronómetro.
- Fase del juego: `setup`, `lobby`, `question`, `results`, `finished`.

## ⚙️ 3. Lógica del Servidor (Backend)

### Motores de Análisis
1.  **Analizador de Excel**: Extrae listas de alumnos de archivos `.xlsx` o `.csv` ubicados en `data/courses`.
2.  **Analizador de Word**: Utiliza la librería `mammoth` para procesar archivos `.docx` en `data/quizzes`. Identifica automáticamente preguntas y opciones mediante patrones de texto.

### Sistema de Puntaje Dinámico
Calcula los puntos basándose en la velocidad de respuesta:
- **Fase de Oro (Primer 20% del tiempo)**: 1000 puntos fijos.
- **Fase de Decaimiento**: El puntaje baja linealmente desde 1000 hasta 500 puntos conforme pasa el tiempo.
- **Mínimo**: 500 puntos por respuesta correcta al final del tiempo.

## 🖥️ 4. Componentes y Vistas (Frontend)
La interfaz se divide en tres módulos principales dentro de `App.tsx`:

1.  **TeacherView (Docente)**:
    - Gestión de archivos y configuración inicial.
    - Lanzamiento de preguntas y control de fases.
    - Visualización de alumnos en línea.
2.  **ProjectionView (Proyectores/Pantalla)**:
    - Interfaz limpia diseñada para visibilidad a distancia.
    - Código QR gigante generado dinámicamente.
    - Animaciones de temporizador y tabla de ranking.
3.  **StudentView (Alumnos)**:
    - Controladores táctiles grandes para responder.
    - Feedback visual inmediato al enviar respuesta.
    - Persistencia de sesión en `localStorage`.

## 📡 5. Protocolo de Comunicación (WebSockets)

| Evento de Envío | Origen | Descripción |
| :--- | :--- | :--- |
| `state-update` | Servidor | Sincroniza a todos con el último estado. |
| `student-join` | Alumno | Notifica que un estudiante se ha conectado. |
| `submit-answer` | Alumno | Envía la respuesta y el tiempo registrado. |
| `start-session` | Docente | Activa el motor de juego y cronómetro. |
| `next-question` | Docente | Avanza el índice de pregunta global. |

## 🎒 6. Sistema de Portabilidad y Bundling

Para que la aplicación sea **totalmente portable**:
- **Proceso**: Se utiliza `esbuild` para compilar todo el servidor y sus dependencias en un solo archivo `server-dist.cjs`.
- **Ventaja**: No se requiere de la carpeta `node_modules` ni de internet en la máquina de destino.
- **Lanzadores**: Los archivos `iniciar.bat` y `iniciar.sh` detectan automáticamente la versión optimizada para una ejecución instantánea.

---
*Esta guía es propiedad técnica del proyecto AulaInteractiva y sirve como documentación base para su escalabilidad.*
