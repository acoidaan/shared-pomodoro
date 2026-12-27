"use client";

import { useEffect, useState } from "react";
import { hasFirebase } from "../lib/firebaseClient";
import { avatarColor } from "../lib/avatar";
import FriendsPanel from "./friends-panel";
import FocusTasks from "./focus-tasks";
import { RecentRoomsStrip } from "./room-card";
import { RoomLauncher, RoomToolbar } from "./room-controls";
import { useRoom } from "./room-context";
import {
  CYCLES_BEFORE_LONG_BREAK,
  formatElapsed,
  formatTime,
  MAX_TIMER_MIN,
  useTimer,
} from "./timer-context";

const TIMER_PRESETS = [10, 15, 25, 30, 45, 60, 90];

function Stepper({
  label,
  value,
  onChange,
  step = 5,
  min = 1,
  max = 180,
  unit = "min",
}) {
  return (
    <div className="stepper-card">
      <span className="stepper-label">{label}</span>
      <div className="stepper">
        <button
          type="button"
          aria-label={`Restar ${step} a ${label}`}
          onClick={() => onChange(Math.max(min, value - step))}
        >
          −
        </button>
        <span className="stepper-value">
          {value}
          <small>{unit}</small>
        </span>
        <button
          type="button"
          aria-label={`Sumar ${step} a ${label}`}
          onClick={() => onChange(Math.min(max, value + step))}
        >
          +
        </button>
      </div>
    </div>
  );
}

// Los minutos pueden pasar de 59 o bajar de 0: el total se reparte solo en horas.
function DurationInput({ value, onChange }) {
  const h = Math.floor(value / 60);
  const m = value % 60;
  const set = (nh, nm) =>
    onChange(Math.min(MAX_TIMER_MIN, Math.max(1, nh * 60 + nm)));
  return (
    <div className="stepper-card duration-card">
      <span className="stepper-label">Duración personalizada</span>
      <div className="duration-input">
        <label className="duration-field">
          <input
            type="number"
            inputMode="numeric"
            min="0"
            max={MAX_TIMER_MIN / 60}
            value={h}
            aria-label="Horas"
            onChange={(e) => set(Number(e.target.value) || 0, m)}
          />
          <span>h</span>
        </label>
        <label className="duration-field">
          <input
            type="number"
            inputMode="numeric"
            value={String(m).padStart(2, "0")}
            aria-label="Minutos"
            onChange={(e) => set(h, Number(e.target.value) || 0)}
          />
          <span>min</span>
        </label>
      </div>
      <p className="duration-hint">
        Escribe o usa <kbd>↑</kbd>
        <kbd>↓</kbd> · hasta 24 h
      </p>
    </div>
  );
}

function formatMinutes(min) {
  if (min < 60) return `${min} min`;
  return min % 60 ? `${Math.floor(min / 60)} h ${min % 60} min` : `${min / 60} h`;
}

function PlayIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 5.5v13l10-6.5-10-6.5Z" fill="currentColor" />
    </svg>
  );
}

function PauseIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M7 5h4v14H7V5Zm6 0h4v14h-4V5Z" fill="currentColor" />
    </svg>
  );
}

function SaveIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M5 3h11l5 5v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2Zm2 2v5h9V5H7Zm5 8a3 3 0 1 0 0 6 3 3 0 0 0 0-6Z"
        fill="currentColor"
      />
    </svg>
  );
}

function ResetIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path
        d="M12 5a7 7 0 1 1-6.32 4H8L4.5 5.5 1 9h2.62A9 9 0 1 0 5 4.86V2.5A11 11 0 1 1 12 23 11 11 0 0 1 2.1 7H0l4.5-4.5L9 7H6.78A7 7 0 0 1 12 5Z"
        fill="currentColor"
      />
    </svg>
  );
}

