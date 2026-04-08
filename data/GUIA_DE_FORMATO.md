# Guía de Formatos - AulaInteractiva

A partir de ahora, la aplicación ya no utiliza archivos `.json`. En su lugar, debes colocar tus archivos en las siguientes carpetas:

## 1. Alumnos y Cursos (`data/courses/`)
Debes usar archivos de **Excel (`.xlsx`)** o **CSV (`.csv`)**.

### Formato sugerido (Excel):
| Nombre | Puntos |
| :--- | :--- |
| Juan Pérez | 0 |
| María García | 1500 |
| Carlos Rodríguez | 500 |

*   La aplicación buscará automáticamente la primera columna si no encuentra una llamada "Nombre", "Name" o "Alumno".
*   La columna "Puntos" es opcional.

---

## 2. Cuestionarios (`data/quizzes/`)
Debes usar archivos de **Word (`.docx`)**.

### Estructura sugerida del Word:
Puedes escribirlo de forma natural. El servidor buscará patrones específicos:

```text
1. ¿Cuál es el océano más grande del mundo?
A: Océano Atlántico
B: Océano Índico
C: Océano Pacífico
D: Océano Ártico
Respuesta: C
Feedback: El océano Pacífico cubre más de un tercio de la superficie terrestre.

2. ¿Cuál es el elemento químico con el símbolo Au?
A: Plata
B: Oro
C: Cobre
D: Hierro
Respuesta: B
```

### Reglas para el Word:
*   **Pregunta**: Debe empezar con un número y un punto (ej: `1. `) o con la palabra `Pregunta:`.
*   **Opciones**: Deben empezar con la letra y dos puntos o punto (ej: `A: ` o `A. `).
*   **Respuesta**: Debe empezar con `Respuesta: ` o `Correcta: ` seguido de la letra.
*   **Feedback** (Opcional): Debe empezar con `Feedback: `.

---

**Nota**: Una vez que coloques los archivos en la carpeta correspondiente, reinicia el servidor o actualiza la página del docente para que aparezcan en la lista.
