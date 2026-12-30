"use client";

import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import { avatarColor } from "../../lib/avatar";
import { useActiveRoomCode } from "../../lib/activeRoom";
import { hasFirebase } from "../../lib/firebaseClient";
import { formatMinutes } from "../../lib/format";
import { loadSessions } from "../../lib/sessions";
import { useTimer } from "../timer-context";
import { Sticker, Tomato } from "../tomato";

function sessionLabel(session) {
  if (session.mode === "stopwatch") return "Cronómetro";
  if (session.mode === "timer") {
    return session.partial ? "Temporizador (parcial)" : "Temporizador";
  }
  return session.partial ? "Pomodoro (parcial)" : "Pomodoro";
}

function dayKey(date) {
  return `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;
}

function timeAgo(date) {
  const diffMs = Date.now() - date.getTime();
  const mins = Math.floor(diffMs / 60000);
  if (mins < 1) return "ahora mismo";
  if (mins < 60) return `hace ${mins} min`;
  const hours = Math.floor(mins / 60);
  if (hours < 24) return `hace ${hours} h`;
  const days = Math.floor(hours / 24);
  if (days === 1) return "ayer";
  if (days < 7) return `hace ${days} días`;
  return date.toLocaleDateString("es-ES", { day: "numeric", month: "short" });
}

function calculateStreak(minutesByDay) {
  const cursor = new Date();
  cursor.setHours(0, 0, 0, 0);
  if (!minutesByDay.get(dayKey(cursor))) cursor.setDate(cursor.getDate() - 1);

  let streak = 0;
  while (minutesByDay.get(dayKey(cursor))) {
    streak += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return streak;
}

export function StatsDashboard({ roomCode = null }) {
  const { name } = useTimer();
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState("");
  const activeRoomCode = useActiveRoomCode();
  const isRoom = Boolean(roomCode);
  const tabRoom = roomCode || activeRoomCode;

  useEffect(() => {
    setSessions(null);
    setError("");
    loadSessions({ roomCode })
      .then(setSessions)
      .catch(() =>
        setError(
          isRoom
            ? "No se pudo cargar el historial de la sala."
            : "No se pudieron cargar tus estadísticas. Revisa la conexión con Firebase.",
        ),
      );
  }, [roomCode, isRoom]);

  const stats = useMemo(() => {
    if (!sessions) return null;

    const now = new Date();
    const today = dayKey(now);
    const minutesByDay = new Map();
    const byUser = new Map();
    let totalMinutes = 0;
    let pomodoros = 0;

    for (const session of sessions) {
      const date = new Date(session.completed_at);
      const minutes = Number(session.minutes) || 0;
      const key = dayKey(date);
      const name = session.name || "Invitado";
      totalMinutes += minutes;
      minutesByDay.set(key, (minutesByDay.get(key) || 0) + minutes);
      // Un pomodoro guardado a medias suma minutos, pero no cuenta como completo.
      if (session.mode === "pomodoro" && !session.partial) pomodoros += 1;

      if (!byUser.has(name)) {
        byUser.set(name, { name, minutes: 0, week: 0, sessions: 0 });
      }
      const user = byUser.get(name);
      user.minutes += minutes;
      user.sessions += 1;
    }

    const lastSevenDays = Array.from({ length: 7 }, (_, index) => {
      const date = new Date(now);
      date.setHours(0, 0, 0, 0);
      date.setDate(date.getDate() - (6 - index));
      return {
        key: dayKey(date),
        label: date
          .toLocaleDateString("es-ES", { weekday: "short" })
          .replace(".", ""),
        minutes: minutesByDay.get(dayKey(date)) || 0,
      };
    });
    const weekKeys = new Set(lastSevenDays.map((day) => day.key));
    for (const session of sessions) {
      if (weekKeys.has(dayKey(new Date(session.completed_at)))) {
        const user = byUser.get(session.name || "Invitado");
        user.week += Number(session.minutes) || 0;
      }
    }

    const weekMinutes = lastSevenDays.reduce((sum, day) => sum + day.minutes, 0);
    const leaderboard = [...byUser.values()].sort(
      (a, b) => b.week - a.week || b.minutes - a.minutes,
    );

    return {
      totalMinutes,
      todayMinutes: minutesByDay.get(today) || 0,
      weekMinutes,
      pomodoros,
      totalSessions: sessions.length,
      streak: calculateStreak(minutesByDay),
      leaderboard,
      maxUserWeek: Math.max(1, ...leaderboard.map((user) => user.week)),
      lastSevenDays,
      maxDay: Math.max(60, ...lastSevenDays.map((day) => day.minutes)),
      recent: sessions.slice(0, 12),
    };
  }, [sessions]);

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>
            {stats?.totalSessions ? formatMinutes(stats.weekMinutes) : "Estadísticas"}
          </h1>
          <p>
            {stats?.totalSessions
              ? `de concentración en los últimos siete días, ${isRoom ? `en la sala ${roomCode}` : "entre todo el grupo"}`
              : isRoom
                ? `Lo que habéis hecho juntos en la sala ${roomCode}`
                : "El tiempo de concentración de todo el grupo"}
          </p>
        </div>
        {tabRoom && (
          <nav className="mode-switch on-page" aria-label="Qué estadísticas ver">
            <Link href={`/room/${tabRoom}/stats`} aria-current={isRoom ? "page" : undefined}>
              Esta sala
            </Link>
            <Link href="/stats" aria-current={isRoom ? undefined : "page"}>
              Todo el grupo
            </Link>
          </nav>
        )}
      </header>

      {error && <p className="error-note" role="alert">{error}</p>}
      {!sessions && !error && <p className="empty">Contando minutos</p>}

      {stats && stats.totalSessions === 0 && (
        <div className="panel empty-state">
          <Tomato ripe={0} />
          <h2>Todavía no hay sesiones</h2>
          <p>La primera que alguien complete o guarde aparecerá aquí.</p>
          <Link href={isRoom ? `/room/${roomCode}` : "/"} className="btn btn-primary">
            Ir al reloj
          </Link>
        </div>
      )}

      {stats && stats.totalSessions > 0 && (
        <>
          <dl className="facts">
            <div>
              <dt>Hoy</dt>
              <dd>{formatMinutes(stats.todayMinutes)}</dd>
            </div>
            <div>
              <dt>Días seguidos con actividad</dt>
              <dd>{stats.streak}</dd>
            </div>
            <div>
              <dt>Pomodoros completos</dt>
              <dd>{stats.pomodoros}</dd>
            </div>
            <div>
              <dt>Desde el principio</dt>
              <dd>{formatMinutes(stats.totalMinutes)}</dd>
            </div>
          </dl>

          <div className="stats-layout">
            <section className="panel">
              <div className="panel-head">
                <h2>Día a día</h2>
              </div>
              <ol className="week">
                {stats.lastSevenDays.map((day, index) => (
                  <li key={day.key} className={index === 6 ? "today" : ""} style={{ "--i": index }}>
                    <span className="week-value">
                      {day.minutes ? formatMinutes(day.minutes) : ""}
                    </span>
                    <span
                      className="week-bar"
                      style={{ "--h": day.minutes / stats.maxDay }}
                    />
                    <span className="week-label">{index === 6 ? "hoy" : day.label}</span>
                  </li>
                ))}
              </ol>
            </section>

            <section className="panel">
              <div className="panel-head">
                <h2>Quién ha puesto qué</h2>
                <span className="count">7 días</span>
              </div>
              <ol className="ranking">
                {stats.leaderboard.map((user, index) => (
                  <li key={user.name} style={{ "--i": Math.min(index, 6), "--sticker": avatarColor(user.name) }}>
                    <Sticker name={user.name} color={avatarColor(user.name)} />
                    <strong>
                      {user.name}
                      {user.name === name && <small>Tú</small>}
                    </strong>
                    <span>{formatMinutes(user.week)}</span>
                    <span className="ranking-bar">
                      <span style={{ "--w": user.week / stats.maxUserWeek }} />
                    </span>
                  </li>
                ))}
              </ol>
            </section>
          </div>

          <section className="block">
            <div className="panel-head">
              <h2>Últimas sesiones</h2>
            </div>
            <ul className="feed">
              {stats.recent.map((session, index) => (
                <li key={session.id ?? index}>
                  <Sticker name={session.name} color={avatarColor(session.name)} />
                  <strong>{session.name}</strong>
                  <span>{sessionLabel(session)}</span>
                  <span className="feed-room">
                    {!isRoom && session.roomCode && (
                      <span className="room-code">{session.roomCode}</span>
                    )}
                  </span>
                  <span className="feed-min">{formatMinutes(session.minutes)}</span>
                  <time dateTime={session.completed_at}>
                    {timeAgo(new Date(session.completed_at))}
                  </time>
                </li>
              ))}
            </ul>
          </section>
          {!hasFirebase && (
            <p className="empty">Guardado solo en este dispositivo</p>
          )}
        </>
      )}
    </div>
  );
}

export default function StatsPage() {
  return <StatsDashboard />;
}
