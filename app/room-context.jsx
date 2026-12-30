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
import {
  cleanRoomCode,
  forgetActiveRoom,
  rememberActiveRoom,
  useActiveRoomCode,
} from "../lib/activeRoom";
import { usePathname } from "next/navigation";
import { hasFirebase } from "../lib/firebaseClient";
import { activeMembersOf, rememberRecentRoom } from "../lib/roomDirectory";
import {
  closeRoom as closeRoomData,
  joinRoom,
  removeRoomMember,
  subscribeToMembers,
  subscribeToRoom,
  syncRoomMember,
  updateRoomSettings,
  updateRoomTimer,
} from "../lib/rooms";
import { startTicker } from "../lib/ticker";
import { useToast } from "./toast-context";
import { sharedTimerSnapshot, useTimer } from "./timer-context";

const RoomContext = createContext(null);

function timerSignature(timer) {
  if (!timer) return "";
  return JSON.stringify([
    timer.mode,
    timer.phase,
    Boolean(timer.running),
    Math.round(Number(timer.total) || 0),
    timer.running ? null : Math.round(Number(timer.remaining) || 0),
    timer.running ? null : Math.round(Number(timer.elapsed) || 0),
    Number(timer.workMin),
    Number(timer.breakMin),
    Number(timer.longBreakMin),
    Number(timer.timerMin),
    Number(timer.cycles),
    Number(timer.planPos),
    Boolean(timer.planDone),
  ]);
}

export function useRoom() {
  return useContext(RoomContext);
}

// Vive en el layout: mirar el huerto o las estadísticas no te saca de la sala.
export function RoomProvider({ children }) {
  const pathname = usePathname();
  const rememberedCode = useActiveRoomCode();
  const [session, setSession] = useState(null);
  const routeCode = cleanRoomCode(pathname.match(/^\/room\/([^/]+)/)?.[1]);
  const code = pathname.startsWith("/overlay") ? "" : routeCode || rememberedCode;

  return (
    <RoomContext.Provider value={session?.code === code ? session : null}>
      {children}
      {code && <RoomSession key={code} code={code} onChange={setSession} />}
    </RoomContext.Provider>
  );
}

