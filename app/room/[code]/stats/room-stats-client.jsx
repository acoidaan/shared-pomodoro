"use client";

import Gate from "../../../gate";
import { StatsDashboard } from "../../../stats/page";
import { useTimer } from "../../../timer-context";
import { RoomGate } from "../room-client";

export default function RoomStatsClient({ code }) {
  const { name, nameLoaded } = useTimer();
  if (nameLoaded && !name.trim()) {
    return (
      <Gate title="Entra primero en la sala" href={`/room/${code}`} action="Ir a la sala">
        Hace falta tu nombre para enseñarte el historial del grupo.
      </Gate>
    );
  }
  return (
    <RoomGate>
      <StatsDashboard roomCode={code} />
    </RoomGate>
  );
}
