"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { readActiveRoomCode } from "../lib/activeRoom";
import { saveSession } from "../lib/sessions";
import { startTicker } from "../lib/ticker";

export const CYCLES_BEFORE_LONG_BREAK = 4;
export const MAX_TIMER_MIN = 24 * 60;
export const MAX_TASKS = 12;

export function formatTime(totalSeconds) {
  const s = Math.max(0, Math.round(totalSeconds));
  if (s >= 3600) return formatElapsed(s);
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

// Como formatTime, pero pasa a h:mm:ss a partir de una hora (cronómetro).
export function formatElapsed(totalSeconds) {
  const s = Math.max(0, Math.floor(totalSeconds));
  if (s < 3600) return formatTime(s);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  return `${h}:${String(m).padStart(2, "0")}:${String(r).padStart(2, "0")}`;
}

export const TIMER_MODES = ["pomodoro", "timer", "stopwatch"];

const TIMER_STATE_KEY = "shared-pomodoro-timer-state";
// Si se vuelve antes de este margen (una recarga, por ejemplo) el reloj sigue
// corriendo; si se tarda más, se restaura en pausa donde se dejó para no
// contar como trabajado el tiempo que la pestaña estuvo cerrada.
const RESUME_RUNNING_MS = 60 * 1000;

function todayKey(date = new Date()) {
  return `${date.getFullYear()}-${date.getMonth() + 1}-${date.getDate()}`;
}

function readStoredTimerState() {
  try {
    const stored = JSON.parse(localStorage.getItem(TIMER_STATE_KEY) || "null");
    return stored && typeof stored === "object" ? stored : null;
  } catch {
    return null;
  }
}

function clampNumber(value, min, max, fallback) {
  const n = Number(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

// Mínimo trabajado (en segundos) para poder guardar una sesión a medias.
export const MIN_SAVE_SECONDS = 60;

// Estado del reloj tal y como se comparte en las salas de Firestore.
export function sharedTimerSnapshot(timer) {
  const isStopwatch = timer.mode === "stopwatch";
  const now = Date.now();
  return {
    mode: timer.mode,
    phase: timer.phase,
    running: timer.running,
    endsAt:
      timer.running && !isStopwatch ? now + timer.remaining * 1000 : null,
    startedAt:
      timer.running && isStopwatch ? now - timer.elapsed * 1000 : null,
    remaining: timer.remaining,
    total: timer.total,
    elapsed: timer.elapsed,
    workMin: timer.workMin,
    breakMin: timer.breakMin,
    longBreakMin: timer.longBreakMin,
    timerMin: timer.timerMin,
    cycles: timer.cycles,
    planPos: timer.planPos,
    planDone: timer.planDone,
  };
}

// Segundos transcurridos de un reloj compartido (cronómetro), en vivo.
export function sharedElapsedSeconds(sharedTimer, now = Date.now()) {
  if (!sharedTimer) return 0;
  if (sharedTimer.running && sharedTimer.startedAt) {
    return Math.max(0, (now - Number(sharedTimer.startedAt)) / 1000);
  }
  return Math.max(0, Number(sharedTimer.elapsed) || 0);
}

// Un único AudioContext compartido. Los navegadores solo dejan sonar audio
// después de que la persona haya interactuado con la página, así que se
// desbloquea con cualquier clic o tecla (no solo con "Empezar"): si el reloj
// lo arranca otra persona de la sala, o vuelve en marcha tras recargar,
// también sonará en cuanto hayas tocado la página.
let audioCtx = null;
const audioStateListeners = new Set();

function notifyAudioState() {
  const state = audioCtx ? audioCtx.state : "closed";
  audioStateListeners.forEach((listener) => listener(state));
}

function unlockAudio() {
  try {
    if (!audioCtx) {
      audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      audioCtx.onstatechange = notifyAudioState;
    }
    if (audioCtx.state === "suspended") {
      audioCtx.resume().then(notifyAudioState).catch(() => {});
    }
    notifyAudioState();
  } catch {
    audioCtx = null;
  }
}

// Construye la campana empezando en `startAt` (segundos del reloj de audio).
// Devuelve el nodo maestro para poder cancelarla si aún no ha sonado.
function buildChime(startAt) {
  const master = audioCtx.createGain();
  const filter = audioCtx.createBiquadFilter();
  filter.type = "lowpass";
  filter.frequency.setValueAtTime(2400, startAt);
  filter.Q.setValueAtTime(0.7, startAt);
  master.gain.setValueAtTime(0.8, startAt);
  filter.connect(master);
  master.connect(audioCtx.destination);

  // Tres campanas cálidas, repetidas dos veces para que se oiga aunque
  // estés con música o lejos del ordenador.
  const phrase = [
    { frequency: 392, delay: 0, volume: 0.34 },
    { frequency: 523.25, delay: 0.3, volume: 0.28 },
    { frequency: 659.25, delay: 0.62, volume: 0.24 },
  ];
  const notes = [
    ...phrase,
    ...phrase.map((note) => ({ ...note, delay: note.delay + 1.7 })),
  ];

  notes.forEach(({ frequency, delay, volume }) => {
    const noteStart = startAt + delay;
    const noteStop = noteStart + 1.9;
    const bellGain = audioCtx.createGain();
    bellGain.gain.setValueAtTime(0.0001, noteStart);
    bellGain.gain.exponentialRampToValueAtTime(volume, noteStart + 0.03);
    bellGain.gain.exponentialRampToValueAtTime(0.0001, noteStop);
    bellGain.connect(filter);

    const fundamental = audioCtx.createOscillator();
    fundamental.type = "sine";
    fundamental.frequency.setValueAtTime(frequency, noteStart);
    fundamental.connect(bellGain);

    const overtone = audioCtx.createOscillator();
    const overtoneGain = audioCtx.createGain();
    overtone.type = "sine";
    overtone.frequency.setValueAtTime(frequency * 2.01, noteStart);
    overtoneGain.gain.setValueAtTime(0.25, noteStart);
    overtoneGain.gain.exponentialRampToValueAtTime(0.0001, noteStart + 1);
    overtone.connect(overtoneGain);
    overtoneGain.connect(bellGain);

    fundamental.start(noteStart);
    overtone.start(noteStart);
    fundamental.stop(noteStop);
    overtone.stop(noteStop);
  });

  return master;
}

function playChime() {
  try {
    unlockAudio();
    if (!audioCtx) return;
    buildChime(audioCtx.currentTime + 0.02);
  } catch {
    // sin sonido si el navegador lo bloquea
  }
}

// Programa la campana para el instante `atMs` (reloj del sistema) en el reloj
// de audio, que sigue siendo preciso aunque el navegador ralentice los
// temporizadores de las pestañas en segundo plano. Devuelve null si el audio
// aún no está desbloqueado (entonces sonará al completar la fase).
function scheduleChime(atMs) {
  try {
    if (!audioCtx || audioCtx.state !== "running") return null;
    const delay = (atMs - Date.now()) / 1000;
    if (delay <= 0.05) return null;
    const startAt = audioCtx.currentTime + delay;
    return { atMs, startAt, master: buildChime(startAt) };
  } catch {
    return null;
  }
}

function chimeHasStarted(scheduled) {
  return Boolean(
    scheduled && audioCtx && audioCtx.currentTime >= scheduled.startAt - 0.5,
  );
}

function cancelPendingChime(scheduled) {
  if (!scheduled || chimeHasStarted(scheduled)) return;
  try {
    scheduled.master.disconnect();
  } catch {
    // ya desconectada
  }
}

function notify(message) {
  if (typeof Notification === "undefined") return;
  if (Notification.permission !== "granted") return;
  try {
    new Notification("Shared Pomodoro", { body: message });
  } catch {
    // Chrome en Android lanza un error aquí: no debe cortar el cambio de fase
  }
}

const TimerContext = createContext(null);

export function useTimer() {
  return useContext(TimerContext);
}

export function TimerProvider({ children }) {
  const [name, setNameState] = useState("");
  const [nameLoaded, setNameLoaded] = useState(false);

  const [mode, setMode] = useState("pomodoro"); // 'pomodoro' | 'timer' | 'stopwatch'

  // Ajustes (en minutos)
  const [workMin, setWorkMin] = useState(25);
  const [breakMin, setBreakMin] = useState(5);
  const [longBreakMin, setLongBreakMin] = useState(15);
  const [timerMin, setTimerMin] = useState(30);
  const [cycles, setCycles] = useState(1); // ciclos del plan (1 ciclo = 4 pomodoros + descanso largo)

  // Estado del temporizador
  const [phase, setPhase] = useState("work"); // 'work' | 'break' | 'longBreak' (solo pomodoro)
  const [running, setRunning] = useState(false);
  const [remaining, setRemaining] = useState(25 * 60); // segundos
  const [total, setTotal] = useState(25 * 60);
  const [elapsed, setElapsed] = useState(0); // segundos (solo cronómetro)
  // Segundos de la fase actual que ya se guardaron con "Guardar" sin parar
  // el reloj (p. ej. en una sala). Evita contarlos dos veces al terminar.
  const [savedSeconds, setSavedSeconds] = useState(0);
  const [saveNotice, setSaveNotice] = useState("");
  const [completedPomodoros, setCompletedPomodoros] = useState(0); // total de la jornada
  const [planPos, setPlanPos] = useState(0); // pomodoros completados del plan actual
  const [planDone, setPlanDone] = useState(false);
  const [saveError, setSaveError] = useState("");
  const [tasks, setTasks] = useState([]);
  // Sube con cada bloque terminado: la interfaz lo usa para animar la cosecha.
  const [harvests, setHarvests] = useState(0);

  const completedDayRef = useRef(todayKey());
  const endAtRef = useRef(null);
  // Copia en estado de endAtRef, para reprogramar la campana cuando cambia.
  const [endsAtMs, setEndsAtMs] = useState(null);
  const scheduledChimeRef = useRef(null);
  const [soundEnabled, setSoundEnabledState] = useState(true);
  const [audioState, setAudioState] = useState("closed");
  const startAtRef = useRef(null); // ancla del cronómetro
  const sharedSyncRef = useRef(false);
  // true desde que se cierra o sincroniza una fase hasta el siguiente render:
  // evita guardar dos veces la misma si coinciden el tick y la sala.
  const phaseChangingRef = useRef(false);
  // Estado leído de localStorage pendiente de aplicar (ver efecto de duración).
  const pendingRestoreRef = useRef(null);
  const [timerRestored, setTimerRestored] = useState(false);
  const sessionContextRef = useRef({ roomCode: null });

  const totalPlanPomodoros = cycles * CYCLES_BEFORE_LONG_BREAK;

  // Cargar nombre guardado
  useEffect(() => {
    setNameState(localStorage.getItem("pomodoro-amigos-name") || "");
    try {
      const savedTasks = JSON.parse(
        localStorage.getItem("shared-pomodoro-focus-tasks") || "[]",
      );
      setTasks(Array.isArray(savedTasks) ? savedTasks.slice(0, MAX_TASKS) : []);
    } catch {
      setTasks([]);
    }
    setNameLoaded(true);
  }, []);

  // Atajo SOLO de desarrollo para probar el encadenado de fases sin esperar:
  // window.__ffPhase() adelanta la fase actual a 2 segundos del final.
  useEffect(() => {
    if (process.env.NODE_ENV !== "development") return;
    window.__ffPhase = () => {
      if (endAtRef.current) setEndAt(Date.now() + 2000);
    };
    return () => {
      delete window.__ffPhase;
    };
  }, []);

  const setEndAt = useCallback((value) => {
    endAtRef.current = value;
    setEndsAtMs(value);
  }, []);

  // Preferencia de sonido y desbloqueo del audio con cualquier interacción.
  useEffect(() => {
    setSoundEnabledState(
      localStorage.getItem("shared-pomodoro-sound") !== "off",
    );
    audioStateListeners.add(setAudioState);
    const unlock = () => unlockAudio();
    const events = ["pointerdown", "keydown", "touchend"];
    events.forEach((type) =>
      window.addEventListener(type, unlock, { capture: true, passive: true }),
    );
    return () => {
      audioStateListeners.delete(setAudioState);
      events.forEach((type) =>
        window.removeEventListener(type, unlock, { capture: true }),
      );
    };
  }, []);

  const setSoundEnabled = useCallback((enabled) => {
    setSoundEnabledState(enabled);
    localStorage.setItem("shared-pomodoro-sound", enabled ? "on" : "off");
    if (enabled) unlockAudio();
  }, []);

  const testSound = useCallback(() => {
    playChime();
  }, []);

  // Campana de fin de fase. Si ya estaba programada en el reloj de audio, ya
  // está sonando; si no (audio bloqueado o pestaña congelada), suena ahora.
  const ringChime = useCallback(() => {
    const scheduled = scheduledChimeRef.current;
    scheduledChimeRef.current = null;
    if (chimeHasStarted(scheduled)) return;
    cancelPendingChime(scheduled);
    if (soundEnabled) playChime();
  }, [soundEnabled]);

  const setName = useCallback((newName) => {
    setNameState(newName);
    localStorage.setItem("pomodoro-amigos-name", newName);
  }, []);

  const updateTasks = useCallback((updater) => {
    setTasks((current) => {
      const next = updater(current).slice(0, MAX_TASKS);
      localStorage.setItem(
        "shared-pomodoro-focus-tasks",
        JSON.stringify(next),
      );
      return next;
    });
  }, []);

  const addTask = useCallback(
    (text) => {
      const clean = text.trim();
      if (!clean) return;
      updateTasks((current) => [
        ...current,
        {
          id:
            typeof crypto !== "undefined" && crypto.randomUUID
              ? crypto.randomUUID()
              : `${Date.now()}-${Math.random()}`,
          text: clean.slice(0, 100),
          done: false,
        },
      ]);
    },
    [updateTasks],
  );

  const toggleTask = useCallback(
    (taskId) => {
      updateTasks((current) =>
        current.map((task) =>
          task.id === taskId ? { ...task, done: !task.done } : task,
        ),
      );
    },
    [updateTasks],
  );

  const editTask = useCallback(
    (taskId, text) => {
      const clean = text.trim().slice(0, 100);
      if (!clean) return;
      updateTasks((current) =>
        current.map((task) =>
          task.id === taskId ? { ...task, text: clean } : task,
        ),
      );
    },
    [updateTasks],
  );

  // Quita tareas y devuelve cómo deshacerlo.
  const removeTasks = useCallback(
    (taskIds) => {
      const before = tasks;
      updateTasks((current) =>
        current.filter((task) => !taskIds.includes(task.id)),
      );
      return () =>
        updateTasks((current) => [
          ...current.filter((task) => !before.some((old) => old.id === task.id)),
          ...before.flatMap(
            (old) =>
              current.find((task) => task.id === old.id) ||
              (taskIds.includes(old.id) ? old : []),
          ),
        ]);
    },
    [tasks, updateTasks],
  );

  const setSessionContext = useCallback((context) => {
    sessionContextRef.current = {
      roomCode: context?.roomCode || null,
    };
  }, []);

  const durationForPhase = useCallback(
    (ph) => {
      if (mode === "stopwatch") return 0;
      if (mode === "timer") return timerMin * 60;
      if (ph === "work") return workMin * 60;
      if (ph === "longBreak") return longBreakMin * 60;
      return breakMin * 60;
    },
    [mode, timerMin, workMin, breakMin, longBreakMin],
  );

  // Restaurar el reloj guardado en este navegador (recargas, cierres...).
  // Primero se aplican ajustes y fase; el tiempo se aplica después, en el
  // efecto de duración, para que este no lo pise con la duración por defecto.
  useEffect(() => {
    const stored = readStoredTimerState();
    if (stored) {
      const storedMode = TIMER_MODES.includes(stored.mode)
        ? stored.mode
        : "pomodoro";
      setMode(storedMode);
      setWorkMin(clampNumber(stored.workMin, 1, 180, 25));
      setBreakMin(clampNumber(stored.breakMin, 1, 180, 5));
      setLongBreakMin(clampNumber(stored.longBreakMin, 1, 180, 15));
      setTimerMin(clampNumber(stored.timerMin, 1, MAX_TIMER_MIN, 30));
      setCycles(clampNumber(stored.cycles, 1, 8, 1));
      setPhase(
        ["work", "break", "longBreak"].includes(stored.phase)
          ? stored.phase
          : "work",
      );
      setPlanPos(clampNumber(stored.planPos, 0, 64, 0));
      setPlanDone(Boolean(stored.planDone));
      setSavedSeconds(clampNumber(stored.savedSeconds, 0, 86400, 0));
      if (stored.completedDay === todayKey()) {
        setCompletedPomodoros(clampNumber(stored.completedPomodoros, 0, 999, 0));
      }
      pendingRestoreRef.current = { ...stored, mode: storedMode };
    }
    setTimerRestored(true);
  }, []);

  // Si cambian los ajustes de duración con el temporizador parado, actualizar la cuenta.
  // Ojo: `running` NO está en las dependencias a propósito — pausar no debe resetear el tiempo.
  useEffect(() => {
    if (running || sharedSyncRef.current) return;

    // Solo cuando los ajustes restaurados ya están aplicados (timerRestored).
    const pending = timerRestored ? pendingRestoreRef.current : null;
    if (pending) {
      pendingRestoreRef.current = null;
      const now = Date.now();
      const savedAt = Number(pending.savedAt) || 0;
      const recent = now - savedAt < RESUME_RUNNING_MS;

      if (pending.mode === "stopwatch") {
        const startedAt = Number(pending.startedAt);
        if (pending.running && startedAt) {
          if (recent) {
            startAtRef.current = startedAt;
            setElapsed(Math.max(0, (now - startedAt) / 1000));
            setRunning(true);
          } else {
            setElapsed(Math.max(0, (savedAt - startedAt) / 1000));
          }
        } else {
          setElapsed(clampNumber(pending.elapsed, 0, 86400, 0));
        }
        setRemaining(0);
        setTotal(0);
        return;
      }

      const restoredTotal = clampNumber(pending.total, 1, 86400, 0);
      if (!restoredTotal) {
        const d = durationForPhase(phase);
        setRemaining(d);
        setTotal(d);
        return;
      }
      setTotal(restoredTotal);
      const endsAt = Number(pending.endsAt);
      if (pending.running && endsAt) {
        const leftAtClose = (endsAt - savedAt) / 1000;
        // Recarga rápida, o una fase que ya había acabado con la pestaña
        // abierta: sigue corriendo (y se completa en el primer tick).
        if (recent || leftAtClose <= 0) {
          setEndAt(endsAt);
          setRemaining(Math.max(0, (endsAt - now) / 1000));
          setRunning(true);
        } else {
          setRemaining(Math.min(restoredTotal, leftAtClose));
        }
      } else {
        setRemaining(clampNumber(pending.remaining, 0, restoredTotal, restoredTotal));
      }
      return;
    }

    // En pausa, cambiar un ajuste conserva lo trabajado en la fase.
    const d = durationForPhase(phase);
    if (d === total) return;
    const worked = Math.max(0, total - remaining);
    const nextTotal = Math.max(d, Math.ceil(worked));
    setRemaining(nextTotal - worked);
    setTotal(nextTotal);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [durationForPhase, phase, timerRestored]);

  // Enlace desde fuera (p. ej. el plan de estudio): /#tarea=Complejos&min=50&descanso=10
  // Va antes del efecto que guarda el reloj para leer el estado aún sin pisar.
  useEffect(() => {
    if (!timerRestored) return;
    const link = new URLSearchParams(window.location.hash.slice(1));
    const text = (link.get("tarea") || "").trim().slice(0, 100);
    if (!text) return;
    window.history.replaceState(
      window.history.state,
      "",
      window.location.pathname + window.location.search,
    );
    updateTasks((current) => {
      if (current.some((task) => task.text === text && !task.done)) return current;
      // Con la lista llena se quita una completada, nunca una pendiente.
      const spare =
        current.length < MAX_TASKS ? -1 : current.findLastIndex((task) => task.done);
      if (current.length >= MAX_TASKS && spare < 0) return current;
      return [
        { id: `${Date.now()}-${Math.random()}`, text, done: false },
        ...current.filter((_, index) => index !== spare),
      ];
    });
    // Un reloj empezado, o el de una sala, no se toca: solo se añade la tarea.
    const stored = readStoredTimerState();
    const idle =
      !stored ||
      (!stored.running &&
        (stored.mode === "stopwatch"
          ? !(stored.elapsed > 0)
          : !(stored.remaining < stored.total)));
    if (!idle || readActiveRoomCode()) return;
    setMode("pomodoro");
    setPhase("work");
    setWorkMin(clampNumber(link.get("min") || 25, 1, 180, 25));
    setBreakMin(clampNumber(link.get("descanso") || 5, 1, 180, 5));
  }, [timerRestored, updateTasks]);

  // Guardar el estado del reloj en este navegador. No se escribe en cada tick:
  // basta con los cambios estructurales y con el momento de cerrar la página,
  // porque con el reloj en marcha se guardan los instantes de inicio/fin.
  const latestTimerStateRef = useRef(null);
  latestTimerStateRef.current = {
    mode,
    workMin,
    breakMin,
    longBreakMin,
    timerMin,
    cycles,
    phase,
    planPos,
    planDone,
    running,
    remaining,
    total,
    elapsed,
    savedSeconds,
    completedPomodoros,
  };

  const persistTimerState = useCallback(() => {
    const state = latestTimerStateRef.current;
    if (!state) return;
    const now = Date.now();
    const isStopwatch = state.mode === "stopwatch";
    try {
      localStorage.setItem(
        TIMER_STATE_KEY,
        JSON.stringify({
          ...state,
          endsAt:
            state.running && !isStopwatch ? endAtRef.current || null : null,
          startedAt:
            state.running && isStopwatch ? startAtRef.current || null : null,
          completedDay: completedDayRef.current,
          savedAt: now,
        }),
      );
    } catch {
      // almacenamiento lleno o bloqueado: no es crítico
    }
  }, []);

  const pausedRemainingKey = running ? null : Math.round(remaining);
  const pausedElapsedKey = running ? null : Math.round(elapsed);
  useEffect(() => {
    if (!timerRestored || pendingRestoreRef.current) return;
    persistTimerState();
  }, [
    timerRestored,
    persistTimerState,
    mode,
    workMin,
    breakMin,
    longBreakMin,
    timerMin,
    cycles,
    phase,
    planPos,
    planDone,
    running,
    total,
    savedSeconds,
    completedPomodoros,
    pausedRemainingKey,
    pausedElapsedKey,
  ]);

  useEffect(() => {
    const handleHide = () => {
      if (timerRestored && !pendingRestoreRef.current) persistTimerState();
    };
    const handleVisibility = () => {
      if (document.visibilityState === "hidden") handleHide();
    };
    window.addEventListener("pagehide", handleHide);
    document.addEventListener("visibilitychange", handleVisibility);
    return () => {
      window.removeEventListener("pagehide", handleHide);
      document.removeEventListener("visibilitychange", handleVisibility);
    };
  }, [timerRestored, persistTimerState]);

  // Lo que se muestra en el reloj: cuenta atrás o, en cronómetro, hacia arriba.
  const displaySeconds = mode === "stopwatch" ? elapsed : remaining;

  // Tiempo de concentración de la fase actual (los descansos no cuentan).
  const workedSeconds =
    mode === "stopwatch"
      ? elapsed
      : mode === "timer" || phase === "work"
        ? Math.max(0, total - remaining)
        : 0;
  const unsavedSeconds = Math.max(0, workedSeconds - savedSeconds);
  const canSaveProgress = unsavedSeconds >= MIN_SAVE_SECONDS;

  // Si el tiempo trabajado retrocede (nueva fase, reinicio desde otro miembro
  // de la sala...), lo guardado antes ya no corresponde a esta fase.
  useEffect(() => {
    if (workedSeconds < savedSeconds) setSavedSeconds(0);
  }, [workedSeconds, savedSeconds]);

  // Avisar antes de cerrar la pestaña con tiempo trabajado sin guardar.
  useEffect(() => {
    if (!canSaveProgress) return;
    const handleBeforeUnload = (event) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [canSaveProgress]);

  // Título de la pestaña (vive en el provider: sigue actualizándose en cualquier página)
  useEffect(() => {
    if (running) {
      const label =
        mode === "stopwatch"
          ? "Cronómetro"
          : mode === "timer"
            ? "Timer"
            : phase === "work"
              ? "Focus"
              : "Descanso";
      const clock =
        mode === "stopwatch" ? formatElapsed(elapsed) : formatTime(remaining);
      document.title = `${clock} · ${label}`;
    } else {
      document.title = "shared pomodoro";
    }
  }, [remaining, elapsed, running, mode, phase]);

  // Segundos que quedan para terminar TODO el plan (fase actual incluida).
  // Simula las fases que faltan: trabajos, descansos y el descanso largo final.
  const planRemainingSeconds = useMemo(() => {
    if (mode === "timer") return remaining;
    let secs = remaining;
    let pos = planPos;
    let ph = phase;
    for (let guard = 0; guard < 200; guard++) {
      if (ph === "work") {
        pos += 1;
        ph = pos % CYCLES_BEFORE_LONG_BREAK === 0 ? "longBreak" : "break";
        secs += (ph === "longBreak" ? longBreakMin : breakMin) * 60;
      } else {
        if (pos >= totalPlanPomodoros) break; // descanso largo final terminado
        ph = "work";
        secs += workMin * 60;
      }
    }
    return secs;
  }, [
    mode,
    remaining,
    planPos,
    phase,
    workMin,
    breakMin,
    longBreakMin,
    totalPlanPomodoros,
  ]);

  const recordSession = useCallback(
    ({ sessionMode, minutes, partial = false }) => {
      setSaveError("");
      return saveSession({
        name: name.trim(),
        mode: sessionMode,
        minutes,
        partial,
        roomCode: sessionContextRef.current.roomCode,
      }).catch(() =>
        setSaveError(
          "No se pudo guardar la sesión. Revisa tu conexión con Firebase.",
        ),
      );
    },
    [name],
  );

  // Suma un pomodoro a la jornada; pasada la medianoche empieza otra.
  const countCompleted = useCallback(() => {
    const today = todayKey();
    const sameDay = completedDayRef.current === today;
    completedDayRef.current = today;
    setCompletedPomodoros((count) => (sameDay ? count + 1 : 1));
  }, []);

  const handleComplete = useCallback(() => {
    phaseChangingRef.current = true;
    setRunning(false);
    ringChime();

    // Minutos reales de la sesión (importante al unirse al pomodoro de otro,
    // que puede durar distinto que tus propios ajustes). Se descuenta lo que
    // ya se hubiera guardado a mitad de la fase.
    const sessionMinutes = Math.max(
      1,
      Math.round(Math.max(0, total - savedSeconds) / 60),
    );
    setSavedSeconds(0);
    setSaveNotice("");

    if (mode === "timer") {
      recordSession({ sessionMode: "timer", minutes: sessionMinutes });
      setHarvests((count) => count + 1);
      notify("Tiempo completado");
      const d = timerMin * 60;
      setRemaining(d);
      setTotal(d);
      return;
    }

    if (phase === "work") {
      const pos = planPos + 1;
      countCompleted();
      setHarvests((count) => count + 1);
      setPlanPos(pos);
      recordSession({ sessionMode: "pomodoro", minutes: sessionMinutes });
      const nextPhase =
        pos % CYCLES_BEFORE_LONG_BREAK === 0 ? "longBreak" : "break";
      notify(
        nextPhase === "longBreak"
          ? "Pomodoro completado. Toca el descanso largo"
          : "Pomodoro completado. Toca descansar",
      );
      setPhase(nextPhase);
      // Los descansos empiezan solos
      const d = nextPhase === "longBreak" ? longBreakMin * 60 : breakMin * 60;
      setRemaining(d);
      setTotal(d);
      setEndAt(Date.now() + d * 1000);
      setRunning(true);
    } else if (planPos >= totalPlanPomodoros) {
      // Descanso largo del último ciclo terminado: plan completo
      notify("Plan completado. Buen trabajo");
      setPlanDone(true);
      setPlanPos(0);
      setPhase("work");
      const d = workMin * 60;
      setRemaining(d);
      setTotal(d);
    } else {
      // Fin de descanso: el siguiente pomodoro empieza solo
      notify("Descanso terminado. Empieza el siguiente pomodoro");
      setPhase("work");
      const d = workMin * 60;
      setRemaining(d);
      setTotal(d);
      setEndAt(Date.now() + d * 1000);
      setRunning(true);
    }
  }, [
    mode,
    phase,
    total,
    savedSeconds,
    ringChime,
    recordSession,
    timerMin,
    workMin,
    breakMin,
    longBreakMin,
    countCompleted,
    planPos,
    totalPlanPomodoros,
  ]);

  // Programar la campana del final de la fase en el reloj de audio. Se vuelve
  // a programar si cambia el final (pausa, reinicio, otra persona de la sala)
  // o cuando el audio pasa a estar desbloqueado.
  useEffect(() => {
    if (!soundEnabled || !running || mode === "stopwatch" || !endsAtMs) return;
    if (audioState !== "running") return;
    const scheduled = scheduleChime(endsAtMs);
    scheduledChimeRef.current = scheduled;
    return () => {
      cancelPendingChime(scheduled);
      if (scheduledChimeRef.current === scheduled) {
        scheduledChimeRef.current = null;
      }
    };
  }, [soundEnabled, running, mode, endsAtMs, audioState]);

  // El navegador está bloqueando el sonido de un reloj en marcha.
  const soundBlocked =
    soundEnabled && running && mode !== "stopwatch" && audioState !== "running";

  // Bucle del temporizador basado en timestamps (no se desincroniza si la pestaña se duerme)
  useEffect(() => {
    if (!running) return;
    let done = false;
    const tick = () => {
      if (done || phaseChangingRef.current) return;
      if (mode === "stopwatch") {
        setElapsed((Date.now() - startAtRef.current) / 1000);
        return;
      }
      const left = (endAtRef.current - Date.now()) / 1000;
      if (left <= 0) {
        done = true;
        setRemaining(0);
        handleComplete();
      } else {
        setRemaining(left);
      }
    };
    return startTicker(tick, 250);
  }, [running, mode, handleComplete]);

  const baseDuration = useCallback(
    (m) => {
      if (m === "stopwatch") return 0;
      if (m === "timer") return timerMin * 60;
      return workMin * 60;
    },
    [timerMin, workMin],
  );

  const start = useCallback(() => {
    if (!name.trim()) return;
    unlockAudio();
    if (
      typeof Notification !== "undefined" &&
      Notification.permission === "default"
    ) {
      Notification.requestPermission();
    }
    setPlanDone(false);
    setSaveNotice("");
    if (mode === "stopwatch") {
      startAtRef.current = Date.now() - elapsed * 1000;
    } else {
      setEndAt(Date.now() + remaining * 1000);
    }
    setRunning(true);
  }, [name, mode, elapsed, remaining]);

  // Alarga la fase actual sin perder el punto en el que va.
  const extend = useCallback(
    (minutes) => {
      if (mode === "stopwatch") return;
      const seconds = Math.min(minutes * 60, MAX_TIMER_MIN * 60 - total);
      if (seconds <= 0) return;
      if (endAtRef.current) setEndAt(endAtRef.current + seconds * 1000);
      setRemaining(remaining + seconds);
      setTotal(total + seconds);
    },
    [mode, remaining, total],
  );

  const pause = useCallback(() => {
    setRunning(false);
  }, []);

  const reset = useCallback(() => {
    setRunning(false);
    setPhase("work");
    setPlanPos(0);
    setPlanDone(false);
    setElapsed(0);
    setSavedSeconds(0);
    setSaveNotice("");
    const d = baseDuration(mode);
    setRemaining(d);
    setTotal(d);
  }, [mode, baseDuration]);

  // Guarda el tiempo trabajado en la fase actual sin esperar a que termine.
  // - stop = true: además para el reloj y lo deja listo para empezar de nuevo
  //   (uso normal: "tengo que irme").
  // - stop = false: solo guarda tus minutos y deja el reloj como está
  //   (en una sala, para no cortar la sesión al resto). Al terminar la fase
  //   únicamente se guardará lo que falte.
  const saveProgress = useCallback(
    ({ stop = true } = {}) => {
      if (unsavedSeconds < MIN_SAVE_SECONDS) return false;
      const minutes = Math.round(unsavedSeconds / 60);
      recordSession({
        sessionMode: mode,
        minutes,
        partial: mode !== "stopwatch",
      });
      setSaveNotice(
        `${minutes} ${minutes === 1 ? "minuto guardado" : "minutos guardados"}.`,
      );

      if (!stop) {
        setSavedSeconds(workedSeconds);
        return true;
      }

      setRunning(false);
      setSavedSeconds(0);
      setElapsed(0);
      // En pomodoro se repite el bloque actual: el plan no avanza porque el
      // pomodoro no se completó.
      setPhase("work");
      const d = baseDuration(mode);
      setRemaining(d);
      setTotal(d);
      return true;
    },
    [unsavedSeconds, workedSeconds, mode, recordSession, baseDuration],
  );

  const skipPhase = useCallback(() => {
    if (mode !== "pomodoro" || phase === "work") return;
    if (planPos >= totalPlanPomodoros) {
      // Saltar el descanso largo final = dar el plan por terminado
      setRunning(false);
      setPlanDone(true);
      setPlanPos(0);
      setPhase("work");
      const d = workMin * 60;
      setRemaining(d);
      setTotal(d);
      return;
    }
    setPhase("work");
    const d = workMin * 60;
    setRemaining(d);
    setTotal(d);
    setEndAt(Date.now() + d * 1000);
    setRunning(true);
  }, [mode, phase, workMin, planPos, totalPlanPomodoros]);

  const switchMode = useCallback(
    (m) => {
      if (m === mode || !TIMER_MODES.includes(m)) return;
      setRunning(false);
      setMode(m);
      setPhase("work");
      setPlanPos(0);
      setPlanDone(false);
      setElapsed(0);
      setSavedSeconds(0);
      setSaveNotice("");
      const d = baseDuration(m);
      setRemaining(d);
      setTotal(d);
    },
    [mode, baseDuration],
  );

  // Lee el estado del último render: las salas llaman a syncSharedState desde
  // una suscripción que se crea una sola vez.
  const syncRef = useRef(null);
  phaseChangingRef.current = false;
  syncRef.current = (sharedTimer, { joining = false } = {}) => {
    if (!sharedTimer) return;

    const now = Date.now();
    const nextMode = TIMER_MODES.includes(sharedTimer.mode)
      ? sharedTimer.mode
      : "pomodoro";
    const isStopwatch = nextMode === "stopwatch";
    const nextPhase = ["work", "break", "longBreak"].includes(
      sharedTimer.phase,
    )
      ? sharedTimer.phase
      : "work";
    const nextPlanPos = Math.max(0, Number(sharedTimer.planPos) || 0);
    const nextTotal = isStopwatch
      ? 0
      : Math.max(1, Number(sharedTimer.total) || 25 * 60);
    let nextRunning = Boolean(
      sharedTimer.running &&
        (isStopwatch ? sharedTimer.startedAt : sharedTimer.endsAt),
    );
    let nextRemaining = 0;
    if (!isStopwatch) {
      nextRemaining = nextRunning
        ? Math.max(0, (Number(sharedTimer.endsAt) - now) / 1000)
        : Math.max(0, Number(sharedTimer.remaining) || nextTotal);
      // La fase acabó cuando no quedaba nadie dentro para pasar a la siguiente.
      if (nextRunning && nextRemaining === 0) {
        // Si tu reloj ya siguió por su cuenta, manda el tuyo.
        if (running) return;
        nextRunning = false;
        nextRemaining = nextTotal;
      }
    }
    const nextElapsed = isStopwatch ? sharedElapsedSeconds(sharedTimer, now) : 0;

    sharedSyncRef.current = true;
    pendingRestoreRef.current = null;

    if (joining) {
      // Al entrar con la fase empezada solo cuenta lo que tú ya llevabas: el
      // resto se marca como guardado para no apuntarte minutos ajenos.
      const nextWorked = isStopwatch
        ? nextElapsed
        : nextMode === "timer" || nextPhase === "work"
          ? nextTotal - nextRemaining
          : 0;
      const samePhase =
        nextMode === mode && nextPhase === phase && nextPlanPos === planPos;
      if (!samePhase && canSaveProgress) saveProgress({ stop: false });
      const credit = samePhase || !canSaveProgress ? unsavedSeconds : 0;
      setSavedSeconds(Math.max(0, Math.floor(nextWorked - credit)));
    } else if (running && mode === nextMode && !phaseChangingRef.current) {
      // Otro miembro cerró la fase un instante antes que tú (relojes
      // desajustados, pestaña dormida): tu sesión también ha terminado.
      const left = ((endAtRef.current || Infinity) - now) / 1000;
      const finishedPomodoro =
        mode === "pomodoro" &&
        phase === "work" &&
        nextPhase !== "work" &&
        nextPlanPos === planPos + 1;
      const finishedTimer =
        mode === "timer" && !nextRunning && nextRemaining === nextTotal && left < 5;
      if (finishedPomodoro || finishedTimer) {
        recordSession({
          sessionMode: mode,
          minutes: Math.max(1, Math.round((total - savedSeconds) / 60)),
        });
        setSavedSeconds(0);
        setSaveNotice("");
        setHarvests((count) => count + 1);
        if (finishedPomodoro) countCompleted();
        ringChime();
        notify(finishedTimer ? "Tiempo completado" : "Pomodoro completado. Toca descansar");
      } else if (phase !== "work" && nextPhase === "work") {
        ringChime();
      }
    }

    phaseChangingRef.current = true;
    setMode(nextMode);
    setPhase(nextPhase);
    setWorkMin(Math.max(1, Number(sharedTimer.workMin) || 25));
    setBreakMin(Math.max(1, Number(sharedTimer.breakMin) || 5));
    setLongBreakMin(Math.max(1, Number(sharedTimer.longBreakMin) || 15));
    setTimerMin(Math.max(1, Number(sharedTimer.timerMin) || 30));
    setCycles(Math.min(8, Math.max(1, Number(sharedTimer.cycles) || 1)));
    setPlanPos(nextPlanPos);
    setPlanDone(Boolean(sharedTimer.planDone));
    setTotal(nextTotal);
    setRemaining(nextRemaining);
    setElapsed(nextElapsed);
    setEndAt(nextRunning && !isStopwatch ? Number(sharedTimer.endsAt) : null);
    startAtRef.current =
      nextRunning && isStopwatch ? Number(sharedTimer.startedAt) : null;
    setRunning(nextRunning);

    window.setTimeout(() => {
      sharedSyncRef.current = false;
    }, 0);
  };
  const syncSharedState = useCallback(
    (sharedTimer, options) => syncRef.current(sharedTimer, options),
    [],
  );

  const value = {
    name,
    nameLoaded,
    setName,
    mode,
    workMin,
    setWorkMin,
    breakMin,
    setBreakMin,
    longBreakMin,
    setLongBreakMin,
    timerMin,
    setTimerMin,
    cycles,
    setCycles,
    phase,
    running,
    remaining,
    total,
    elapsed,
    displaySeconds,
    unsavedSeconds,
    canSaveProgress,
    saveNotice,
    completedPomodoros,
    planPos,
    planDone,
    totalPlanPomodoros,
    planRemainingSeconds,
    saveError,
    tasks,
    addTask,
    toggleTask,
    editTask,
    removeTasks,
    harvests,
    extend,
    syncSharedState,
    setSessionContext,
    start,
    pause,
    reset,
    saveProgress,
    skipPhase,
    switchMode,
    soundEnabled,
    setSoundEnabled,
    soundBlocked,
    testSound,
  };

  return (
    <TimerContext.Provider value={value}>{children}</TimerContext.Provider>
  );
}