// No pinta nada: mantiene la conexión con una sala y publica su estado.
function RoomSession({ code, onChange }) {
  const timer = useTimer();
  const { showToast } = useToast();
  const [user, setUser] = useState(null);
  const [room, setRoom] = useState(null);
  const [members, setMembers] = useState([]);
  const [membersLoaded, setMembersLoaded] = useState(false);
  const [presenceNow, setPresenceNow] = useState(() => Date.now());
  const [status, setStatus] = useState(hasFirebase ? "connecting" : "setup");
  const [error, setError] = useState("");
  const hydratedRef = useRef(false);
  const remoteTimerSignatureRef = useRef("");
  const profileReady = timer.nameLoaded && Boolean(timer.name.trim());

  useEffect(() => {
    if (!hasFirebase || !profileReady) return;

    let active = true;
    let connectedUser = null;
    let unsubscribeRoom = () => {};
    let unsubscribeMembers = () => {};

    setStatus("connecting");
    setError("");

    joinRoom({ code, name: timer.name, tasks: timer.tasks })
      .then((joined) => {
        if (!active) return;
        connectedUser = joined.user;
        setUser(joined.user);

        unsubscribeRoom = subscribeToRoom(
          code,
          (nextRoom) => {
            if (!active) return;
            if (!nextRoom) {
              setStatus("missing");
              setError("Esta sala ya no existe o el enlace no es válido.");
              return;
            }

            if (
              nextRoom.expiresAt &&
              Number(nextRoom.expiresAt) <= Date.now()
            ) {
              setRoom(nextRoom);
              setStatus("expired");
              setError("Esta sala ha caducado después de siete días sin actividad.");
              return;
            }

            setRoom(nextRoom);
            const updatedByMe = nextRoom.timerUpdatedBy === joined.user.uid;
            if (nextRoom.timer && (!hydratedRef.current || !updatedByMe)) {
              remoteTimerSignatureRef.current = timerSignature(nextRoom.timer);
              timer.syncSharedState(nextRoom.timer, {
                joining: !hydratedRef.current,
              });
            }
            hydratedRef.current = true;
            setStatus("ready");
          },
          () => {
            if (!active) return;
            setStatus("error");
            setError("No se pudo mantener la conexión con la sala.");
          },
        );

        unsubscribeMembers = subscribeToMembers(
          code,
          (nextMembers) => {
            if (!active) return;
            setMembers(nextMembers);
            setMembersLoaded(true);
          },
          () => active && setError("No se pudieron cargar los participantes."),
        );
      })
      .catch((joinError) => {
        if (!active) return;
        setStatus(
          joinError.code === "ROOM_NOT_FOUND"
            ? "missing"
            : joinError.code === "ROOM_EXPIRED"
              ? "expired"
              : "error",
        );
        setError(joinError.message || "No se pudo entrar en la sala.");
      });

    return () => {
      active = false;
      unsubscribeRoom();
      unsubscribeMembers();
      if (connectedUser) {
        removeRoomMember({ code, user: connectedUser }).catch(() => {});
      }
    };
    // La conexión se establece una sola vez por código y perfil cargado.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, profileReady]);

  useEffect(() => {
    if (!user || status !== "ready") return;
    const timeout = window.setTimeout(() => {
      syncRoomMember({
        code,
        user,
        name: timer.name,
        tasks: timer.tasks,
      }).catch(() => setError("No se pudo actualizar tu lista en la sala."));
    }, 180);
    return () => window.clearTimeout(timeout);
  }, [code, user, status, timer.name, timer.tasks]);

  useEffect(() => {
    if (!user || status !== "ready") return;
    return startTicker(() => {
      syncRoomMember({
        code,
        user,
        name: timer.name,
        tasks: timer.tasks,
      }).catch(() => {});
    }, 10000);
  }, [code, user, status, timer.name, timer.tasks]);

  useEffect(() => {
    const interval = window.setInterval(() => setPresenceNow(Date.now()), 5000);
    return () => window.clearInterval(interval);
  }, []);

  useEffect(() => {
    if (!user || status !== "ready") return;
    const handlePageHide = () => {
      removeRoomMember({ code, user }).catch(() => {});
    };
    window.addEventListener("pagehide", handlePageHide);
    return () => window.removeEventListener("pagehide", handlePageHide);
  }, [code, user, status]);

  const activeMembers = useMemo(
    () => activeMembersOf(members, presenceNow),
    [members, presenceNow],
  );

  // Avisar cuando alguien entra o sale. La primera lista que llega es la
  // situación de partida: no se avisa de quien ya estaba.
  const presenceBaselineRef = useRef(null);
  useEffect(() => {
    if (status !== "ready" || !user || !membersLoaded) return;
    const current = new Map(
      activeMembers
        .filter((member) => (member.uid || member.id) !== user.uid)
        .map((member) => [member.uid || member.id, member.name || "Alguien"]),
    );
    const previous = presenceBaselineRef.current;
    presenceBaselineRef.current = current;
    if (!previous) return;

    for (const [uid, memberName] of current) {
      if (!previous.has(uid)) {
        showToast({
          title: `${memberName} se ha unido`,
          body: "Ya estáis concentrándoos juntos en la sala.",
          tone: "join",
        });
      }
    }
    for (const [uid, memberName] of previous) {
      if (!current.has(uid)) {
        showToast({
          title: `${memberName} ha salido de la sala`,
          tone: "leave",
          notifySystem: false,
        });
      }
    }
  }, [activeMembers, status, user, membersLoaded, showToast]);

  // Recordar la sala en "Tus salas" para volver sin código.
  useEffect(() => {
    if (status !== "ready") return;
    rememberRecentRoom({ code, title: room?.title });
  }, [code, status, room?.title]);

  const isHost = Boolean(room && user && room.hostId === user.uid);

  useEffect(() => {
    if (status === "ready") {
      rememberActiveRoom(code);
    } else if (["setup", "missing", "expired"].includes(status)) {
      forgetActiveRoom(code);
    }
  }, [code, status]);

  useEffect(() => {
    if (status !== "ready") return;
    timer.setSessionContext({ roomCode: code });
    return () => timer.setSessionContext(null);
  }, [code, status, timer.setSessionContext]);

  const pausedRemaining = timer.running ? null : Math.round(timer.remaining);
  const pausedElapsed = timer.running ? null : Math.round(timer.elapsed);

  useEffect(() => {
    if (!user || !hydratedRef.current || status !== "ready") return;

    const sharedTimer = sharedTimerSnapshot(timer);
    const nextSignature = timerSignature(sharedTimer);
    if (nextSignature === remoteTimerSignatureRef.current) return;

    const timeout = window.setTimeout(() => {
      remoteTimerSignatureRef.current = nextSignature;
      updateRoomTimer({
        code,
        updatedBy: user.uid,
        timer: sharedTimer,
      }).catch(() => {
        remoteTimerSignatureRef.current = "";
        setError("No se pudo sincronizar el temporizador.");
      });
    }, 120);

    return () => window.clearTimeout(timeout);
    // `remaining` y `elapsed` se leen al cambiar el estado estructural, no en
    // cada tick; con el reloj parado sí cuentan (p. ej. reiniciar en pausa).
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    code,
    user,
    status,
    pausedRemaining,
    pausedElapsed,
    timer.mode,
    timer.phase,
    timer.running,
    timer.total,
    timer.workMin,
    timer.breakMin,
    timer.longBreakMin,
    timer.timerMin,
    timer.cycles,
    timer.planPos,
    timer.planDone,
  ]);

  const leaveRoom = useCallback(async () => {
    try {
      if (user) await removeRoomMember({ code, user });
    } finally {
      forgetActiveRoom(code);
    }
  }, [code, user]);

  const closeRoom = useCallback(async () => {
    if (!isHost) return;
    await closeRoomData({ code });
    forgetActiveRoom(code);
    setStatus("missing");
  }, [code, isHost]);

  const updateSettings = useCallback(
    async (changes) => {
      if (!isHost) return;
      await updateRoomSettings({ code, ...changes });
    },
    [code, isHost],
  );

  const copyInvite = useCallback(async () => {
    const url = `${window.location.origin}/room/${code}`;
    await navigator.clipboard.writeText(url);
    return url;
  }, [code]);

  const value = useMemo(
    () => ({
      code,
      room,
      members: activeMembers,
      allMembers: members,
      user,
      status,
      error,
      isHost,
      isPublic: room?.visibility === "public",
      canControl: status === "ready" && Boolean(user),
      updateSettings,
      copyInvite,
      leaveRoom,
      closeRoom,
    }),
    [
      code,
      room,
      activeMembers,
      members,
      user,
      status,
      error,
      isHost,
      updateSettings,
      copyInvite,
      leaveRoom,
      closeRoom,
    ],
  );

  useEffect(() => {
    onChange(value);
  }, [onChange, value]);

  return null;
}