export default function TimerPage() {
  const {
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
  } = useTimer();
  const roomSession = useRoom();
  const controlsLocked = Boolean(roomSession && !roomSession.canControl);
  const isStopwatch = mode === "stopwatch";
  const clock = isStopwatch ? formatElapsed(displaySeconds) : formatTime(displaySeconds);

  // Reiniciar o cambiar de modo descarta el tiempo trabajado: pedir confirmación.
  const confirmDiscard = () => {
    if (!canSaveProgress) return true;
    const minutes = Math.round(unsavedSeconds / 60);
    return window.confirm(
      `Llevas ${minutes} min sin guardar. Si continúas se perderán. ¿Seguir?`,
    );
  };
  const handleReset = () => confirmDiscard() && reset();
  const handleSwitchMode = (nextMode) =>
    nextMode !== mode && confirmDiscard() && switchMode(nextMode);
  // En una sala solo se guardan tus minutos: el reloj sigue para los demás.
  const handleSave = () => saveProgress({ stop: !roomSession });

  // Atajo: barra espaciadora para empezar / pausar.
  useEffect(() => {
    const handleKeyDown = (event) => {
      if (event.code !== "Space" || event.repeat) return;
      if (event.ctrlKey || event.metaKey || event.altKey) return;
      const target = event.target;
      if (
        target instanceof HTMLElement &&
        (target.isContentEditable ||
          ["INPUT", "TEXTAREA", "SELECT", "BUTTON", "A"].includes(target.tagName))
      ) {
        return;
      }
      if (!name.trim() || controlsLocked) return;
      event.preventDefault();
      if (running) pause();
      else start();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [name, controlsLocked, running, pause, start]);

  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState("");

  const [estimateNow, setEstimateNow] = useState(null);
  useEffect(() => {
    setEstimateNow(Date.now());
    if (running) return;
    const id = window.setInterval(() => setEstimateNow(Date.now()), 30000);
    return () => window.clearInterval(id);
  }, [running]);

  const finishAt = estimateNow
    ? new Date(estimateNow + planRemainingSeconds * 1000).toLocaleTimeString(
        "es-ES",
        { hour: "2-digit", minute: "2-digit" },
      )
    : "—";

  const currentPom = Math.min(
    planPos + (phase === "work" ? 1 : 0),
    totalPlanPomodoros,
  );

  const saveName = () => {
    const clean = draftName.trim();
    if (!clean) return;
    setName(clean);
    setEditingName(false);
  };

  const R = 125;
  const C = 2 * Math.PI * R;
  // En cronómetro el anillo da una vuelta completa cada hora.
  const progress = isStopwatch
    ? (elapsed % 3600) / 3600
    : total > 0
      ? remaining / total
      : 0;
  const isBreak = mode === "pomodoro" && phase !== "work";
  const ringColor = isBreak ? "var(--green)" : "var(--accent)";
  const showWelcome = nameLoaded && (!name.trim() || editingName);
  const phaseName = isStopwatch
    ? "Cronómetro"
    : mode === "timer"
      ? "Temporizador"
      : phase === "work"
        ? "Concentración"
        : phase === "longBreak"
          ? "Descanso largo"
          : "Descanso corto";

  return (
    <div className="timer-page">
      {showWelcome && (
        <div className="overlay">
          <div className="welcome-card">
            <span className="welcome-brand brand-mark" aria-hidden="true">
              <span className="brand-leaf" />
            </span>
            <div className="welcome-heading">
              <span className="eyebrow">Tu espacio de enfoque</span>
              <h2>{name.trim() ? "Actualiza tu perfil" : "Empecemos por tu nombre"}</h2>
              <p>
                {name.trim()
                  ? "Este será el nombre que verán los demás en tus próximas sesiones."
                  : "Lo usaremos para guardar tu progreso y reconocerte cuando trabajes con otras personas."}
              </p>
            </div>
            <label className="input-label" htmlFor="profile-name">
              Nombre visible
            </label>
            <input
              id="profile-name"
              autoFocus
              type="text"
              placeholder="¿Cómo te llamas?"
              maxLength={30}
              value={draftName}
              onChange={(e) => setDraftName(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && saveName()}
            />
            <div className="welcome-actions">
              <button
                className="btn btn-primary"
                disabled={!draftName.trim()}
                onClick={saveName}
              >
                {name.trim() ? "Guardar cambios" : "Continuar"}
              </button>
              {name.trim() && (
                <button className="btn btn-ghost" onClick={() => setEditingName(false)}>
                  Cancelar
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <section className="dashboard-heading">
        <div>
          <span className="eyebrow">
            {roomSession ? "Sesión compartida" : "Panel de concentración"}
          </span>
          <h1>
            {roomSession
              ? `Enfócate junto a ${Math.max(0, roomSession.members.length - 1)} ${roomSession.members.length === 2 ? "persona" : "personas"}`
              : "Tu próxima sesión empieza aquí"}
          </h1>
          <p>
            {roomSession
              ? "Cualquier participante puede iniciar, pausar o ajustar el reloj compartido."
              : "Define tu ritmo, elimina distracciones y avanza en lo que importa."}
          </p>
        </div>

        {name.trim() && (
          <button
            className="profile-chip"
            title="Editar perfil"
            onClick={() => {
              setDraftName(name);
              setEditingName(true);
            }}
          >
            <span className="avatar" style={{ background: avatarColor(name) }}>
              {name.trim().charAt(0).toUpperCase()}
            </span>
            <span className="profile-text">
              <small>Trabajando como</small>
              <strong>{name}</strong>
            </span>
            <span className="edit-icon">Editar</span>
          </button>
        )}
      </section>

      {!hasFirebase && !roomSession && (
        <div className="local-notice">
          <span className="local-notice-icon" aria-hidden="true">i</span>
          <div>
            <strong>Estás en modo local</strong>
            <span>Tu progreso se guarda únicamente en este dispositivo.</span>
          </div>
          <span className="local-notice-tag">Privado</span>
        </div>
      )}

      <div className="quick-stats" aria-label="Resumen de la sesión">
        <div className="quick-stat">
          <div>
            <strong>{completedPomodoros}</strong>
            <span>Completados hoy</span>
          </div>
        </div>
        <div className="quick-stat">
          <div>
            <strong>
              {mode === "pomodoro"
                ? `${workMin} min`
                : isStopwatch
                  ? `${Math.floor(elapsed / 60)} min`
                  : formatMinutes(timerMin)}
            </strong>
            <span>{isStopwatch ? "Tiempo acumulado" : "Duración actual"}</span>
          </div>
        </div>
        <div className="quick-stat">
          <div>
            <strong>{mode === "pomodoro" ? totalPlanPomodoros : "Libre"}</strong>
            <span>{mode === "pomodoro" ? "Pomodoros en el plan" : "Sin ciclos"}</span>
          </div>
        </div>
      </div>

      {roomSession ? <RoomToolbar /> : <RoomLauncher />}
      {!roomSession && <RecentRoomsStrip />}

      <div className="focus-layout">
        <section className={`card timer-card ${running ? "is-running" : ""}`}>
          <div className="timer-card-head">
            <div className="mode-switch" aria-label="Tipo de temporizador">
              <button
                className={mode === "pomodoro" ? "active" : ""}
                disabled={controlsLocked}
                onClick={() => handleSwitchMode("pomodoro")}
              >
                Pomodoro
              </button>
              <button
                className={mode === "timer" ? "active" : ""}
                disabled={controlsLocked}
                onClick={() => handleSwitchMode("timer")}
              >
                Temporizador
              </button>
              <button
                className={isStopwatch ? "active" : ""}
                disabled={controlsLocked}
                onClick={() => handleSwitchMode("stopwatch")}
              >
                Cronómetro
              </button>
            </div>
            <span className={`phase-label ${isBreak ? "phase-break" : "phase-work"}`}>
              <span className="phase-dot" />
              {phaseName}
            </span>
          </div>

          <div className="ring-wrap">
            <div className="ring-glow" />
            <svg
              viewBox="0 0 280 280"
              aria-label={isStopwatch ? `${clock} transcurridos` : `${clock} restantes`}
            >
              <circle
                className="ring-bg"
                cx="140"
                cy="140"
                r={R}
                fill="none"
                strokeWidth="9"
              />
              <circle
                className="ring-fg"
                cx="140"
                cy="140"
                r={R}
                fill="none"
                strokeWidth="9"
                stroke={ringColor}
                strokeDasharray={C}
                strokeDashoffset={C * (1 - progress)}
              />
            </svg>
            <div className="ring-time">
              <span className="ring-caption">{running ? "En curso" : "Preparado"}</span>
              <span className="digits">{clock}</span>
              <span className="sub">
                {mode === "pomodoro"
                  ? `Bloque ${currentPom} de ${totalPlanPomodoros}`
                  : isStopwatch
                    ? "Sin límite de tiempo"
                    : "Sesión individual"}
              </span>
            </div>
          </div>

          <div className="controls">
            {!running ? (
              <button
                className="btn btn-primary btn-start"
                onClick={start}
                title="Atajo: barra espaciadora"
                disabled={!name.trim() || controlsLocked}
              >
                <PlayIcon />
                {(isStopwatch ? elapsed > 0 : remaining < total)
                  ? "Continuar sesión"
                  : "Empezar sesión"}
              </button>
            ) : (
              <button
                className="btn btn-primary btn-start"
                onClick={pause}
                title="Atajo: barra espaciadora"
                disabled={controlsLocked}
              >
                <PauseIcon />
                Pausar sesión
              </button>
            )}
            {canSaveProgress && (
              <button
                className="btn btn-icon"
                onClick={handleSave}
                title={
                  roomSession
                    ? "Guarda tus minutos sin parar el reloj de la sala"
                    : "Para el reloj y guarda el tiempo trabajado"
                }
              >
                <SaveIcon />
                <span>{roomSession ? "Guardar mi tiempo" : "Terminar y guardar"}</span>
              </button>
            )}
            <button
              className="btn btn-icon"
              onClick={handleReset}
              title="Reiniciar sesión"
              disabled={controlsLocked}
            >
              <ResetIcon />
              <span>Reiniciar</span>
            </button>
            {mode === "pomodoro" && isBreak && (
              <button
                className="btn btn-ghost"
                onClick={skipPhase}
                disabled={controlsLocked}
              >
                Saltar descanso
              </button>
            )}
          </div>

          <div className="timer-footer">
            {saveNotice ? (
              <p className="plan-done">{saveNotice}</p>
            ) : planDone ? (
              <p className="plan-done">Plan completado. Buen trabajo.</p>
            ) : isStopwatch ? (
              <p className="finish-info">
                Sin cuenta atrás: guarda cuando termines.
              </p>
            ) : (
              <p className="finish-info">
                {running ? "Terminarás" : "Si empiezas ahora, terminarás"} a las{" "}
                <strong>{finishAt}</strong>
              </p>
            )}
            {soundBlocked && (
              <button type="button" className="sound-blocked" onClick={testSound}>
                El navegador ha silenciado la alarma. Toca aquí para activarla
              </button>
            )}
            {saveError && <p className="save-error">{saveError}</p>}
          </div>
        </section>

        <aside className="card session-panel">
          <div className="panel-heading">
            <div>
              <span className="eyebrow">Configuración</span>
              <h2>{running ? "Sesión en marcha" : "Diseña tu sesión"}</h2>
            </div>
            <span className={`session-state ${running ? "live" : ""}`}>
              <span /> {running ? "Activa" : "En espera"}
            </span>
          </div>

          {!running && !controlsLocked && mode === "timer" && (
            <div className="setting-group">
              <span className="setting-title">Duraciones rápidas</span>
              <div className="preset-chips">
                {TIMER_PRESETS.map((p) => (
                  <button
                    key={p}
                    type="button"
                    className={`chip ${timerMin === p ? "active" : ""}`}
                    onClick={() => setTimerMin(p)}
                  >
                    {p} min
                  </button>
                ))}
              </div>
            </div>
          )}

          {!running && !controlsLocked && (
            <div className={`settings ${mode === "timer" ? "single" : ""}`}>
              {mode === "pomodoro" ? (
                <>
                  <Stepper
                    label="Concentración"
                    value={workMin}
                    onChange={setWorkMin}
                    step={5}
                    min={5}
                  />
                  <Stepper
                    label="Descanso corto"
                    value={breakMin}
                    onChange={setBreakMin}
                    step={1}
                  />
                  <Stepper
                    label="Descanso largo"
                    value={longBreakMin}
                    onChange={setLongBreakMin}
                    step={5}
                    min={5}
                  />
                  <Stepper
                    label="Ciclos"
                    value={cycles}
                    onChange={setCycles}
                    step={1}
                    min={1}
                    max={8}
                    unit={cycles === 1 ? "ciclo" : "ciclos"}
                  />
                </>
              ) : mode === "timer" ? (
                <DurationInput value={timerMin} onChange={setTimerMin} />
              ) : (
                <div className="stepper-card">
                  <span className="stepper-label">Cronómetro libre</span>
                  <p className="setting-hint">
                    Cuenta hacia arriba sin límite. Cuando acabes, pulsa
                    «Terminar y guardar» y se registrarán los minutos que hayas
                    trabajado.
                  </p>
                </div>
              )}
            </div>
          )}

          {(running || controlsLocked) && (
            <div className="live-session-summary">
              <div>
                <span>Fase actual</span>
                <strong>{phaseName}</strong>
              </div>
              <div>
                <span>{isStopwatch ? "Tiempo acumulado" : "Tiempo restante"}</span>
                <strong>{clock}</strong>
              </div>
              <div>
                <span>Final estimado</span>
                <strong>{isStopwatch ? "Libre" : finishAt}</strong>
              </div>
            </div>
          )}

          {mode === "pomodoro" && (
            <div className="plan-overview">
              <div className="plan-overview-head">
                <div>
                  <span className="setting-title">Progreso del plan</span>
                  <strong>{planPos} de {totalPlanPomodoros}</strong>
                </div>
                <span>{Math.round((planPos / totalPlanPomodoros) * 100)}%</span>
              </div>
              <div className="plan-dots" aria-label={`${planPos} de ${totalPlanPomodoros} completados`}>
                {Array.from({ length: totalPlanPomodoros }, (_, index) => (
                  <span
                    key={index}
                    className={`${index < planPos ? "done" : ""} ${index === planPos && phase === "work" && !planDone ? "current" : ""}`}
                  />
                ))}
              </div>
              <p>
                Cada ciclo combina {CYCLES_BEFORE_LONG_BREAK} bloques de enfoque,
                descansos cortos y un descanso largo final.
              </p>
            </div>
          )}

          <div className="sound-setting">
            <label className="sound-toggle">
              <input
                type="checkbox"
                checked={soundEnabled}
                onChange={(event) => setSoundEnabled(event.target.checked)}
              />
              <span>
                <strong>Alarma al terminar cada fase</strong>
                <small>Suena aunque la pestaña esté en segundo plano</small>
              </span>
            </label>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={testSound}
              disabled={!soundEnabled}
            >
              Probar
            </button>
          </div>

          <FocusTasks />

          <div className="focus-tip">
            <div>
              <strong>Consejo de enfoque</strong>
              <p>Silencia las notificaciones y define una sola tarea antes de empezar.</p>
            </div>
          </div>
        </aside>
      </div>

      <FriendsPanel />
    </div>
  );
}
