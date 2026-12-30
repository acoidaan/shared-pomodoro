"use client";

import { avatarColor } from "../lib/avatar";
import Icon from "./icons";
import { useRoom } from "./room-context";
import { Sticker } from "./tomato";

export default function FriendsPanel() {
  const roomSession = useRoom();
  if (!roomSession) return null;

  const myId = roomSession.user?.uid;
  const members = [...roomSession.members].sort((a, b) => {
    if ((a.uid || a.id) === myId) return -1;
    if ((b.uid || b.id) === myId) return 1;
    return (a.name || "").localeCompare(b.name || "");
  });

  return (
    <ul className="people">
      {members.map((member) => {
        const id = member.uid || member.id;
        const memberName = member.name || "Invitado";
        const tasks = Array.isArray(member.tasks) ? member.tasks : [];
        return (
          <li key={id}>
            <Sticker name={memberName} color={member.color || avatarColor(memberName)} />
            <div>
              <strong>
                {memberName}
                {id === myId && <small>Tú</small>}
              </strong>
              {tasks.length > 0 ? (
                <ul className="people-tasks">
                  {tasks.map((task) => (
                    <li key={task.id} className={task.done ? "done" : ""}>
                      {task.done && <Icon name="check" />}
                      {task.text}
                    </li>
                  ))}
                </ul>
              ) : (
                <p>Sin tareas apuntadas</p>
              )}
            </div>
          </li>
        );
      })}
      {members.length === 1 && (
        <li className="people-empty">
          <span className="sticker sticker-blank" aria-hidden="true" />
          <p>Aquí se pegará quien entre. Manda la invitación y empezáis a la vez.</p>
        </li>
      )}
    </ul>
  );
}
