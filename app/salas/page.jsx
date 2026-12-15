"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { hasFirebase } from "../../lib/firebaseClient";
import {
  forgetRecentRoom,
  subscribeToPublicRooms,
  useImportRecentRooms,
  useRecentRooms,
} from "../../lib/roomDirectory";
import { createRoom, joinRoom, normalizeRoomCode } from "../../lib/rooms";
import { RoomCard, useFirebaseUid } from "../room-card";
import { sharedTimerSnapshot, useTimer } from "../timer-context";

function updatedAtMs(room) {
  return room.updatedAt?.toMillis?.() || Number(room.expiresAt) || 0;
}

export default function RoomsPage() {
  const timer = useTimer();
  const router = useRouter();
  const recentRooms = useRecentRooms();
  const { uid, error: authError } = useFirebaseUid();
  const [publicRooms, setPublicRooms] = useState(null);
  const [publicError, setPublicError] = useState("");
  const [title, setTitle] = useState("");
  const [isPublic, setIsPublic] = useState(false);
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const hasName = Boolean(timer.name.trim());
  useImportRecentRooms(uid);

  useEffect(() => {
    if (!uid) return;
    return subscribeToPublicRooms(
      (rooms) => {
        setPublicRooms(rooms);
        setPublicError("");
      },
      (listError) => {
        setPublicRooms([]);
        setPublicError(
          listError?.code === "permission-denied"
            ? "Firebase todavía no permite listar salas: falta publicar las reglas nuevas de firestore.rules (Firebase → Firestore → Reglas). Mientras tanto puedes entrar con el código o el enlace."
            : "No se pudieron cargar las salas abiertas. Revisa tu conexión.",
        );
      },
    );
  }, [uid]);

  const recentCodes = useMemo(
    () => new Set(recentRooms.map((room) => room.code)),
    [recentRooms],
  );

  // Las salas abiertas que ya están en "Tus salas" no se repiten.
  const openRooms = useMemo(() => {
    if (!publicRooms) return null;
    const now = Date.now();
    return publicRooms
      .filter((room) => !(room.expiresAt && Number(room.expiresAt) <= now))
      .filter((room) => !recentCodes.has(room.id))
      .sort((a, b) => updatedAtMs(b) - updatedAtMs(a));
  }, [publicRooms, recentCodes]);

  const create = async (event) => {
    event.preventDefault();
    if (!hasName) return;
    setBusy("create");
    setError("");
    try {
      const code = await createRoom({
        name: timer.name,
        tasks: timer.tasks,
        timer: sharedTimerSnapshot(timer),
        title,
        visibility: isPublic ? "public" : "private",
      });
      router.push(`/room/${code}`);
    } catch (createError) {
      setError(createError.message || "No se pudo crear la sala.");
      setBusy("");
    }
  };

  const join = async (event) => {
    event.preventDefault();
    const code = normalizeRoomCode(joinCode);
    if (!code || !hasName) return;
    setBusy("join");
    setError("");
    try {
      await joinRoom({ code, name: timer.name, tasks: timer.tasks });
      router.push(`/room/${code}`);
    } catch (joinError) {
      setError(joinError.message || "No se pudo entrar en la sala.");
      setBusy("");
    }
  };

  if (!hasFirebase) {
    return (
      <div className="room-gate card">
        <span className="room-gate-mark">01</span>
        <span className="eyebrow">Configuración necesaria</span>
        <h1>Las salas necesitan Firebase.</h1>
        <p>
          Añade las credenciales gratuitas de Firebase (mira el README) para
          crear salas, ver quién está dentro y recibir avisos.
        </p>
        <Link href="/" className="btn btn-primary">
          Volver al temporizador
        </Link>
      </div>
    );
  }

  return (
    <div className="rooms-page">
      <section className="dashboard-heading">
        <div>
          <span className="eyebrow">Salas</span>
          <h1>Concéntrate en compañía.</h1>
          <p>
            Vuelve a tus salas sin recordar códigos, mira quién está dentro y
            únete con un clic. Te avisaremos cuando alguien entre.
          </p>
        </div>
      </section>

      {!hasName && (
        <div className="local-notice">
          <span className="local-notice-icon" aria-hidden="true">i</span>
          <div>
            <strong>Antes, dinos cómo te llamas</strong>
            <span>Tu nombre es lo que verán los demás en la sala.</span>
          </div>
          <Link href="/" className="btn">Elegir nombre</Link>
        </div>
      )}

      <section className="card rooms-create">
        <form className="rooms-create-form" onSubmit={create}>
          <div className="rooms-create-copy">
            <span className="eyebrow">Nueva sala</span>
            <h2>Crea un espacio para estudiar juntos</h2>
          </div>
          <input
            type="text"
            value={title}
            maxLength={60}
            placeholder={`Sala de ${timer.name.trim() || "enfoque"}`}
            aria-label="Nombre de la sala"
            onChange={(event) => setTitle(event.target.value)}
          />
          <label className="rooms-public-toggle">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(event) => setIsPublic(event.target.checked)}
            />
            <span>
              <strong>Sala abierta</strong>
              <small>Aparece en «Salas abiertas» y cualquiera puede unirse.</small>
            </span>
          </label>
          <button
            type="submit"
            className="btn btn-primary"
            disabled={Boolean(busy) || !hasName}
          >
            {busy === "create" ? "Creando…" : "Crear sala"}
          </button>
        </form>

        <form className="rooms-join-form" onSubmit={join}>
          <span>¿Te han pasado un código?</span>
          <input
            value={joinCode}
            maxLength={8}
            placeholder="Código"
            aria-label="Código de sala"
            onChange={(event) => setJoinCode(normalizeRoomCode(event.target.value))}
          />
          <button
            type="submit"
            className="btn"
            disabled={Boolean(busy) || joinCode.length < 4 || !hasName}
          >
            {busy === "join" ? "Entrando…" : "Entrar"}
          </button>
        </form>
        {(error || authError) && <p className="save-error">{error || authError}</p>}
      </section>

      <section className="rooms-section">
        <div className="stats-section-head">
          <div>
            <span className="eyebrow">Tus salas</span>
            <h2>Donde ya has estado</h2>
          </div>
        </div>
        {recentRooms.length === 0 ? (
          <p className="rooms-empty">
            Aún no has entrado en ninguna sala desde este navegador. Si tienes
            el código o el enlace de una, entra una vez y quedará guardada aquí.
            Las salas donde ya completaste sesiones se añaden solas.
          </p>
        ) : (
          uid && (
            <div className="room-card-grid">
              {recentRooms.map((room) => (
                <RoomCard
                  key={room.code}
                  code={room.code}
                  uid={uid}
                  onForget={forgetRecentRoom}
                />
              ))}
            </div>
          )
        )}
      </section>

      <section className="rooms-section">
        <div className="stats-section-head">
          <div>
            <span className="eyebrow">Salas abiertas</span>
            <h2>Únete a alguien que ya está estudiando</h2>
          </div>
        </div>
        {publicError ? (
          <p className="rooms-empty">{publicError}</p>
        ) : openRooms === null ? (
          <p className="rooms-empty">Buscando salas abiertas…</p>
        ) : openRooms.length === 0 ? (
          <p className="rooms-empty">
            No hay otras salas abiertas ahora mismo. Crea una marcando «Sala
            abierta» y otras personas podrán encontrarte. Las salas creadas
            antes de esta función son privadas: su creador puede abrirlas con
            «Hacer abierta» desde la propia sala.
          </p>
        ) : (
          <div className="room-card-grid">
            {openRooms.map((room) => (
              <RoomCard key={room.id} code={room.id} room={room} uid={uid} />
            ))}
          </div>
        )}
      </section>
    </div>
  );
}
