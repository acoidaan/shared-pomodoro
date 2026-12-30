"use client";

import { useEffect, useState } from "react";
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  where,
} from "firebase/firestore";
import { firestore, hasFirebase } from "./firebaseClient";

// "Tus salas": salas en las que has estado, guardadas en este navegador para
// no tener que recordar códigos.
const RECENT_ROOMS_KEY = "shared-pomodoro-recent-rooms";
const RECENT_ROOMS_EVENT = "shared-pomodoro-recent-rooms-change";
const MAX_RECENT_ROOMS = 10;
const HISTORY_IMPORT_KEY = "shared-pomodoro-recent-rooms-imported";

// Un miembro cuenta como presente si ha dado señales de vida (cada 10 s) en
// este margen. Cerrar la pestaña lo borra al momento; el margen es para las
// pestañas dormidas, que tardan hasta un minuto en volver a avisar.
export const PRESENCE_WINDOW_MS = 75000;

function cleanCode(code) {
  return String(code || "")
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 8);
}

export function readRecentRooms() {
  if (typeof window === "undefined") return [];
  try {
    const rooms = JSON.parse(localStorage.getItem(RECENT_ROOMS_KEY) || "[]");
    return Array.isArray(rooms)
      ? rooms.filter((room) => cleanCode(room?.code)).slice(0, MAX_RECENT_ROOMS)
      : [];
  } catch {
    return [];
  }
}

function writeRecentRooms(rooms) {
  localStorage.setItem(RECENT_ROOMS_KEY, JSON.stringify(rooms));
  window.dispatchEvent(new CustomEvent(RECENT_ROOMS_EVENT));
}

export function rememberRecentRoom({ code, title }) {
  if (typeof window === "undefined") return;
  const cleanRoomCode = cleanCode(code);
  if (!cleanRoomCode) return;
  const current = readRecentRooms();
  const previous = current.find((room) => room.code === cleanRoomCode);
  const nextTitle = String(title || previous?.title || "").slice(0, 60);
  if (current[0]?.code === cleanRoomCode && current[0]?.title === nextTitle) {
    return; // ya es la primera y no ha cambiado nada
  }
  writeRecentRooms(
    [
      { code: cleanRoomCode, title: nextTitle, lastVisitedAt: Date.now() },
      ...current.filter((room) => room.code !== cleanRoomCode),
    ].slice(0, MAX_RECENT_ROOMS),
  );
}

// Devuelve cómo deshacerlo.
export function forgetRecentRoom(code) {
  const cleanRoomCode = cleanCode(code);
  const before = readRecentRooms();
  writeRecentRooms(before.filter((room) => room.code !== cleanRoomCode));
  return () => {
    const current = readRecentRooms();
    if (current.some((room) => room.code === cleanRoomCode)) return;
    writeRecentRooms(
      [...before.filter((room) => room.code === cleanRoomCode), ...current].slice(
        0,
        MAX_RECENT_ROOMS,
      ),
    );
  };
}

export function useRecentRooms() {
  const [rooms, setRooms] = useState([]);

  useEffect(() => {
    const sync = () => setRooms(readRecentRooms());
    sync();
    window.addEventListener(RECENT_ROOMS_EVENT, sync);
    // Otras pestañas también pueden cambiar la lista.
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(RECENT_ROOMS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);

  return rooms;
}

export function memberLastSeenMs(member) {
  const raw = member?.lastSeenAt;
  if (typeof raw === "number") return raw;
  return raw?.toMillis?.() || member?.joinedAt?.toMillis?.() || 0;
}

export function activeMembersOf(members, now = Date.now()) {
  return members.filter((member) => {
    const lastSeen = memberLastSeenMs(member);
    return lastSeen > 0 && now - lastSeen < PRESENCE_WINDOW_MS;
  });
}

// "Salas abiertas": salas que su creador ha marcado como públicas.
// Requiere la regla `allow list` de firestore.rules publicada.
export function subscribeToPublicRooms(onRooms, onError) {
  if (!hasFirebase || !firestore) return () => {};
  return onSnapshot(
    query(
      collection(firestore, "rooms"),
      where("visibility", "==", "public"),
      limit(30),
    ),
    (snapshot) =>
      onRooms(snapshot.docs.map((room) => ({ id: room.id, ...room.data() }))),
    onError,
  );
}

// Rellena "Tus salas" con las salas donde ya guardaste sesiones (tu historial
// las registra con su código). Así no empiezas con la lista vacía en un
// navegador nuevo ni pierdes las salas anteriores a esta función. Solo añade
// salas que sigan existiendo y no hayan caducado; se hace una vez por usuario
// y navegador. Devuelve cuántas salas se añadieron.
export async function importRecentRoomsFromHistory(uid) {
  if (!hasFirebase || !firestore || !uid) return 0;
  const importId = `${HISTORY_IMPORT_KEY}:${uid}`;
  if (localStorage.getItem(importId) === "done") return 0;

  const snapshot = await getDocs(
    query(
      collection(firestore, "sessions"),
      where("ownerId", "==", uid),
      limit(1000),
    ),
  );

  const lastUseByRoom = new Map();
  for (const session of snapshot.docs) {
    const data = session.data();
    const code = cleanCode(data.roomCode);
    if (!code) continue;
    const at =
      Number(data.completedAtMs) || data.completedAt?.toMillis?.() || 0;
    lastUseByRoom.set(code, Math.max(lastUseByRoom.get(code) || 0, at));
  }

  const known = new Set(readRecentRooms().map((room) => room.code));
  const candidates = [...lastUseByRoom.entries()]
    .filter(([code]) => !known.has(code))
    .sort((a, b) => b[1] - a[1])
    .slice(0, MAX_RECENT_ROOMS);

  const found = [];
  for (const [code, lastVisitedAt] of candidates) {
    try {
      const room = await getDoc(doc(firestore, "rooms", code));
      if (!room.exists()) continue;
      const data = room.data();
      if (data.expiresAt && Number(data.expiresAt) <= Date.now()) continue;
      found.push({ code, title: String(data.title || "").slice(0, 60), lastVisitedAt });
    } catch {
      // sala inaccesible: se ignora
    }
  }

  // Releer justo antes de escribir por si la lista cambió mientras tanto.
  const current = readRecentRooms();
  const currentCodes = new Set(current.map((room) => room.code));
  const additions = found.filter((room) => !currentCodes.has(room.code));
  if (additions.length > 0) {
    writeRecentRooms(
      [...current, ...additions]
        .sort((a, b) => (b.lastVisitedAt || 0) - (a.lastVisitedAt || 0))
        .slice(0, MAX_RECENT_ROOMS),
    );
  }
  localStorage.setItem(importId, "done");
  return additions.length;
}

export function useImportRecentRooms(uid) {
  useEffect(() => {
    if (!uid) return;
    importRecentRoomsFromHistory(uid).catch(() => {
      // sin conexión: se reintentará en la próxima visita
    });
  }, [uid]);
}
