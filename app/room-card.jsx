"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useMemo, useRef, useState } from "react";
import { avatarColor } from "../lib/avatar";
import { hasFirebase } from "../lib/firebaseClient";
import {
  activeMembersOf,
  forgetRecentRoom,
  useImportRecentRooms,
  useRecentRooms,
} from "../lib/roomDirectory";
import {
  ensureAnonymousUser,
  subscribeToMembers,
  subscribeToRoom,
} from "../lib/rooms";
import {
  formatElapsed,
  formatTime,
  sharedElapsedSeconds,
} from "./timer-context";
import { useToast } from "./toast-context";

// Identidad anónima de Firebase (necesaria para leer salas).
export function useFirebaseUid(enabled = true) {
  const [uid, setUid] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!hasFirebase || !enabled) return;
    let active = true;
    ensureAnonymousUser()
      .then((user) => active && setUid(user.uid))
      .catch((authError) => active && setError(authError.message || "Sin conexión."));
    return () => {
      active = false;
    };
  }, [enabled]);

  return { uid, error };
}

function useNow(intervalMs) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

// Miembros de una sala en tiempo real. `loaded` indica que ya llegó la primera lista.
function useRoomMembers(code, uid) {
  const [state, setState] = useState({ members: [], loaded: false });

  useEffect(() => {
    if (!uid || !code) return;
    setState({ members: [], loaded: false });
    return subscribeToMembers(
      code,
      (members) => setState({ members, loaded: true }),
      () => setState((current) => ({ ...current, loaded: true })),
    );
  }, [code, uid]);

  return state;
}

function timerStatus(timer, now) {
  if (!timer?.running) return { label: "Reloj en pausa", clock: null, kind: "idle" };
  if (timer.mode === "stopwatch") {
    return {
      label: "Cronómetro",
      clock: formatElapsed(sharedElapsedSeconds(timer, now)),
      kind: "focus",
    };
  }
  const left = Math.max(0, (Number(timer.endsAt) - now) / 1000);
  if (timer.mode === "timer") {
    return { label: "Temporizador", clock: formatTime(left), kind: "focus" };
  }
  if (timer.phase === "work") {
    return { label: "Concentración", clock: formatTime(left), kind: "focus" };
  }
  return { label: "Descanso", clock: formatTime(left), kind: "break" };
}

function peopleSummary(people) {
  if (people.length === 0) return "Nadie ahora mismo";
  const names = people.map((member) => member.name || "Invitado");
  if (names.length === 1) return `${names[0]} está dentro`;
  if (names.length === 2) return `${names[0]} y ${names[1]} están dentro`;
  return `${names[0]}, ${names[1]} y ${names.length - 2} más están dentro`;
}

export function RoomCard({ code, room: providedRoom, uid, onForget, compact = false }) {
  const [ownRoom, setOwnRoom] = useState(undefined);
  const now = useNow(1000);
  const { members, loaded } = useRoomMembers(code, uid);

  // Las salas públicas ya llegan con sus datos; las recientes se leen aquí.
  useEffect(() => {
    if (providedRoom !== undefined || !uid) return;
    return subscribeToRoom(
      code,
      (nextRoom) => setOwnRoom(nextRoom),
      () => setOwnRoom(null),
    );
  }, [code, uid, providedRoom]);

  const room = providedRoom !== undefined ? providedRoom : ownRoom;
  const people = useMemo(() => activeMembersOf(members, now), [members, now]);
  const expired = room?.expiresAt && Number(room.expiresAt) <= now;
  const unavailable = room === null || expired;
  const status = timerStatus(room?.timer, now);
  const title = room?.title || `Sala ${code}`;
  const isPublic = room?.visibility === "public";

  return (
    <article
      className={`room-card ${compact ? "compact" : ""} ${unavailable ? "unavailable" : ""} ${people.length > 0 ? "has-people" : ""}`}
    >
      <div className="room-card-head">
        <span className="room-card-live" aria-hidden="true" />
        <div className="room-card-title">
          <strong title={title}>{room === undefined ? "Cargando…" : title}</strong>
          <span>
            <span className="room-card-code">{code}</span>
            {isPublic && <span className="room-card-badge">Abierta</span>}
          </span>
        </div>
        {onForget && (
          <button
            type="button"
            className="room-card-forget"
            aria-label={`Quitar ${title} de tus salas`}
            title="Quitar de tus salas"
            onClick={() => onForget(code)}
          >
            ×
          </button>
        )}
      </div>

      {unavailable ? (
        <p className="room-card-empty">
          {expired ? "Esta sala caducó por inactividad." : "Esta sala ya no existe."}
        </p>
      ) : (
        <>
          <div className="room-card-people">
            <div className="room-avatars" aria-hidden="true">
              {people.slice(0, 5).map((member) => (
                <span
                  key={member.uid || member.id}
                  style={{ background: member.color || avatarColor(member.name || "") }}
                >
                  {(member.name || "?").charAt(0).toUpperCase()}
                </span>
              ))}
            </div>
            <span className="room-card-people-text">
              {loaded ? peopleSummary(people) : "Comprobando quién está…"}
            </span>
          </div>

          <div className="room-card-foot">
            <span className={`friend-status ${status.kind === "idle" ? "" : status.kind}`}>
              <span className="friend-status-dot" />
              {status.label}
              {status.clock && <strong className="friend-countdown">{status.clock}</strong>}
            </span>
            <Link href={`/room/${code}`} className="btn btn-primary room-card-join">
              {people.length > 0 ? "Unirme" : "Entrar"}
            </Link>
          </div>
        </>
      )}
    </article>
  );
}

