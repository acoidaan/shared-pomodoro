"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import Icon from "./icons";
import { hasFirebase } from "../lib/firebaseClient";
import { createRoom, joinRoom, normalizeRoomCode } from "../lib/rooms";
import { useRoom } from "./room-context";
import { sharedTimerSnapshot, useTimer } from "./timer-context";

export function RoomLauncher() {
  const timer = useTimer();
  const router = useRouter();
  const [roomCode, setRoomCode] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");

  const create = async () => {
    if (!timer.name.trim()) return;
    setBusy("create");
    setError("");
    try {
      const code = await createRoom({
        name: timer.name,
        tasks: timer.tasks,
        timer: sharedTimerSnapshot(timer),
      });
      router.push(`/room/${code}`);
    } catch (createError) {
      setError(createError.message || "No se pudo crear la sala.");
      setBusy("");
    }
  };

  const join = async (event) => {
    event.preventDefault();
    const code = normalizeRoomCode(roomCode);
    if (!code || !timer.name.trim()) return;
    setBusy("join");
    setError("");
    try {
      await joinRoom({
        code,
        name: timer.name,
        tasks: timer.tasks,
      });
      router.push(`/room/${code}`);
    } catch (joinError) {
      setError(joinError.message || "No se pudo entrar en la sala.");
      setBusy("");
    }
  };

  return (
    <section className="panel room-launcher">
      <div className="panel-head">
        <h2>Estudiad a la vez</h2>
      </div>
      <p className="panel-lead">
        Todos con el mismo reloj. Cada persona que entra pega su pegatina en el
        tomate y enseña en qué está.
      </p>

      {hasFirebase ? (
        <div className="room-launcher-actions">
          <button
            type="button"
            className="btn btn-primary"
            disabled={Boolean(busy) || !timer.name.trim()}
            onClick={create}
          >
            {busy === "create" ? "Creando" : "Crear sala"}
          </button>
          <form className="inline-form" onSubmit={join}>
            <input
              className="code-input"
              value={roomCode}
              maxLength={8}
              placeholder="Código"
              aria-label="Código de sala"
              autoComplete="off"
              onChange={(event) => setRoomCode(normalizeRoomCode(event.target.value))}
            />
            <button
              type="submit"
              className="btn"
              disabled={Boolean(busy) || roomCode.length < 4 || !timer.name.trim()}
            >
              {busy === "join" ? "Entrando" : "Entrar"}
            </button>
          </form>
        </div>
      ) : (
        <p className="empty">
          Las salas necesitan conectar el proyecto gratuito de Firebase. Mientras
          tanto, tu progreso se guarda solo en este dispositivo.
        </p>
      )}
      {error && <p className="error-note" role="alert">{error}</p>}
      {hasFirebase && (
        <p className="panel-foot">
          <Link href="/salas">Ponerle nombre o ver las salas abiertas</Link>
        </p>
      )}
    </section>
  );
}

