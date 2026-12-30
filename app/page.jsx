"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { avatarColor } from "../lib/avatar";
import { formatMinutes } from "../lib/format";
import FocusTasks from "./focus-tasks";
import FriendsPanel from "./friends-panel";
import Icon from "./icons";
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
import { useToast } from "./toast-context";
import { Sticker, Tomato } from "./tomato";

const TIMER_PRESETS = [10, 15, 25, 30, 45, 60, 90];
const RHYTHMS = [
  [25, 5],
  [50, 10],
  [90, 20],
];
// Dónde se pega cada persona sobre el tomate (% del ancho y alto, giro).
const STICKER_SPOTS = [
  [56, 56, -8],
  [27, 62, 10],
  [74, 45, 12],
  [44, 80, -14],
  [70, 74, 6],
  [27, 41, -12],
];

// Lo que se lee al pasar por una pegatina.
function currentTask(tasks) {
  if (!Array.isArray(tasks) || tasks.length === 0) return "Sin tareas apuntadas";
  return tasks.find((task) => !task.done)?.text || "Todas sus tareas hechas";
}

function clockAt(ms) {
  return new Date(ms).toLocaleTimeString("es-ES", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Deja escribir con calma: solo aplica valores válidos y se corrige al salir.
function NumberInput({ value, onChange, min, max, label }) {
  const [draft, setDraft] = useState(null);
  return (
    <input
      type="number"
      inputMode="numeric"
      min={min}
      max={max}
      aria-label={label}
      value={draft ?? value}
      onFocus={(event) => event.target.select()}
      onChange={(event) => {
        const next = event.target.valueAsNumber;
        setDraft(event.target.value);
        if (Number.isInteger(next) && next >= min && next <= max) onChange(next);
      }}
      onBlur={() => setDraft(null)}
    />
  );
}

function Stepper({ label, value, onChange, step = 5, min = 1, max = 180, unit = "min" }) {
  return (
    <div className="stepper">
      <span className="field-label">{label}</span>
      <div className="stepper-row">
        <button
          type="button"
          aria-label={`Restar ${step} a ${label}`}
          disabled={value <= min}
          onClick={() => onChange(Math.max(min, value - step))}
        >
          <Icon name="minus" />
        </button>
        <NumberInput label={label} value={value} min={min} max={max} onChange={onChange} />
        <span className="stepper-unit">{unit}</span>
        <button
          type="button"
          aria-label={`Sumar ${step} a ${label}`}
          disabled={value >= max}
          onClick={() => onChange(Math.min(max, value + step))}
        >
          <Icon name="plus" />
        </button>
      </div>
    </div>
  );
}

function DurationInput({ value, onChange }) {
  const h = Math.floor(value / 60);
  const m = value % 60;
  const set = (nh, nm) =>
    onChange(Math.min(MAX_TIMER_MIN, Math.max(1, nh * 60 + nm)));
  return (
    <div className="stepper">
      <span className="field-label">Otra duración, hasta 24 h</span>
      <div className="stepper-row">
        <NumberInput label="Horas" value={h} min={0} max={24} onChange={(next) => set(next, m)} />
        <span className="stepper-unit">h</span>
        <NumberInput label="Minutos" value={m} min={0} max={59} onChange={(next) => set(h, next)} />
        <span className="stepper-unit">min</span>
      </div>
    </div>
  );
}

function ProfileDialog({ open, name, onSave, onClose }) {
  const ref = useRef(null);
  const [draft, setDraft] = useState("");

  useEffect(() => {
    if (open && !ref.current.open) {
      setDraft(name);
      ref.current.showModal();
    } else if (!open && ref.current.open) {
      ref.current.close();
    }
  }, [open, name]);

  return (
    <dialog
      ref={ref}
      className="dialog"
      aria-labelledby="profile-title"
      onCancel={(event) => {
        event.preventDefault();
        if (name.trim()) onClose();
      }}
    >
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim()) onSave(draft.trim());
        }}
      >
        <Sticker
          key={draft.trim().charAt(0)}
          className="sticker-big"
          name={draft}
          color={avatarColor(draft.trim() || "Usuario")}
        />
        <h2 id="profile-title">
          {name.trim() ? "Cambia tu nombre" : "¿Qué nombre ponemos en tu pegatina?"}
        </h2>
        <p>
          {name.trim()
            ? "Tus sesiones anteriores seguirán apuntadas con el nombre de antes."
            : "Es lo que verán los demás en la sala, en el huerto y en las estadísticas."}
        </p>
        <input
          type="text"
          autoFocus
          maxLength={30}
          value={draft}
          placeholder="Tu nombre"
          aria-label="Tu nombre"
          onChange={(event) => setDraft(event.target.value)}
        />
        <div className="dialog-actions">
          <button type="submit" className="btn btn-primary" disabled={!draft.trim()}>
            {name.trim() ? "Guardar" : "Continuar"}
          </button>
          {name.trim() && (
            <button type="button" className="btn btn-ghost" onClick={onClose}>
              Cancelar
            </button>
          )}
        </div>
      </form>
    </dialog>
  );
}

