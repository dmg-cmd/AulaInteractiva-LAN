import React, { useState, useEffect } from "react";
import { io, Socket } from "socket.io-client";
import { QRCodeSVG } from "qrcode.react";
import Papa from "papaparse";
import { 
  School, 
  Users, 
  Monitor, 
  Settings, 
  Play, 
  Upload, 
  Wifi, 
  Timer as TimerIcon, 
  CheckCircle2, 
  PauseCircle, 
  ChevronRight, 
  Search,
  Trophy,
  ArrowRight,
  Eye,
  ListTodo,
  Lock
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import { clsx, type ClassValue } from "clsx";
import { twMerge } from "tailwind-merge";

// --- Utils ---
function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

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

interface Course {
  id: string;
  name: string;
  students: Student[];
}

interface Quiz {
  id: string;
  title: string;
  questions: Question[];
}

interface GameState {
  students: Student[];
  connectedStudents: Student[];
  currentQuestion: Question | null;
  currentQuestionIndex: number;
  status: "setup" | "lobby" | "question" | "results" | "finished";
  timer: number;
  maxTime: number;
  showAnswer: boolean;
  responses: any[];
  ranking: Student[];
  courses: Course[];
  quizzes: Quiz[];
  selectedCourseId: string | null;
  selectedQuizId: string | null;
}

// --- Components ---

const Layout = ({ children }: { children: React.ReactNode }) => {
  return (
    <div className="min-h-screen bg-[#faf8ff] text-[#191b22] font-sans selection:bg-primary/20">
      {children}
    </div>
  );
};

// --- Main App ---

export default function App() {
  const [view, setView] = useState<"student" | "teacher" | "projection">("student");
  const [socket, setSocket] = useState<Socket | null>(null);
  const [gameState, setGameState] = useState<GameState | null>(null);
  const [myStudentId, setMyStudentId] = useState<string | null>(localStorage.getItem("studentId"));
  const [selectedAnswer, setSelectedAnswer] = useState<string | null>(null);
  const [hasAnswered, setHasAnswered] = useState(false);

  useEffect(() => {
    const newSocket = io(window.location.origin);
    setSocket(newSocket);

    newSocket.on("state-update", (state: GameState) => {
      setGameState(state);
    });

    newSocket.on("timer-tick", (time: number) => {
      setGameState(prev => prev ? { ...prev, timer: time } : null);
    });

    // Check URL for view
    const params = new URLSearchParams(window.location.search);
    const role = params.get("role");
    if (role === "teacher") setView("teacher");
    else if (role === "projection") setView("projection");

    return () => {
      newSocket.disconnect();
    };
  }, []);

  // Reset answer state when question changes
  useEffect(() => {
    if (gameState?.status === "question") {
      setSelectedAnswer(null);
      setHasAnswered(false);
    }
  }, [gameState?.currentQuestionIndex, gameState?.status]);

  if (!gameState) return <div className="flex items-center justify-center h-screen">Cargando AulaInteractiva...</div>;

  if (view === "teacher") return <TeacherView socket={socket!} gameState={gameState} />;
  if (view === "projection") return <ProjectionView gameState={gameState} />;
  return <StudentView socket={socket!} gameState={gameState} myStudentId={myStudentId} setMyStudentId={setMyStudentId} selectedAnswer={selectedAnswer} setSelectedAnswer={setSelectedAnswer} hasAnswered={hasAnswered} setHasAnswered={setHasAnswered} />;
}

// --- Teacher View ---

function TeacherView({ socket, gameState }: { socket: Socket; gameState: GameState }) {
  const [activeTab, setActiveTab] = useState("panel");
  const [timeLimit, setTimeLimit] = useState(30);
  const [selectedCourse, setSelectedCourse] = useState<string>(gameState.selectedCourseId || "");
  const [selectedQuiz, setSelectedQuiz] = useState<string>(gameState.selectedQuizId || "");

  useEffect(() => {
    if (gameState.selectedCourseId) setSelectedCourse(gameState.selectedCourseId);
    if (gameState.selectedQuizId) setSelectedQuiz(gameState.selectedQuizId);
  }, [gameState.selectedCourseId, gameState.selectedQuizId]);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      Papa.parse(file, {
        complete: (results) => {
          const names = results.data.flat().filter(n => typeof n === "string" && n.trim() !== "");
          const courseName = file.name.replace(".csv", "");
          socket.emit("upload-course", { name: courseName, students: names });
        },
      });
    }
  };

  const handleQuizUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        try {
          const quizData = JSON.parse(event.target?.result as string);
          socket.emit("upload-quiz", quizData);
        } catch (err) {
          alert("Error al procesar el archivo JSON del cuestionario.");
        }
      };
      reader.readAsText(file);
    }
  };

  const handleConfirmSetup = () => {
    if (selectedCourse && selectedQuiz) {
      socket.emit("select-setup", { courseId: selectedCourse, quizId: selectedQuiz });
    }
  };

  if (gameState.status === "setup") {
    return (
      <Layout>
        <header className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-lg shadow-sm flex justify-between items-center px-6 h-16">
          <div className="flex items-center gap-3">
            <School className="text-primary w-6 h-6" />
            <h1 className="text-xl font-bold text-primary font-headline tracking-tight">AulaInteractiva - Configuración</h1>
          </div>
        </header>
        <main className="pt-24 pb-12 px-6 max-w-4xl mx-auto space-y-12">
          <div className="text-center space-y-4">
            <h2 className="text-4xl font-black font-headline text-primary">Configuración de la Sesión</h2>
            <p className="text-slate-500">Selecciona el curso y el cuestionario para comenzar.</p>
          </div>

          <div className="grid md:grid-cols-2 gap-8">
            {/* Course Selection */}
            <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 space-y-6">
              <div className="flex items-center gap-3 mb-2">
                <Users className="text-primary w-6 h-6" />
                <h3 className="text-xl font-bold">Seleccionar Curso</h3>
              </div>
              <div className="space-y-3">
                {gameState.courses.map(course => (
                  <button
                    key={course.id}
                    onClick={() => setSelectedCourse(course.id)}
                    className={cn(
                      "w-full p-4 rounded-2xl border text-left transition-all",
                      selectedCourse === course.id ? "border-primary bg-blue-50 ring-2 ring-primary/20" : "border-slate-100 hover:border-primary/30"
                    )}
                  >
                    <p className="font-bold">{course.name}</p>
                    <p className="text-xs text-slate-500">Archivo: {course.id}</p>
                  </button>
                ))}
                <div className="relative pt-4">
                  <button className="w-full p-4 rounded-2xl border-2 border-dashed border-slate-200 text-slate-500 flex items-center justify-center gap-2 bg-slate-50 cursor-default">
                    <Upload className="w-5 h-5" /> Coloque sus archivos (.xlsx, .csv) en data/courses
                  </button>
                </div>
              </div>
            </div>

            {/* Quiz Selection */}
            <div className="bg-white p-8 rounded-[2rem] shadow-sm border border-slate-100 space-y-6">
              <div className="flex items-center gap-3 mb-2">
                <ListTodo className="text-primary w-6 h-6" />
                <h3 className="text-xl font-bold">Seleccionar Cuestionario</h3>
              </div>
              <div className="space-y-3">
                {gameState.quizzes.map(quiz => (
                  <button
                    key={quiz.id}
                    onClick={() => setSelectedQuiz(quiz.id)}
                    className={cn(
                      "w-full p-4 rounded-2xl border text-left transition-all",
                      selectedQuiz === quiz.id ? "border-primary bg-blue-50 ring-2 ring-primary/20" : "border-slate-100 hover:border-primary/30"
                    )}
                  >
                    <p className="font-bold">{quiz.title}</p>
                    <p className="text-xs text-slate-500">Archivo: {quiz.id}</p>
                  </button>
                ))}
                <div className="relative pt-4">
                  <button className="w-full p-4 rounded-2xl border-2 border-dashed border-slate-200 text-slate-500 flex items-center justify-center gap-2 bg-slate-50 cursor-default">
                    <Upload className="w-5 h-5" /> Coloque sus archivos (.docx) en data/quizzes
                  </button>
                </div>
              </div>
            </div>
          </div>

          <div className="flex justify-center pt-8">
            <button
              disabled={!selectedCourse || !selectedQuiz}
              onClick={handleConfirmSetup}
              className="px-12 py-5 bg-primary text-white font-headline font-bold text-xl rounded-2xl shadow-xl shadow-primary/20 hover:scale-105 active:scale-95 disabled:opacity-50 disabled:scale-100 transition-all flex items-center gap-3"
            >
              <Play className="w-6 h-6" /> Confirmar Selección
            </button>
          </div>
        </main>
      </Layout>
    );
  }

  return (
    <Layout>
      <header className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-lg shadow-sm flex justify-between items-center px-6 h-16">
        <div className="flex items-center gap-3">
          <School className="text-primary w-6 h-6" />
          <h1 className="text-xl font-bold text-primary font-headline tracking-tight">AulaInteractiva</h1>
        </div>
        <div className="flex items-center gap-4">
          <div className="flex flex-col text-right hidden md:block">
            <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Servidor Activo</span>
            <span className="text-sm font-bold text-primary">Aula LAN 04</span>
          </div>
          <div className="w-10 h-10 rounded-full bg-primary-fixed border-2 border-primary/20 overflow-hidden">
            <img src="https://picsum.photos/seed/teacher/100/100" alt="Docente" className="w-full h-full object-cover" />
          </div>
        </div>
      </header>

      <div className="flex pt-16 h-screen">
        <aside className="w-72 bg-white border-r border-slate-100 flex flex-col pt-4">
          <div className="px-6 py-4 mb-4">
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-2xl bg-blue-50 flex items-center justify-center">
                <Users className="text-primary w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-black text-primary font-headline">Profesor</h3>
                <p className="text-xs text-slate-500">Aula LAN Activa</p>
              </div>
            </div>
          </div>
          <nav className="flex-1 px-4 space-y-1">
            <button 
              onClick={() => setActiveTab("panel")}
              className={cn(
                "w-full flex items-center gap-3 p-3 rounded-xl font-headline text-sm transition-all",
                activeTab === "panel" ? "bg-blue-50 text-primary" : "text-slate-600 hover:bg-slate-50"
              )}
            >
              <Monitor className="w-5 h-5" /> Panel Control
            </button>
            <button 
              onClick={() => setActiveTab("config")}
              className={cn(
                "w-full flex items-center gap-3 p-3 rounded-xl font-headline text-sm transition-all",
                activeTab === "config" ? "bg-blue-50 text-primary" : "text-slate-600 hover:bg-slate-50"
              )}
            >
              <Settings className="w-5 h-5" /> Configuración
            </button>
          </nav>
          <div className="p-6 mt-auto">
            <div className="p-4 bg-slate-50 rounded-2xl border border-slate-100">
              <p className="text-[10px] uppercase font-bold text-slate-400 mb-2">Estado del Sistema</p>
              <div className="flex items-center gap-2">
                <div className="w-2 h-2 rounded-full bg-secondary animate-pulse"></div>
                <span className="text-xs font-medium">Conexión Local Estable</span>
              </div>
            </div>
          </div>
        </aside>

        <main className="flex-1 p-8 overflow-y-auto">
          <div className="max-w-5xl mx-auto space-y-8">
            {activeTab === "panel" && (
              <>
                <div className="flex justify-between items-end">
                  <div className="space-y-1">
                    <h2 className="text-3xl font-black font-headline text-primary">Panel de Control Docente</h2>
                    <p className="text-slate-500">
                      Curso: <span className="font-bold text-slate-700">{gameState.courses.find(c => c.id === gameState.selectedCourseId)?.name}</span> | 
                      Cuestionario: <span className="font-bold text-slate-700">{gameState.quizzes.find(q => q.id === gameState.selectedQuizId)?.title}</span>
                    </p>
                  </div>
                  <div className="flex gap-4">
                    <div className="bg-white px-6 py-4 rounded-3xl shadow-sm border border-slate-100 flex flex-col items-center">
                      <span className="text-3xl font-black text-primary font-headline">{gameState.connectedStudents.length}</span>
                      <span className="text-[10px] font-bold uppercase text-slate-400">Conectados</span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-12 gap-6">
                  <div className="col-span-8 space-y-6">
                    <div className="bg-slate-50 rounded-[2.5rem] p-12 flex flex-col items-center justify-center text-center space-y-8 relative overflow-hidden">
                      <div className="space-y-2 relative z-10">
                        <h3 className="text-2xl font-bold text-slate-800">Escaneen para entrar</h3>
                        <p className="text-slate-500">Los estudiantes deben apuntar su cámara al código para unirse.</p>
                      </div>
                      
                      <div className="bg-white/80 backdrop-blur-xl p-10 rounded-[3rem] shadow-2xl border border-white/40">
                        <div className="bg-white p-4 rounded-2xl relative">
                          <QRCodeSVG 
                            value={`${window.location.origin}?role=student`} 
                            size={256}
                            level="H"
                            includeMargin={true}
                          />
                          <div className="absolute -top-2 -left-2 w-8 h-8 border-t-4 border-l-4 border-primary rounded-tl-xl"></div>
                          <div className="absolute -top-2 -right-2 w-8 h-8 border-t-4 border-r-4 border-primary rounded-tr-xl"></div>
                          <div className="absolute -bottom-2 -left-2 w-8 h-8 border-b-4 border-l-4 border-primary rounded-bl-xl"></div>
                          <div className="absolute -bottom-2 -right-2 w-8 h-8 border-b-4 border-r-4 border-primary rounded-br-xl"></div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 bg-primary/10 px-4 py-2 rounded-full">
                        <Wifi className="w-4 h-4 text-primary" />
                        <span className="text-xs font-bold text-primary">Red: Aula_LAN_04_5G</span>
                      </div>
                    </div>
                  </div>

                  <div className="col-span-4 space-y-6">
                    <div className="bg-slate-50 rounded-[2rem] flex flex-col h-full min-h-[500px]">
                      <div className="p-6 border-b border-slate-100">
                        <div className="flex justify-between items-center mb-4">
                          <h3 className="font-bold text-slate-800">Alumnos Conectados</h3>
                          <span className="px-3 py-1 bg-green-100 text-green-700 text-[10px] font-black rounded-full uppercase">En línea</span>
                        </div>
                        <div className="relative">
                          <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400 w-4 h-4" />
                          <input 
                            className="w-full bg-white border-none rounded-xl pl-10 text-sm focus:ring-2 focus:ring-primary/20" 
                            placeholder="Buscar alumno..." 
                          />
                        </div>
                      </div>
                      <div className="flex-1 overflow-y-auto p-4 space-y-3">
                        {gameState.connectedStudents.map((student) => (
                          <div key={student.id} className="bg-white rounded-2xl p-3 flex items-center gap-3 shadow-sm">
                            <div className="w-10 h-10 rounded-xl bg-blue-50 flex items-center justify-center font-bold text-primary">
                              {student.name.substring(0, 2).toUpperCase()}
                            </div>
                            <div className="flex-1 min-w-0">
                              <p className="text-sm font-bold truncate">{student.name}</p>
                              <p className="text-[10px] text-green-600 font-semibold">Conectado</p>
                            </div>
                            <div className="w-2 h-2 rounded-full bg-green-500 shadow-[0_0_8px_#22c55e]"></div>
                          </div>
                        ))}
                        {gameState.connectedStudents.length === 0 && (
                          <div className="text-center py-12 text-slate-400 text-sm italic">Esperando conexiones...</div>
                        )}
                      </div>
                      <div className="p-6">
                        <button 
                          disabled={gameState.connectedStudents.length === 0}
                          onClick={() => socket.emit("start-session", { time: timeLimit })}
                          className="w-full bg-primary text-white font-headline font-bold py-4 rounded-2xl shadow-lg active:scale-95 disabled:opacity-50 disabled:scale-100 transition-all flex items-center justify-center gap-2"
                        >
                          <Play className="w-5 h-5" /> Comenzar Sesión
                        </button>
                      </div>
                    </div>
                  </div>
                </div>
              </>
            )}

            {activeTab === "config" && (
              <div className="space-y-8">
                <header>
                  <h2 className="text-3xl font-bold text-primary">Configuración de Consulta</h2>
                  <p className="text-slate-500">Define los parámetros de tiempo y flujo.</p>
                </header>

                <div className="grid grid-cols-12 gap-6">
                  <div className="col-span-4 bg-white rounded-[1.5rem] p-8 flex flex-col items-center justify-center text-center shadow-sm border border-slate-100">
                    <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mb-6">
                      <TimerIcon className="text-primary w-8 h-8" />
                    </div>
                    <label className="text-xs font-bold text-slate-400 mb-2 uppercase tracking-widest">Tiempo Límite</label>
                    <div className="flex items-end gap-2">
                      <span className="text-6xl font-bold font-headline text-primary">{timeLimit}</span>
                      <span className="text-xl font-medium text-primary/60 pb-2 uppercase tracking-widest">seg</span>
                    </div>
                    <input 
                      type="range" 
                      min="10" 
                      max="120" 
                      value={timeLimit}
                      onChange={(e) => setTimeLimit(parseInt(e.target.value))}
                      className="w-full mt-8 h-2 bg-slate-100 rounded-full appearance-none cursor-pointer accent-primary" 
                    />
                    <div className="flex justify-between w-full mt-2 text-[10px] text-slate-400 font-bold">
                      <span>10s</span>
                      <span>120s</span>
                    </div>
                  </div>

                  <div className="col-span-8 bg-white rounded-[1.5rem] p-8 flex flex-col shadow-sm border border-slate-100">
                    <div className="flex justify-between items-start mb-6">
                      <div>
                        <h3 className="text-xl font-bold">Sistema de Puntaje</h3>
                        <p className="text-sm text-slate-500">Bonificación por rapidez y precisión</p>
                      </div>
                      <Trophy className="text-tertiary w-6 h-6" />
                    </div>
                    <div className="flex-1 flex flex-col justify-end min-h-[160px]">
                      <div className="flex items-end gap-1 h-32">
                        {[100, 85, 70, 55, 40, 30, 20, 10, 5].map((h, i) => (
                          <div 
                            key={i} 
                            style={{ height: `${h}%` }} 
                            className={cn(
                              "flex-1 rounded-t-lg transition-all",
                              i === 0 ? "bg-primary" : "bg-primary/20"
                            )}
                          />
                        ))}
                      </div>
                      <div className="flex justify-between mt-4 border-t border-slate-100 pt-2 text-[10px] font-bold text-slate-400">
                        <span className="text-primary">0% TIEMPO</span>
                        <span>20% UMBRAL</span>
                        <span>100% TIEMPO</span>
                      </div>
                    </div>
                    <div className="mt-6 p-4 bg-orange-50 rounded-xl flex gap-3 items-center">
                      <div className="w-2 h-2 rounded-full bg-tertiary"></div>
                      <p className="text-xs text-tertiary font-medium">
                        "Máximo puntaje en el primer 20% del tiempo, luego disminuye proporcionalmente".
                      </p>
                    </div>

                    <div className="mt-12 pt-8 border-t border-slate-100">
                      <h3 className="text-lg font-bold text-red-600 mb-4">Zona de Peligro</h3>
                      <button 
                        onClick={() => {
                          if (confirm("¿Estás seguro de que quieres reiniciar la sesión y volver a la selección de curso? Se perderán los puntos actuales.")) {
                            socket.emit("reset-to-setup");
                          }
                        }}
                        className="w-full p-4 bg-red-50 text-red-600 font-bold rounded-2xl border border-red-100 hover:bg-red-100 transition-all flex items-center justify-center gap-2"
                      >
                        <Lock className="w-4 h-4" /> Cambiar Curso o Reiniciar Todo
                      </button>
                    </div>
                  </div>

                  <div className="col-span-12 bg-slate-50 rounded-[2rem] p-10 border border-slate-200/50">
                    <div className="text-center mb-10">
                      <h3 className="text-2xl font-bold text-primary mb-2">Control de Fases de Sesión</h3>
                      <p className="text-slate-500">Avanza manualmente a través de los estados</p>
                    </div>
                    <div className="flex flex-wrap justify-center gap-6">
                      {[
                        { id: "question", label: "1. Mostrar Pregunta", icon: Eye, color: "bg-blue-50 text-primary" },
                        { id: "options", label: "2. Mostrar Opciones", icon: ListTodo, color: "bg-blue-50 text-primary" },
                        { id: "close", label: "3. Cerrar Respuestas", icon: Lock, color: "bg-orange-50 text-tertiary" },
                        { id: "answer", label: "4. Mostrar Correcta", icon: CheckCircle2, color: "bg-green-50 text-secondary" },
                      ].map((phase) => (
                        <button 
                          key={phase.id}
                          onClick={() => {
                            if (phase.id === "answer") socket.emit("show-correct-answer");
                          }}
                          className="flex flex-col items-center gap-4 p-6 bg-white rounded-3xl shadow-sm hover:shadow-md hover:scale-105 active:scale-95 transition-all w-44 group"
                        >
                          <div className={cn("w-14 h-14 rounded-full flex items-center justify-center transition-colors", phase.color)}>
                            <phase.icon className="w-7 h-7" />
                          </div>
                          <span className="font-bold text-xs text-slate-700">{phase.label}</span>
                        </button>
                      ))}
                      <button 
                        onClick={() => socket.emit("next-question")}
                        className="flex flex-col items-center gap-4 p-6 bg-primary rounded-3xl shadow-xl shadow-primary/20 hover:scale-105 active:scale-95 transition-all w-44 group"
                      >
                        <div className="w-14 h-14 rounded-full bg-white/20 flex items-center justify-center text-white">
                          <ArrowRight className="w-7 h-7" />
                        </div>
                        <span className="font-bold text-xs text-white">5. Siguiente Pregunta</span>
                      </button>
                    </div>
                    
                    {gameState.status === "finished" && (
                      <div className="mt-12 flex justify-center">
                        <button 
                          onClick={() => socket.emit("reset-to-setup")}
                          className="px-8 py-4 bg-white border-2 border-primary text-primary font-bold rounded-2xl hover:bg-blue-50 transition-all flex items-center gap-2"
                        >
                          Finalizar y Volver al Inicio
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            )}
          </div>
        </main>
      </div>
    </Layout>
  );
}

// --- Projection View ---

function ProjectionView({ gameState }: { gameState: GameState }) {
  return (
    <Layout>
      <header className="fixed top-0 w-full z-50 bg-white/80 backdrop-blur-lg shadow-sm flex justify-between items-center px-12 h-20">
        <div className="flex items-center gap-4">
          <School className="text-primary w-8 h-8" />
          <h1 className="font-headline text-2xl font-bold text-primary tracking-tight">AulaInteractiva</h1>
        </div>
        <div className="flex items-center gap-8">
          <div className="flex flex-col items-end">
            <span className="font-headline font-bold text-lg text-primary">
              {gameState.quizzes.find(q => q.id === gameState.selectedQuizId)?.title || "AulaInteractiva"}
            </span>
            <span className="text-sm text-slate-500 font-medium">
              Curso: {gameState.courses.find(c => c.id === gameState.selectedCourseId)?.name || "General"}
            </span>
          </div>
          <div className="h-12 w-12 rounded-full bg-blue-50 flex items-center justify-center border-2 border-primary/20 overflow-hidden">
            <img src="https://picsum.photos/seed/teacher/100/100" alt="Docente" className="w-full h-full object-cover" />
          </div>
        </div>
      </header>

      <main className="pt-32 pb-32 px-12 h-screen flex flex-col items-center justify-center max-w-[1600px] mx-auto w-full gap-12">
        {gameState.status === "setup" ? (
          <div className="text-center space-y-12">
            <div className="space-y-4">
              <h2 className="text-6xl font-black font-headline text-primary">AulaInteractiva</h2>
              <p className="text-2xl text-slate-500">Preparando la sesión... El docente está seleccionando el curso.</p>
            </div>
            <div className="w-32 h-32 border-8 border-primary/20 border-t-primary rounded-full animate-spin mx-auto"></div>
          </div>
        ) : gameState.status === "lobby" ? (
          <div className="text-center space-y-12">
            <div className="space-y-4">
              <h2 className="text-6xl font-black font-headline text-primary">¡Bienvenidos a la Clase!</h2>
              <p className="text-2xl text-slate-500">Escaneen el código para unirse a la sesión interactiva.</p>
            </div>
            <div className="bg-white p-12 rounded-[4rem] shadow-2xl border border-slate-100 inline-block">
              <QRCodeSVG 
                value={`${window.location.origin}?role=student`} 
                size={400}
                level="H"
                includeMargin={true}
              />
            </div>
            <div className="flex items-center justify-center gap-8">
              <div className="flex items-center gap-3 bg-blue-50 px-6 py-3 rounded-full">
                <Wifi className="text-primary w-6 h-6" />
                <span className="text-xl font-bold text-primary">Aula_LAN_04_5G</span>
              </div>
              <div className="flex items-center gap-3 bg-slate-50 px-6 py-3 rounded-full">
                <Users className="text-slate-400 w-6 h-6" />
                <span className="text-xl font-bold text-slate-600">{gameState.connectedStudents.length} Alumnos</span>
              </div>
            </div>
          </div>
        ) : (
          <>
            <section className="w-full text-center space-y-8">
              <div className="inline-block px-8 py-3 bg-blue-50 text-primary font-headline font-bold rounded-full text-lg tracking-widest uppercase">
                Pregunta {gameState.currentQuestionIndex + 1} de {gameState.quizzes.find(q => q.id === gameState.selectedQuizId)?.questions.length || 0}
              </div>
              <h2 className="font-headline text-6xl font-extrabold text-slate-900 leading-tight max-w-6xl mx-auto">
                {gameState.currentQuestion?.text}
              </h2>
            </section>

            <div className="w-full max-w-6xl space-y-6">
              <div className="flex justify-between items-end px-4">
                <div className="flex items-center gap-4">
                  <TimerIcon className="text-tertiary w-10 h-10" />
                  <span className="font-headline text-5xl font-black text-tertiary">{gameState.timer}s</span>
                </div>
                <div className="flex flex-col items-end">
                  <span className="text-4xl font-black font-headline text-primary">{gameState.responses.length} / {gameState.connectedStudents.length}</span>
                  <span className="text-sm font-bold text-slate-400 tracking-wider uppercase">Respuestas</span>
                </div>
              </div>
              <div className="h-8 w-full bg-slate-100 rounded-full overflow-hidden shadow-inner">
                <motion.div 
                  initial={{ width: "100%" }}
                  animate={{ width: `${(gameState.timer / gameState.maxTime) * 100}%` }}
                  transition={{ duration: 1, ease: "linear" }}
                  className="h-full bg-gradient-to-r from-primary to-blue-400 rounded-full"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-8 w-full max-w-7xl">
              {gameState.currentQuestion?.options.map((opt, i) => {
                const isCorrect = gameState.showAnswer && opt.id === gameState.currentQuestion?.correct;
                const isWrong = gameState.showAnswer && opt.id !== gameState.currentQuestion?.correct;
                
                return (
                  <motion.div 
                    key={opt.id}
                    initial={{ opacity: 0, y: 20 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.1 }}
                    className={cn(
                      "flex items-center p-10 rounded-[2.5rem] shadow-sm border-2 transition-all duration-500",
                      isCorrect ? "bg-green-50 border-green-500 scale-105 shadow-xl shadow-green-500/10" : 
                      isWrong ? "bg-white border-slate-100 opacity-40" :
                      "bg-white border-slate-100"
                    )}
                  >
                    <div className={cn(
                      "h-20 w-20 flex-shrink-0 rounded-2xl flex items-center justify-center text-white shadow-lg",
                      i === 0 ? "bg-blue-600" : i === 1 ? "bg-green-600" : i === 2 ? "bg-orange-600" : "bg-purple-600"
                    )}>
                      <span className="text-4xl font-black">{opt.id}</span>
                    </div>
                    <div className="ml-10">
                      <span className="font-headline text-4xl font-bold text-slate-800">{opt.text}</span>
                    </div>
                    {isCorrect && (
                      <div className="ml-auto">
                        <CheckCircle2 className="w-12 h-12 text-green-500" />
                      </div>
                    )}
                  </motion.div>
                );
              })}
            </div>
          </>
        )}
      </main>

      {/* Ranking Overlay */}
      <AnimatePresence>
        {(gameState.status === "results" || gameState.status === "finished") && (
          <motion.aside 
            initial={{ x: 400, opacity: 0 }}
            animate={{ x: 0, opacity: 1 }}
            exit={{ x: 400, opacity: 0 }}
            className="fixed right-12 top-1/2 -translate-y-1/2 w-96 bg-white/90 backdrop-blur-xl rounded-[3rem] shadow-2xl p-10 border border-white/40 z-40"
          >
            <div className="flex items-center gap-4 mb-10">
              <Trophy className="text-primary w-8 h-8" />
              <h3 className="font-headline font-bold text-2xl text-slate-800">Ranking {gameState.status === "finished" ? "Final" : "Parcial"}</h3>
            </div>
            <div className="space-y-6">
              {gameState.ranking.map((student, i) => (
                <motion.div 
                  key={student.id}
                  initial={{ x: 20, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  transition={{ delay: i * 0.1 }}
                  className="flex items-center justify-between"
                >
                  <div className="flex items-center gap-4">
                    <div className="relative">
                      <div className="h-14 w-14 rounded-2xl bg-blue-50 flex items-center justify-center font-black text-primary text-xl">
                        {student.name.substring(0, 2).toUpperCase()}
                      </div>
                      <div className={cn(
                        "absolute -top-2 -left-2 text-[10px] font-black h-6 w-6 rounded-full flex items-center justify-center text-white ring-4 ring-white",
                        i === 0 ? "bg-yellow-400" : i === 1 ? "bg-slate-300" : i === 2 ? "bg-orange-300" : "bg-blue-200"
                      )}>
                        {i + 1}
                      </div>
                    </div>
                    <div>
                      <p className="font-bold text-lg text-slate-800">{student.name}</p>
                      <p className="text-xs text-slate-400 font-bold uppercase tracking-widest">{student.points} pts</p>
                    </div>
                  </div>
                </motion.div>
              ))}
            </div>
          </motion.aside>
        )}
      </AnimatePresence>

      <footer className="fixed bottom-0 w-full z-50 bg-white/80 backdrop-blur-md border-t border-slate-100 flex justify-between items-center px-12 py-8">
        <div className="flex items-center gap-8">
          <div className="flex items-center gap-3">
            <div className="h-3 w-3 rounded-full bg-green-500 animate-pulse"></div>
            <span className="text-sm font-black text-green-600 uppercase tracking-widest">En Vivo</span>
          </div>
          <div className="h-8 w-[1px] bg-slate-200"></div>
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-slate-400 uppercase tracking-widest">Código:</span>
            <span className="font-headline font-black text-2xl tracking-widest text-primary">LAN-4892</span>
          </div>
        </div>
        <div className="flex gap-6">
          <div className="px-8 py-4 bg-slate-50 text-slate-600 font-headline font-bold rounded-2xl flex items-center gap-3">
            <PauseCircle className="w-6 h-6" /> Pausar
          </div>
          <div className="px-10 py-4 bg-primary text-white font-headline font-bold rounded-2xl shadow-lg shadow-primary/20 flex items-center gap-3">
            <CheckCircle2 className="w-6 h-6" /> Mostrar Respuesta Correcta
          </div>
        </div>
      </footer>
    </Layout>
  );
}

// --- Student View ---

function StudentView({ socket, gameState, myStudentId, setMyStudentId, selectedAnswer, setSelectedAnswer, hasAnswered, setHasAnswered }: { 
  socket: Socket; 
  gameState: GameState; 
  myStudentId: string | null; 
  setMyStudentId: (id: string | null) => void;
  selectedAnswer: string | null;
  setSelectedAnswer: (id: string | null) => void;
  hasAnswered: boolean;
  setHasAnswered: (val: boolean) => void;
}) {
  const handleJoin = (id: string) => {
    setMyStudentId(id);
    localStorage.setItem("studentId", id);
    socket.emit("student-join", id);
  };

  const handleSubmit = (answerId: string) => {
    if (hasAnswered || gameState.status !== "question") return;
    setSelectedAnswer(answerId);
    setHasAnswered(true);
    socket.emit("submit-answer", { studentId: myStudentId, answerId });
  };

  const myStudent = gameState.students.find(s => s.id === myStudentId);

  return (
    <Layout>
      <header className="sticky top-0 w-full z-50 bg-white border-b border-slate-100 h-16 flex justify-between items-center px-4">
        <div className="flex items-center gap-2">
          <School className="text-primary w-5 h-5" />
          <h1 className="text-lg font-bold tracking-tight font-headline">AulaInteractiva</h1>
        </div>
        {myStudent && (
          <div className="flex items-center gap-3">
            <div className="text-right">
              <p className="text-[10px] font-black text-slate-400 uppercase">{myStudent.points} pts</p>
              <p className="text-xs font-bold text-primary truncate max-w-[100px]">{myStudent.name}</p>
            </div>
            <div className="w-8 h-8 rounded bg-blue-50 flex items-center justify-center text-primary font-bold text-xs">
              {myStudent.name.substring(0, 2).toUpperCase()}
            </div>
          </div>
        )}
      </header>

      <main className="pt-8 pb-24 px-6 max-w-md mx-auto">
        {!myStudentId ? (
          <section className="space-y-8">
            <header>
              <h2 className="text-3xl font-black font-headline text-slate-800">Bienvenido</h2>
              <p className="text-slate-500 text-sm">Selecciona tu nombre para ingresar a la clase.</p>
            </header>
            <div className="space-y-3">
              {gameState.students.length > 0 ? (
                gameState.students.map((student) => (
                  <button 
                    key={student.id}
                    disabled={student.connected}
                    onClick={() => handleJoin(student.id)}
                    className={cn(
                      "w-full flex items-center p-4 border rounded-2xl transition-all text-left group",
                      student.connected ? "opacity-50 border-slate-100 bg-slate-50" : "border-slate-200 active:bg-blue-50 hover:border-primary/30"
                    )}
                  >
                    <div className="w-12 h-12 rounded-xl bg-blue-50 text-primary font-black flex items-center justify-center mr-4 shrink-0">
                      {student.name.substring(0, 2).toUpperCase()}
                    </div>
                    <div className="flex-1">
                      <p className="font-bold text-slate-800">{student.name}</p>
                      <p className="text-xs text-slate-400 font-medium">Estudiante</p>
                    </div>
                    {!student.connected && <ChevronRight className="text-slate-300 group-hover:text-primary" />}
                  </button>
                ))
              ) : (
                <div className="text-center py-12 space-y-4">
                  <div className="w-16 h-16 bg-slate-50 rounded-full flex items-center justify-center mx-auto">
                    <Users className="text-slate-300 w-8 h-8" />
                  </div>
                  <p className="text-slate-400 text-sm italic">Esperando que el docente cargue la lista...</p>
                </div>
              )}
            </div>
            <p className="text-[10px] text-slate-400 text-center pt-4 font-bold uppercase tracking-widest">
              ¿No estás en la lista? Consulta con tu profesor.
            </p>
          </section>
        ) : (
          <div className="space-y-8">
            {gameState.status === "setup" && (
              <div className="flex flex-col items-center justify-center space-y-6 py-20 text-center">
                <div className="w-20 h-20 bg-blue-50 rounded-[2rem] flex items-center justify-center">
                  <School className="text-primary w-10 h-10 animate-pulse" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-2xl font-black font-headline text-slate-800">AulaInteractiva</h2>
                  <p className="text-slate-500">El docente está configurando la clase. Por favor, espera un momento.</p>
                </div>
              </div>
            )}

            {gameState.status === "lobby" && (
              <div className="flex flex-col items-center justify-center space-y-6 py-20 text-center">
                <div className="w-20 h-20 bg-blue-50 rounded-[2rem] flex items-center justify-center">
                  <TimerIcon className="text-primary w-10 h-10 animate-pulse" />
                </div>
                <div className="space-y-2">
                  <h2 className="text-2xl font-black font-headline text-slate-800">¡Ya estás conectado!</h2>
                  <p className="text-slate-500">Espera a que el docente inicie la primera consulta.</p>
                </div>
              </div>
            )}

            {gameState.status === "question" && (
              <section className="space-y-8">
                <div className="flex items-center justify-between border-b border-slate-100 pb-6">
                  <div className="flex items-center gap-2">
                    <div className="w-2 h-2 rounded-full bg-green-500 animate-pulse"></div>
                    <span className="text-[10px] font-black uppercase tracking-widest text-primary">Consulta en Vivo</span>
                  </div>
                  <span className="text-2xl font-black font-headline text-tertiary">{gameState.timer}s</span>
                </div>

                <div className="grid grid-cols-1 gap-4">
                  {["A", "B", "C", "D"].map((id) => (
                    <button 
                      key={id}
                      disabled={hasAnswered}
                      onClick={() => handleSubmit(id)}
                      className={cn(
                        "h-20 border-2 font-black text-3xl rounded-2xl transition-all flex items-center justify-center",
                        selectedAnswer === id ? "bg-primary text-white border-primary shadow-xl shadow-primary/20 scale-[1.02]" : 
                        hasAnswered ? "bg-slate-50 text-slate-300 border-slate-100" :
                        "bg-white text-primary border-primary/20 active:bg-primary active:text-white"
                      )}
                    >
                      {id}
                    </button>
                  ))}
                </div>
                <p className="text-[10px] text-center text-slate-400 font-bold uppercase tracking-widest">
                  {hasAnswered ? "Respuesta enviada. ¡Suerte!" : "Selecciona una opción para enviar."}
                </p>
              </section>
            )}

            {(gameState.status === "results" || gameState.status === "finished") && (
              <div className="flex flex-col items-center justify-center space-y-8 py-12 text-center">
                {selectedAnswer === gameState.currentQuestion?.correct ? (
                  <>
                    <div className="w-24 h-24 bg-green-50 rounded-[2.5rem] flex items-center justify-center">
                      <CheckCircle2 className="text-green-500 w-12 h-12" />
                    </div>
                    <div className="space-y-2">
                      <h2 className="text-3xl font-black font-headline text-green-600">¡Correcto!</h2>
                      {gameState.currentQuestion?.feedback && (
                        <p className="text-slate-600 font-medium bg-green-50/50 p-4 rounded-2xl border border-green-100 italic">
                          "{gameState.currentQuestion.feedback}"
                        </p>
                      )}
                      <p className="text-slate-500">Has ganado puntos por tu rapidez.</p>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="w-24 h-24 bg-orange-50 rounded-[2.5rem] flex items-center justify-center">
                      <Lock className="text-tertiary w-12 h-12" />
                    </div>
                    <div className="space-y-2">
                      <h2 className="text-3xl font-black font-headline text-slate-800">Tiempo Agotado</h2>
                      <p className="text-slate-500">Espera a la siguiente pregunta.</p>
                    </div>
                  </>
                )}
                <div className="w-full p-6 bg-slate-50 rounded-3xl space-y-1">
                  <p className="text-[10px] font-black text-slate-400 uppercase">Tu Puntaje Total</p>
                  <p className="text-4xl font-black font-headline text-primary">{myStudent?.points} pts</p>
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <nav className="fixed bottom-0 left-0 w-full z-50 flex justify-around items-center h-16 bg-white border-t border-slate-100">
        <button className="flex flex-col items-center justify-center text-primary">
          <School className="w-6 h-6" />
          <span className="text-[10px] font-bold mt-1">Inicio</span>
        </button>
        <button className="flex flex-col items-center justify-center text-slate-400">
          <Play className="w-6 h-6" />
          <span className="text-[10px] font-bold mt-1">Clase</span>
        </button>
        <button className="flex flex-col items-center justify-center text-slate-400">
          <Settings className="w-6 h-6" />
          <span className="text-[10px] font-bold mt-1">Ajustes</span>
        </button>
      </nav>
    </Layout>
  );
}