export function RoomToolbar() {
  const roomSession = useRoom();
  const router = useRouter();
  const [copied, setCopied] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const [closing, setClosing] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [changingVisibility, setChangingVisibility] = useState(false);
  const [settingsError, setSettingsError] = useState("");
  const [title, setTitle] = useState(null);

  if (!roomSession || roomSession.status !== "ready") return null;

  const toggleVisibility = async () => {
    setChangingVisibility(true);
    setSettingsError("");
    try {
      await roomSession.updateSettings({
        visibility: roomSession.isPublic ? "private" : "public",
      });
    } catch {
      setSettingsError(
        "No se pudo cambiar. Publica las reglas nuevas de firestore.rules.",
      );
    } finally {
      setChangingVisibility(false);
    }
  };

  const rename = async (event) => {
    event.preventDefault();
    setSettingsError("");
    try {
      if (title.trim()) await roomSession.updateSettings({ title });
      setTitle(null);
    } catch {
      setSettingsError("No se pudo cambiar el nombre de la sala");
    }
  };

  const copy = async () => {
    const url = `${window.location.origin}/room/${roomSession.code}`;
    // En el móvil, abrir el menú de compartir (WhatsApp, Telegram...).
    if (navigator.share && window.matchMedia("(pointer: coarse)").matches) {
      try {
        await navigator.share({
          title: roomSession.room?.title || "Sala de enfoque",
          text: "Únete a mi sala de concentración",
          url,
        });
        return;
      } catch (shareError) {
        if (shareError.name === "AbortError") return;
        // sin menú de compartir: copiar el enlace como siempre
      }
    }
    try {
      await roomSession.copyInvite();
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setSettingsError(`No se pudo copiar. El enlace es ${url}`);
    }
  };

  const leave = async () => {
    setLeaving(true);
    try {
      await roomSession.leaveRoom();
    } finally {
      router.push("/");
    }
  };

  const close = async () => {
    if (!confirmClose) {
      setConfirmClose(true);
      window.setTimeout(() => setConfirmClose(false), 4000);
      return;
    }

    setClosing(true);
    try {
      await roomSession.closeRoom();
      router.push("/");
    } catch {
      setSettingsError("No se pudo cerrar la sala. Revisa la conexión");
    } finally {
      setClosing(false);
    }
  };

  return (
    <div className="room-toolbar">
      <div className="panel-head">
        {title === null ? (
          <h2>{roomSession.room?.title || `Sala ${roomSession.code}`}</h2>
        ) : (
          <form className="inline-form" onSubmit={rename}>
            <input
              autoFocus
              value={title}
              maxLength={60}
              aria-label="Nombre de la sala"
              onChange={(event) => setTitle(event.target.value)}
              onKeyDown={(event) => event.key === "Escape" && setTitle(null)}
            />
            <button type="submit" className="btn">Guardar</button>
          </form>
        )}
        {roomSession.isHost && title === null && (
          <button
            type="button"
            className="icon-button"
            aria-label="Cambiar el nombre de la sala"
            title="Cambiar el nombre"
            onClick={() => setTitle(roomSession.room?.title || "")}
          >
            <Icon name="pencil" />
          </button>
        )}
        <span className="room-code">{roomSession.code}</span>
      </div>
      <p className="panel-lead">
        {roomSession.members.length === 1
          ? "Estás solo por ahora"
          : `Sois ${roomSession.members.length}`}
        {roomSession.isPublic
          ? ", y cualquiera puede entrar desde Salas"
          : ", y solo se entra con el enlace o el código"}
      </p>
      <div className="room-toolbar-actions">
        <button type="button" className="btn btn-primary" onClick={copy}>
          <Icon name={copied ? "check" : "link"} />
          {copied ? "Enlace copiado" : "Copiar invitación"}
        </button>
        <button type="button" className="btn" disabled={leaving} onClick={leave}>
          {leaving ? "Saliendo" : "Salir"}
        </button>
        {roomSession.isHost && (
          <button
            type="button"
            className="btn btn-ghost"
            disabled={changingVisibility}
            onClick={toggleVisibility}
          >
            {roomSession.isPublic ? "Hacer privada" : "Hacer abierta"}
          </button>
        )}
        <Link href={`/overlay/${roomSession.code}`} target="_blank" className="btn btn-ghost">
          Overlay OBS
        </Link>
        {roomSession.isHost && (
          <button
            type="button"
            className={`btn btn-ghost ${confirmClose ? "btn-danger" : ""}`}
            disabled={closing}
            title="Cierra la sala para todos y borra su historial propio"
            onClick={close}
          >
            {closing ? "Cerrando" : confirmClose ? "Sí, cerrar para todos" : "Cerrar sala"}
          </button>
        )}
      </div>
      {settingsError && <p className="error-note" role="alert">{settingsError}</p>}
    </div>
  );
}
