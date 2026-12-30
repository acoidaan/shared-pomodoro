"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { hasFirebase } from "../../lib/firebaseClient";
import {
  subscribeToPublicRooms,
  useImportRecentRooms,
  useRecentRooms,
} from "../../lib/roomDirectory";
import { createRoom, joinRoom, normalizeRoomCode } from "../../lib/rooms";
import Gate from "../gate";
import { RoomCard, useFirebaseUid, useForgetRoom } from "../room-card";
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
  const forgetRoom = useForgetRoom();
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
      <Gate title="Las salas necesitan Firebase" href="/" action="Volver al reloj">
        Añade las credenciales gratuitas de Firebase (están en el README) para
        crear salas y ver quién está dentro.
      </Gate>
    );
  }

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Salas</h1>
          <p>
            Cada sala tiene un solo reloj para todos. Las que visitas se quedan
            aquí, y te avisamos cuando entra alguien.
          </p>
        </div>
      </header>

      {!hasName && timer.nameLoaded && (
        <p className="panel notice">
          Antes de entrar en una sala necesitas un nombre.
          <Link href="/" className="btn">Elegir nombre</Link>
        </p>
      )}

      <div className="rooms-start">
        <form className="panel" onSubmit={create}>
          <div className="panel-head">
            <h2>Sala nueva</h2>
          </div>
          <label className="field">
            <span className="field-label">Nombre</span>
            <input
              type="text"
              value={title}
              maxLength={60}
              placeholder={`Sala de ${timer.name.trim() || "enfoque"}`}
              onChange={(event) => setTitle(event.target.value)}
            />
          </label>
          <label className="check">
            <input
              type="checkbox"
              checked={isPublic}
              onChange={(event) => setIsPublic(event.target.checked)}
            />
            <span>
              Sala abierta
              <small>Sale en la lista de abajo y puede entrar cualquiera</small>
            </span>
          </label>
          <button type="submit" className="btn btn-primary" disabled={Boolean(busy) || !hasName}>
            {busy === "create" ? "Creando" : "Crear sala"}
          </button>
        </form>

        <form className="panel" onSubmit={join}>
          <div className="panel-head">
            <h2>Tengo un código</h2>
          </div>
          <input
            className="code-input code-input-big"
            value={joinCode}
            maxLength={8}
            placeholder="ABC234"
            aria-label="Código de sala"
            autoComplete="off"
            onChange={(event) => setJoinCode(normalizeRoomCode(event.target.value))}
          />
          <button
            type="submit"
            className="btn"
            disabled={Boolean(busy) || joinCode.length < 4 || !hasName}
          >
            {busy === "join" ? "Entrando" : "Entrar"}
          </button>
        </form>
      </div>
      {(error || authError) && (
        <p className="error-note" role="alert">{error || authError}</p>
      )}

      <section className="block">
        <div className="panel-head">
          <h2>Tus salas</h2>
        </div>
        {recentRooms.length === 0 ? (
          <p className="empty">
            Aún no has entrado en ninguna desde este navegador. Entra una vez con
            el código o el enlace y se quedará aquí.
          </p>
        ) : (
          uid && (
            <div className="room-card-grid">
              {recentRooms.map((room) => (
                <RoomCard key={room.code} code={room.code} uid={uid} onForget={forgetRoom} />
              ))}
            </div>
          )
        )}
      </section>

      <section className="block">
        <div className="panel-head">
          <h2>Salas abiertas</h2>
        </div>
        {publicError ? (
          <p className="empty">{publicError}</p>
        ) : openRooms === null ? (
          <p className="empty">Buscando salas abiertas</p>
        ) : openRooms.length === 0 ? (
          <p className="empty">
            No hay otras ahora mismo. Marca «Sala abierta» al crear la tuya y
            otras personas podrán encontrarla.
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