// Invisible: avisa cuando alguien entra en una sala que no tienes abierta.
function RoomPresenceWatch({ code, title, uid }) {
  const { showToast } = useToast();
  const now = useNow(5000);
  const { members, loaded } = useRoomMembers(code, uid);
  const people = useMemo(() => activeMembersOf(members, now), [members, now]);
  const baselineRef = useRef(null);

  useEffect(() => {
    if (!loaded) return;
    const current = new Map(
      people
        .filter((member) => (member.uid || member.id) !== uid)
        .map((member) => [member.uid || member.id, member.name || "Alguien"]),
    );
    const previous = baselineRef.current;
    baselineRef.current = current;
    if (!previous) return;

    for (const [memberId, memberName] of current) {
      if (!previous.has(memberId)) {
        showToast({
          title: `${memberName} ha entrado en ${title || `la sala ${code}`}`,
          body: "¿Te unes a la sesión?",
          tone: "join",
          action: { label: "Unirme", href: `/room/${code}` },
        });
      }
    }
  }, [people, loaded, uid, code, title, showToast]);

  return null;
}

// Vive en el layout: vigila "Tus salas" desde cualquier página de la app,
// salvo la sala que tienes abierta (de esa ya avisa la propia sala).
export function RecentRoomsWatcher() {
  const pathname = usePathname();
  const rooms = useRecentRooms();
  const { uid } = useFirebaseUid(rooms.length > 0);
  const openRoomCode = pathname.match(/^\/room\/([^/]+)/)?.[1]?.toUpperCase() || "";

  if (!hasFirebase || !uid || pathname.startsWith("/overlay")) return null;

  return rooms
    .filter((room) => room.code !== openRoomCode)
    .map((room) => (
      <RoomPresenceWatch key={room.code} code={room.code} title={room.title} uid={uid} />
    ));
}

// Accesos rápidos en el inicio.
export function RecentRoomsStrip({ max = 3 }) {
  const rooms = useRecentRooms();
  const { uid } = useFirebaseUid();
  useImportRecentRooms(uid);

  if (!hasFirebase || rooms.length === 0) return null;

  return (
    <section className="recent-rooms-strip">
      <div className="recent-rooms-head">
        <div>
          <span className="eyebrow">Tus salas</span>
          <h2>Vuelve con tu gente</h2>
        </div>
        <Link href="/salas" className="btn btn-ghost">
          {rooms.length > max ? `Ver las ${rooms.length}` : "Ver todas las salas"}
        </Link>
      </div>
      {uid && (
        <div className="room-card-grid">
          {rooms.slice(0, max).map((room) => (
            <RoomCard
              key={room.code}
              code={room.code}
              uid={uid}
              compact
              onForget={forgetRecentRoom}
            />
          ))}
        </div>
      )}
    </section>
  );
}
