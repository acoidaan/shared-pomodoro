"use client";

import { useEffect, useState } from "react";
import {
  collection,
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

// Igual que en room-context: un miembro cuenta como presente si ha dado
// señales de vida en los últimos 25 segundos.
export const PRESENCE_WINDOW_MS = 25000;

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

export function forgetRecentRoom(code) {
  if (typeof window === "undefined") return;
  const cleanRoomCode = cleanCode(code);
  writeRecentRooms(
    readRecentRooms().filter((room) => room.code !== cleanRoomCode),
  );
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