// Reiniciar o cambiar de modo descarta minutos: se ofrece guardarlos antes.
function DiscardDialog({ minutes, onSave, onDiscard, onClose }) {
  const ref = useRef(null);
  useEffect(() => ref.current.showModal(), []);
  return (
    <dialog ref={ref} className="dialog" aria-labelledby="discard-title" onCancel={onClose}>
      <h2 id="discard-title">
        Llevas {minutes} min sin guardar
      </h2>
      <p>Guárdalos en tus estadísticas antes de seguir, o descártalos.</p>
      <div className="dialog-actions">
        <button type="button" className="btn btn-primary" autoFocus onClick={onSave}>
          Guardar y seguir
        </button>
        <button type="button" className="btn" onClick={onDiscard}>
          Descartar
        </button>
        <button type="button" className="btn btn-ghost" onClick={onClose}>
          Cancelar
        </button>
      </div>
    </dialog>
  );
}

// La rama: un tomate por bloque del plan, con un hueco entre ciclos.
function Vine({ blocks, label }) {
  return (
    <div className="vine" role="img" aria-label={label}>
      <svg className="vine-stem" viewBox="0 0 1000 40" preserveAspectRatio="none">
        <path pathLength="1" d="M0 14C120 2 210 30 340 18S560 6 690 20S900 28 1000 10" />
      </svg>
      <ol>
        {blocks.map((block, index) => (
          <li
            key={block.id ?? index}
            className={`${block.current ? "current" : ""} ${block.gap ? "gap" : ""}`}
            style={{ "--i": index % 12 }}
          >
            <Tomato ripe={block.ripe} size={block.size} />
          </li>
        ))}
      </ol>
    </div>
  );
}

// El reloj a pantalla completa. Donde el navegador no lo permite (iPhone), ocupa
// igualmente toda la ventana.
function useFullscreen(keepAwake) {
  const [full, setFull] = useState(false);

  const toggle = useCallback(() => {
    setFull(!full);
    if (!full) document.documentElement.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
  }, [full]);

  useEffect(() => {
    const onChange = () => !document.fullscreenElement && setFull(false);
    const onKeyDown = (event) => {
      if (event.repeat || event.ctrlKey || event.metaKey || event.altKey) return;
      if (event.target.closest?.("input, textarea") || document.querySelector("dialog[open]")) return;
      if (event.key === "f" || event.key === "F" || (full && event.key === "Escape")) toggle();
    };
    document.addEventListener("fullscreenchange", onChange);
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("fullscreenchange", onChange);
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [full, toggle]);

  useEffect(
    () => () => {
      if (document.fullscreenElement) document.exitFullscreen().catch(() => {});
    },
    [],
  );

  // Con el reloj en marcha, que no se apague la pantalla. El navegador suelta
  // el bloqueo al ocultar la pestaña: se vuelve a pedir al regresar.
  useEffect(() => {
    if (!full || !keepAwake || !navigator.wakeLock) return;
    let lock = null;
    let active = true;
    const request = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const next = await navigator.wakeLock.request("screen");
        if (active) lock = next;
        else next.release();
      } catch {
        // batería baja o sin permiso: la pantalla se apagará como siempre
      }
    };
    request();
    document.addEventListener("visibilitychange", request);
    return () => {
      active = false;
      lock?.release();
      document.removeEventListener("visibilitychange", request);
    };
  }, [full, keepAwake]);

  return [full, toggle];
}

