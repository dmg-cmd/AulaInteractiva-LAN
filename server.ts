import express from "express";
import { createServer } from "http";
import { Server } from "socket.io";
// Vite is imported dynamically in dev mode to avoid bundling it in production
// import { createServer as createViteServer } from "vite";
import path from "path";
import { execSync } from "child_process";
import fs from "fs";
import * as XLSX from "xlsx";
import mammoth from "mammoth";
import open from "open";

// --- Helpers ---

const parseDocxQuiz = async (filePath: string): Promise<Quiz | null> => {
  try {
    const result = await mammoth.extractRawText({ path: filePath });
    const text = result.value;
    const lines = text.split("\n").map(l => l.trim()).filter(l => l.length > 0);
    
    const title = path.basename(filePath, ".docx");
    const questions: Question[] = [];
    let currentQuestion: Partial<Question> | null = null;
    
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      
      // Question pattern: "1. What is..." or "Question: ..." or just text if it's followed by options
      if (line.match(/^\d+[\.\)]/) || line.toLowerCase().startsWith("pregunta:") || (lines[i+1] && lines[i+1].match(/^[A-D][\.\:\)]/))) {
        if (currentQuestion && currentQuestion.text && currentQuestion.options?.length) {
          questions.push(currentQuestion as Question);
        }
        currentQuestion = {
          id: questions.length + 1,
          text: line.replace(/^\d+[\.\)]\s*/, "").replace(/^pregunta:\s*/i, ""),
          options: [],
          correct: "",
          feedback: ""
        };
        continue;
      }
      
      // Option pattern: "A: Option" or "A. Option"
      const optMatch = line.match(/^([A-D])[\.\:\)]\s*(.*)/i);
      if (optMatch && currentQuestion) {
        currentQuestion.options?.push({ id: optMatch[1].toUpperCase(), text: optMatch[2] });
        continue;
      }
      
      // Correct answer pattern: "Respuesta: A" or "Correcta: A"
      const correctMatch = line.match(/^(respuesta|correcta):\s*([A-D])/i);
      if (correctMatch && currentQuestion) {
        currentQuestion.correct = correctMatch[2].toUpperCase();
        continue;
      }
      
      // Feedback pattern: "Feedback: ..."
      if (line.toLowerCase().startsWith("feedback:") && currentQuestion) {
        currentQuestion.feedback = line.replace(/^feedback:\s*/i, "");
        continue;
      }
    }
    
    if (currentQuestion && currentQuestion.text && currentQuestion.options?.length) {
      questions.push(currentQuestion as Question);
    }
    
    return questions.length > 0 ? { id: title, title, questions } : null;
  } catch (err) {
    console.error(`Error al analizar docx ${filePath}:`, err);
    return null;
  }
};

const parseExcelCourse = (filePath: string): Course | null => {
  try {
    const workbook = XLSX.readFile(filePath);
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data: any[] = XLSX.utils.sheet_to_json(worksheet);
    
    const name = path.basename(filePath, path.extname(filePath));
    const students: Student[] = data.map((row, i) => {
      // Look for common name columns
      const studentName = row.Nombre || row.Name || row.Alumno || Object.values(row)[0];
      return {
        id: `s-${i}`,
        name: String(studentName),
        connected: false,
        points: Number(row.Puntos || row.Points || 0)
      };
    });
    
    return { id: name, name, students };
  } catch (err) {
    console.error(`Error al analizar excel ${filePath}:`, err);
    return null;
  }
};

// --- Auto-install Dependencies ---
const checkAndInstallDependencies = () => {
  const nodeModulesPath = path.join(process.cwd(), "node_modules");
  if (!fs.existsSync(nodeModulesPath)) {
    console.log(">>> node_modules no encontrado. Iniciando instalación automática...");
    try {
      execSync("npm install", { stdio: "inherit" });
      console.log(">>> Instalación completada con éxito.");
    } catch (error) {
      console.error(">>> Error durante la instalación automática:", error);
    }
  }
};

// --- Types ---
interface Student {
  id: string;
  name: string;
  connected: boolean;
  points: number;
  socketId?: string;
}

interface Question {
  id: number;
  text: string;
  options: { id: string; text: string }[];
  correct: string;
  feedback?: string;
}

interface Quiz {
  id: string;
  title: string;
  questions: Question[];
}

