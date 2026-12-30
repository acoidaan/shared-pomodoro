"use client";

import Gate from "../../gate";
import TimerPage from "../../page";
import { useRoom } from "../../room-context";
import { useTimer } from "../../timer-context";

// La conexión vive en el layout (RoomProvider): aquí solo se pinta su estado.
export function RoomGate({ children }) {
  const room = useRoom();
  if (room?.status === "ready") return children;
  if (room?.status === "setup") {
    return (
      <Gate title="Las salas necesitan Firebase" href="/" action="Volver al reloj">
        Faltan las credenciales gratuitas de Firebase. El README explica cómo
        añadirlas.
      </Gate>
    );
  }
  if (["missing", "expired", "error"].includes(room?.status)) {
    return (
      <Gate title="No se puede entrar en esta sala" href="/salas" action="Ver tus salas">
        {room.error || "La sala no está disponible."}
      </Gate>
    );
  }
  return (
    <Gate title="Entrando en la sala" busy>
      Sincronizando el reloj y las tareas del grupo.
    </Gate>
  );
}

export default function RoomClient() {
  const { name, nameLoaded } = useTimer();
  if (nameLoaded && !name.trim()) return <TimerPage />;
  return (
    <RoomGate>
      <TimerPage />
    </RoomGate>
  );
}