export default function TimerPage() {
  const timer = useTimer();
  const {
    name,
    nameLoaded,
    setName,
    mode,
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
    harvests,
    tasks,
    start,
    pause,
    reset,
    extend,
    saveProgress,
    skipPhase,
    switchMode,
    soundEnabled,
    soundBlocked,
    testSound,
  } = timer;
  const room = useRoom();
  const { showToast } = useToast();
  // Sin conexión con la sala, en el inicio se puede seguir a solas.
  const roomSession = room?.status === "error" ? null : room;
  const [editingName, setEditingName] = useState(false);
  const [discard, setDiscard] = useState(null);
  const firstHarvest = useRef(harvests);
  const [full, toggleFull] = useFullscreen(running);

  const controlsLocked = Boolean(roomSession && !roomSession.canControl);
  const isStopwatch = mode === "stopwatch";
  const isBreak = mode === "pomodoro" && phase !== "work";
  const started = isStopwatch ? elapsed > 0 : remaining < total;
  const progress = isStopwatch
    ? (elapsed % 3600) / 3600
    : total > 0
      ? 1 - remaining / total
      : 0;
  const clock = isStopwatch ? formatElapsed(displaySeconds) : formatTime(displaySeconds);

  const guard = (action) =>
    canSaveProgress ? setDiscard(() => action) : action();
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
          target.closest("dialog, input, textarea, select, button, a"))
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

  // En pausa la hora de fin se va moviendo aunque nada más cambie.
  const [, refresh] = useState(0);
  useEffect(() => {
    if (running) return;
    const id = window.setInterval(() => refresh((n) => n + 1), 15000);
    return () => window.clearInterval(id);
  }, [running]);

  const phaseName = isStopwatch
    ? "Cronómetro"
    : mode === "timer"
      ? "Temporizador"
      : phase === "work"
        ? "Concentración"
        : phase === "longBreak"
          ? "Descanso largo"
          : "Descanso corto";
  const currentPom = Math.min(planPos + (phase === "work" ? 1 : 0), totalPlanPomodoros);
  const phaseDetail =
    mode === "pomodoro"
      ? isBreak
        ? `Tras el bloque ${currentPom} de ${totalPlanPomodoros}`
        : `Bloque ${currentPom} de ${totalPlanPomodoros}`
      : isStopwatch
        ? "Un tomate por cada hora"
        : formatMinutes(Math.round(total / 60));

  const blocks =
    mode === "pomodoro"
      ? Array.from({ length: totalPlanPomodoros }, (_, index) => {
          const isNext = index === planPos;
          return {
            id: index,
            ripe: index < planPos ? 1 : isNext && !isBreak ? progress : 0,
            size: index < planPos || (isNext && !isBreak) ? 1 : isNext ? 0.45 + progress * 0.55 : 0.45,
            current: isNext && !planDone,
            gap: index > 0 && index % CYCLES_BEFORE_LONG_BREAK === 0,
          };
        })
      : Array.from(
          { length: (isStopwatch ? Math.min(11, Math.floor(elapsed / 3600)) : 0) + 1 },
          () => ({ ripe: 1, size: 1 }),
        );
  if (mode !== "pomodoro") blocks[blocks.length - 1].ripe = progress;
  // En planes largos la rama enseña el ciclo actual y el siguiente; enteros
  // no caben en un móvil.
  const firstBlock = Math.max(
    0,
    Math.min(
      planPos - (planPos % CYCLES_BEFORE_LONG_BREAK),
      blocks.length - 2 * CYCLES_BEFORE_LONG_BREAK,
    ),
  );
  const vineBlocks =
    mode === "pomodoro"
      ? blocks.slice(firstBlock, firstBlock + 2 * CYCLES_BEFORE_LONG_BREAK)
      : blocks;

  const people = roomSession?.members.length
    ? roomSession.members
    : name.trim()
      ? [{ id: "me", name, tasks }]
      : [];
  const nextTask = tasks.find((task) => !task.done);
  // La hora solo se calcula ya en el navegador, para no chocar con el servidor.
  const now = nameLoaded ? Date.now() : null;
  const ends = now && clockAt(now + remaining * 1000);
  const planEnds = now && clockAt(now + planRemainingSeconds * 1000);

  return (
    <div className="timer-page">
      <ProfileDialog
        open={nameLoaded && (!name.trim() || editingName)}
        name={name}
        onSave={(next) => {
          setName(next);
          setEditingName(false);
        }}
        onClose={() => setEditingName(false)}
      />
      {discard && (
        <DiscardDialog
          minutes={Math.round(unsavedSeconds / 60)}
          onClose={() => setDiscard(null)}
          onDiscard={() => {
            discard();
            setDiscard(null);
          }}
          onSave={() => {
            const minutes = Math.round(unsavedSeconds / 60);
            saveProgress({ stop: false });
            discard();
            showToast({ title: `${formatMinutes(minutes)} en tus estadísticas`, notifySystem: false });
            setDiscard(null);
          }}
        />
      )}

      <section
        className={`stage ${isBreak ? "is-break" : ""} ${running ? "is-running" : ""} ${full ? "is-full" : ""}`}
        aria-label="Reloj"
      >
        <Vine
          blocks={vineBlocks}
          label={
            mode === "pomodoro"
              ? `${planPos} de ${totalPlanPomodoros} bloques completados`
              : `${phaseName}, ${Math.round(progress * 100)} %`
          }
        />

        <button
          type="button"
          className="icon-button stage-expand"
          onClick={toggleFull}
          aria-label={full ? "Salir de pantalla completa" : "Pantalla completa"}
          title={full ? "Salir de pantalla completa (Esc)" : "Pantalla completa (F)"}
        >
          <Icon name={full ? "shrink" : "expand"} />
        </button>

        <div className="stage-body">
          <div className="stage-fruit">
            <Tomato
              key={isBreak ? "fruit" : "ripen"}
              className="stage-tomato"
              ripe={isBreak ? 0 : planDone ? 1 : progress && 0.1 + progress * 0.9}
              size={isBreak ? 0.35 + progress * 0.65 : 1}
            >
              {people.slice(0, STICKER_SPOTS.length).map((person, index) => {
                const [left, top, turn] = STICKER_SPOTS[index];
                return (
                  <button
                    key={person.uid || person.id}
                    type="button"
                    className="stuck"
                    aria-label={`${person.name}: ${currentTask(person.tasks)}`}
                    style={{
                      left: `${left}%`,
                      top: `${top}%`,
                      "--turn": `${turn}deg`,
                      "--tip": `${left}%`,
                    }}
                    onPointerLeave={(event) => event.currentTarget.blur()}
                  >
                    <Sticker
                      name={person.name}
                      color={person.color || avatarColor(person.name)}
                    />
                    <span className="sticker-tip">
                      <strong>{person.name}</strong>
                      <span>{currentTask(person.tasks)}</span>
                    </span>
                  </button>
                );
              })}
            </Tomato>
            {harvests !== firstHarvest.current && (
              <Tomato key={harvests} className="stage-tomato harvest" />
            )}
          </div>

          <div className="stage-clock">
            <h1>
              {phaseName}
              <span>{phaseDetail}</span>
            </h1>
            <p
              className={`digits ${clock.length > 5 ? "long" : ""}`}
              role="timer"
              aria-label={isStopwatch ? `${clock} transcurridos` : `${clock} restantes`}
            >
              {clock}
            </p>
            <p className="stage-note" aria-live="polite">
              {saveNotice ||
                (planDone
                  ? "Plan completado, la rama entera está madura"
                  : isStopwatch
                    ? "Sin límite, guarda cuando acabes"
                    : ends &&
                      `${running ? "Acaba" : "Si le das ahora, acaba"} a las ${ends}${
                        mode === "pomodoro" ? ` y el plan a las ${planEnds}` : ""
                      }`)}
            </p>
            {nextTask && !isBreak && (
              <p className="stage-task">
                <span>Ahora</span> {nextTask.text}
              </p>
            )}

            <div className="controls">
              <button
                type="button"
                className="btn btn-stage"
                onClick={running ? pause : start}
                title="Atajo: barra espaciadora"
                disabled={!name.trim() || controlsLocked}
              >
                <Icon name={running ? "pause" : "play"} />
                {running ? "Pausar" : started ? "Continuar" : "Empezar"}
              </button>
              {started && !isStopwatch && (
                <button
                  type="button"
                  className="btn btn-stage-quiet"
                  disabled={controlsLocked}
                  onClick={() => extend(5)}
                >
                  <Icon name="plus" />5 min
                </button>
              )}
              {isBreak && (
                <button
                  type="button"
                  className="btn btn-stage-quiet"
                  onClick={skipPhase}
                  disabled={controlsLocked}
                >
                  <Icon name="skip" />
                  Saltar descanso
                </button>
              )}
              {canSaveProgress && (
                <button
                  type="button"
                  className="btn btn-stage-quiet"
                  onClick={handleSave}
                  title={
                    roomSession
                      ? "Guarda tus minutos sin parar el reloj de la sala"
                      : "Para el reloj y guarda el tiempo trabajado"
                  }
                >
                  <Icon name="save" />
                  {roomSession ? "Guardar mi tiempo" : "Terminar y guardar"}
                </button>
              )}
              {(started || planPos > 0) && (
                <button
                  type="button"
                  className="btn btn-stage-quiet btn-reset"
                  onClick={() => guard(reset)}
                  title={roomSession ? "Reinicia el reloj para toda la sala" : undefined}
                  disabled={controlsLocked}
                >
                  <Icon name="reset" />
                  Reiniciar
                </button>
              )}
            </div>
            {soundBlocked && (
              <button type="button" className="link-button sound-blocked" onClick={testSound}>
                El navegador ha silenciado la campana, toca para activarla
              </button>
            )}
            {saveError && <p className="error-note">{saveError}</p>}
          </div>
        </div>

        <div className="stage-settings">
          <div className="mode-switch" role="group" aria-label="Tipo de reloj">
            {[
              ["pomodoro", "Pomodoro"],
              ["timer", "Temporizador"],
              ["stopwatch", "Cronómetro"],
            ].map(([key, label]) => (
              <button
                key={key}
                type="button"
                aria-pressed={mode === key}
                disabled={controlsLocked}
                onClick={() => key !== mode && guard(() => switchMode(key))}
              >
                {label}
              </button>
            ))}
          </div>

          {!running && !controlsLocked && mode === "pomodoro" && (
            <div className="settings">
              <div className="chips" role="group" aria-label="Ritmos">
                {RHYTHMS.map(([work, rest]) => (
                  <button
                    key={work}
                    type="button"
                    className="chip"
                    aria-pressed={timer.workMin === work && timer.breakMin === rest}
                    onClick={() => {
                      timer.setWorkMin(work);
                      timer.setBreakMin(rest);
                    }}
                  >
                    {work}/{rest}
                  </button>
                ))}
              </div>
              <Stepper label="Concentración" value={timer.workMin} onChange={timer.setWorkMin} />
              <Stepper label="Descanso corto" value={timer.breakMin} onChange={timer.setBreakMin} step={1} />
              <Stepper label="Descanso largo" value={timer.longBreakMin} onChange={timer.setLongBreakMin} />
              <Stepper
                label="Ciclos"
                value={timer.cycles}
                onChange={timer.setCycles}
                step={1}
                max={8}
                unit={`× ${CYCLES_BEFORE_LONG_BREAK}`}
              />
            </div>
          )}
          {!running && !controlsLocked && mode === "timer" && (
            <div className="settings">
              <div className="chips" role="group" aria-label="Duraciones rápidas">
                {TIMER_PRESETS.map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    className="chip"
                    aria-pressed={timer.timerMin === preset}
                    onClick={() => timer.setTimerMin(preset)}
                  >
                    {formatMinutes(preset)}
                  </button>
                ))}
              </div>
              <DurationInput value={timer.timerMin} onChange={timer.setTimerMin} />
            </div>
          )}
          {name.trim() && (
            <p className="stage-day">
              {completedPomodoros === 0
                ? "Hoy aún no has completado ninguno"
                : `Hoy llevas ${completedPomodoros} ${completedPomodoros === 1 ? "pomodoro" : "pomodoros"}`}
              {soundEnabled && (
                <button type="button" className="link-button" onClick={testSound}>
                  Probar la campana
                </button>
              )}
              <button type="button" className="link-button" onClick={() => setEditingName(true)}>
                Eres {name}, cambiar
              </button>
            </p>
          )}
        </div>
      </section>

      <div className="below">
        <FocusTasks />
        {roomSession ? (
          <section className="panel room-panel">
            <RoomToolbar />
            <FriendsPanel />
          </section>
        ) : (
          <RoomLauncher />
        )}
      </div>
      {!roomSession && <RecentRoomsStrip />}
    </div>
  );
}