interface Course {
  id: string;
  name: string;
  students: Student[];
}

interface GameState {
  courses: { id: string; name: string }[];
  quizzes: { id: string; title: string }[];
  selectedCourseId: string | null;
  selectedQuizId: string | null;
  students: Student[];
  connectedStudents: Student[];
  currentQuestion: Question | null;
  currentQuestionIndex: number;
  status: "setup" | "lobby" | "question" | "results" | "finished";
  timer: number;
  maxTime: number;
  showAnswer: boolean;
  responses: { studentId: string; answerId: string; time: number }[];
  ranking: Student[];
}

async function startServer() {
  // Ejecutar verificación de dependencias antes de iniciar
  checkAndInstallDependencies();

  const app = express();
  const httpServer = createServer(app);
  const io = new Server(httpServer);
  const PORT = 3000;

  const COURSES_DIR = path.join(process.cwd(), "data", "courses");
  const QUIZZES_DIR = path.join(process.cwd(), "data", "quizzes");
  const HISTORY_DIR = path.join(process.cwd(), "data", "history");

  // Ensure directories exist
  if (!fs.existsSync(path.join(process.cwd(), "data"))) fs.mkdirSync(path.join(process.cwd(), "data"));
  if (!fs.existsSync(COURSES_DIR)) fs.mkdirSync(COURSES_DIR);
  if (!fs.existsSync(QUIZZES_DIR)) fs.mkdirSync(QUIZZES_DIR);
  if (!fs.existsSync(HISTORY_DIR)) fs.mkdirSync(HISTORY_DIR);

  let gameState: GameState = {
    courses: [],
    quizzes: [],
    selectedCourseId: null,
    selectedQuizId: null,
    students: [],
    connectedStudents: [],
    currentQuestion: null,
    currentQuestionIndex: 0,
    status: "setup",
    timer: 0,
    maxTime: 30,
    showAnswer: false,
    responses: [],
    ranking: []
  };

  const saveSessionHistory = () => {
    const sessionData = {
      date: new Date().toISOString(),
      course: gameState.selectedCourseId,
      quiz: gameState.selectedQuizId,
      students: gameState.students.map(({ name, points }) => ({ name, points })),
      results: gameState.responses
    };
    const fileName = `session-${Date.now()}.json`;
    fs.writeFileSync(path.join(HISTORY_DIR, fileName), JSON.stringify(sessionData, null, 2));
    console.log(`Historial guardado en ${fileName}`);
  };

  const loadMetadata = () => {
    // Scan for xlsx or csv in courses
    const courseFiles = fs.readdirSync(COURSES_DIR).filter(f => f.endsWith(".xlsx") || f.endsWith(".csv"));
    gameState.courses = courseFiles.map(f => ({ 
      id: f, 
      name: path.basename(f, path.extname(f)) 
    }));

    // Scan for docx in quizzes
    const quizFiles = fs.readdirSync(QUIZZES_DIR).filter(f => f.endsWith(".docx"));
    gameState.quizzes = quizFiles.map(f => ({ 
      id: f, 
      title: path.basename(f, ".docx") 
    }));
  };

  loadMetadata();

  let activeQuiz: Quiz | null = null;
  let timerInterval: NodeJS.Timeout | null = null;

  const broadcastState = () => {
    io.emit("state-update", gameState);
  };

  const updateRanking = () => {
    gameState.ranking = [...gameState.students]
      .sort((a, b) => b.points - a.points)
      .slice(0, 5);
    
    // Note: We don't save back to Excel as easily as JSON. 
    // Points are stored in memory for the duration of the session.
  };

  io.on("connection", (socket) => {
    socket.emit("state-update", gameState);

    socket.on("select-setup", async ({ courseId, quizId }: { courseId: string, quizId: string }) => {
      gameState.selectedCourseId = courseId;
      gameState.selectedQuizId = quizId;
      
      const course = parseExcelCourse(path.join(COURSES_DIR, courseId));
      if (course) {
        gameState.students = course.students.map((s: any) => ({ ...s, connected: false, socketId: undefined }));
      }
      
      const quiz = await parseDocxQuiz(path.join(QUIZZES_DIR, quizId));
      if (quiz) {
        activeQuiz = quiz;
      }
      
      gameState.status = "lobby";
      gameState.connectedStudents = [];
      broadcastState();
    });

    socket.on("upload-course", ({ name, students }: { name: string, students: string[] }) => {
      // Legacy
    });

    socket.on("upload-quiz", (quiz: Quiz) => {
      // Legacy
    });

    socket.on("student-join", (studentId: string) => {
      const student = gameState.students.find(s => s.id === studentId);
      if (student) {
        student.connected = true;
        student.socketId = socket.id;
        if (!gameState.connectedStudents.find(s => s.id === studentId)) {
          gameState.connectedStudents.push(student);
        }
        broadcastState();
      }
    });

    socket.on("start-session", ({ time }: { time: number }) => {
      if (!activeQuiz) return;
      gameState.maxTime = time;
      gameState.timer = time;
      gameState.currentQuestionIndex = 0;
      gameState.currentQuestion = activeQuiz.questions[0];
      gameState.status = "question";
      gameState.responses = [];
      gameState.showAnswer = false;
      broadcastState();

      if (timerInterval) clearInterval(timerInterval);
      timerInterval = setInterval(() => {
        if (gameState.timer > 0) {
          gameState.timer--;
          io.emit("timer-tick", gameState.timer);
          if (gameState.timer === 0) {
            gameState.status = "results";
            broadcastState();
          }
        }
      }, 1000);
    });

    socket.on("submit-answer", ({ studentId, answerId }: { studentId: string, answerId: string }) => {
      if (gameState.status !== "question") return;
      const alreadyAnswered = gameState.responses.find(r => r.studentId === studentId);
      if (alreadyAnswered) return;

      const responseTime = gameState.maxTime - gameState.timer;
      gameState.responses.push({ studentId, answerId, time: responseTime });

      if (answerId === gameState.currentQuestion?.correct) {
        const student = gameState.students.find(s => s.id === studentId);
        if (student) {
          const threshold = gameState.maxTime * 0.2;
          let points = 1000;
          if (responseTime > threshold) {
            const decay = (responseTime - threshold) / (gameState.maxTime - threshold);
            points = Math.max(500, Math.round(1000 - (decay * 500)));
          }
          student.points += points;
          updateRanking();
        }
      }
      broadcastState();

      if (gameState.responses.length === gameState.connectedStudents.length) {
        gameState.status = "results";
        if (timerInterval) clearInterval(timerInterval);
        broadcastState();
      }
    });

    socket.on("show-correct-answer", () => {
      gameState.showAnswer = true;
      broadcastState();
    });

    socket.on("next-question", () => {
      if (!activeQuiz) return;
      gameState.currentQuestionIndex++;
      if (gameState.currentQuestionIndex < activeQuiz.questions.length) {
        gameState.currentQuestion = activeQuiz.questions[gameState.currentQuestionIndex];
        gameState.status = "question";
        gameState.timer = gameState.maxTime;
        gameState.responses = [];
        gameState.showAnswer = false;
        broadcastState();

        if (timerInterval) clearInterval(timerInterval);
        timerInterval = setInterval(() => {
          if (gameState.timer > 0) {
            gameState.timer--;
            io.emit("timer-tick", gameState.timer);
            if (gameState.timer === 0) {
              gameState.status = "results";
              broadcastState();
            }
          }
        }, 1000);
      } else {
        gameState.status = "finished";
        gameState.currentQuestion = null;
        saveSessionHistory();
        broadcastState();
      }
    });

    socket.on("reset-to-setup", () => {
      gameState.status = "setup";
      gameState.selectedCourseId = null;
      gameState.selectedQuizId = null;
      gameState.students = [];
      gameState.connectedStudents = [];
      activeQuiz = null;
      broadcastState();
    });

    socket.on("disconnect", () => {
      const student = gameState.students.find(s => s.socketId === socket.id);
      if (student) {
        student.connected = false;
        gameState.connectedStudents = gameState.connectedStudents.filter(s => s.id !== student.id);
        broadcastState();
      }
    });
  });

  // Vite middleware for development
  if (process.env.NODE_ENV !== "production") {
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  httpServer.listen(PORT, "0.0.0.0", () => {
    const url = `http://localhost:${PORT}?role=teacher`;
    console.log(`Servidor ejecutándose en ${url}`);
    open(url);
  });
}

startServer();
