"use client";

import { useState } from "react";
import { avatarColor } from "../lib/avatar";
import Icon from "./icons";
import { useRoom } from "./room-context";
import { MAX_TASKS, useTimer } from "./timer-context";
import { useToast } from "./toast-context";

export default function FocusTasks() {
  const { name, tasks, addTask, editTask, toggleTask, removeTasks } = useTimer();
  const { showToast } = useToast();
  const roomSession = useRoom();
  const [draft, setDraft] = useState("");
  const [editing, setEditing] = useState(null);
  const done = tasks.filter((task) => task.done);
  const full = tasks.length >= MAX_TASKS;

  const submit = (event) => {
    event.preventDefault();
    if (!draft.trim() || full) return;
    addTask(draft);
    setDraft("");
  };

  const remove = (removed) => {
    const undo = removeTasks(removed.map((task) => task.id));
    showToast({
      title:
        removed.length === 1
          ? `«${removed[0].text}» eliminada`
          : `${removed.length} tareas eliminadas`,
      notifySystem: false,
      action: { label: "Deshacer", onClick: undo },
    });
  };

  const saveEdit = () => {
    if (editing) editTask(editing.id, editing.text);
    setEditing(null);
  };

  return (
    <section
      className="panel focus-list"
      style={{ "--sticker": avatarColor(name || "Usuario") }}
    >
      <div className="panel-head">
        <h2>Mis tareas</h2>
        {tasks.length > 0 && (
          <span className="count">
            {done.length} de {tasks.length}
          </span>
        )}
      </div>

      <form className="inline-form" onSubmit={submit}>
        <input
          type="text"
          value={draft}
          maxLength={100}
          disabled={full}
          placeholder={full ? `Lista llena (${MAX_TASKS})` : "Añadir una tarea"}
          aria-label="Nueva tarea"
          onChange={(event) => setDraft(event.target.value)}
        />
        <button type="submit" className="btn" disabled={!draft.trim() || full}>
          Añadir
        </button>
      </form>

      {tasks.length > 0 ? (
        <ul className="task-list">
          {tasks.map((task) => (
            <li key={task.id} className={task.done ? "done" : ""}>
              <button
                type="button"
                className="task-check"
                role="checkbox"
                aria-checked={task.done}
                aria-label={task.text}
                onClick={() => toggleTask(task.id)}
              >
                <Icon name="check" />
              </button>
              {editing?.id === task.id ? (
                <input
                  autoFocus
                  value={editing.text}
                  maxLength={100}
                  aria-label={`Editar ${task.text}`}
                  onChange={(event) => setEditing({ id: task.id, text: event.target.value })}
                  onBlur={saveEdit}
                  onKeyDown={(event) => {
                    if (event.key === "Enter") saveEdit();
                    if (event.key === "Escape") setEditing(null);
                  }}
                />
              ) : (
                <span className="task-text">{task.text}</span>
              )}
              <button
                type="button"
                className="icon-button"
                aria-label={`Editar ${task.text}`}
                onClick={() => setEditing({ id: task.id, text: task.text })}
              >
                <Icon name="pencil" />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label={`Eliminar ${task.text}`}
                onClick={() => remove([task])}
              >
                <Icon name="close" />
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <p className="empty">Apunta entre una y tres cosas para este rato</p>
      )}

      <p className="panel-foot">
        {roomSession
          ? "La sala ve esta lista en directo"
          : "Se guarda en este navegador y se comparte al entrar en una sala"}
        {done.length > 0 && (
          <button type="button" className="link-button" onClick={() => remove(done)}>
            Quitar hechas
          </button>
        )}
      </p>
    </section>
  );
}
