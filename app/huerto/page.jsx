"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import { loadSessions } from "../../lib/sessions";
import { avatarColor } from "../../lib/avatar";
import { formatMinutes } from "../../lib/format";
import { Sticker, Tomato } from "../tomato";

const MIN_PER_TOMATO = 60;
const MAX_TOMATOES_SHOWN = 120;
const HEATMAP_WEEKS = 26;
const SEASON_WEEKS = 12;
const WEEK_HEIGHT = 128;
const MONTHS = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

// Sesiones de ejemplo con fechas para enseñar cómo se verá el huerto lleno
// (añade ?demo a la URL). Pseudo-aleatorio determinista: siempre igual.
function demoSessions() {
  const out = [];
  const users = [
    ["Acoid", 0.5],
    ["Marta", 0.35],
    ["Dani", 0.22],
  ];
  const today = new Date();
  for (let i = 0; i < HEATMAP_WEEKS * 7; i++) {
    const d = new Date(today);
    d.setDate(today.getDate() - i);
    users.forEach(([name, p], ui) => {
      const r = Math.abs(Math.sin(i * 12.9898 + ui * 78.233) * 43758.5453) % 1;
      if (r < p) {
        out.push({
          name,
          minutes: 25 * (1 + Math.floor((r / p) * 4)),
          completed_at: d.toISOString(),
        });
      }
    });
  }
  return out;
}

function dateKey(d) {
  return `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}`;
}

function heatLevel(min) {
  if (!min) return 0;
  if (min < 30) return 1;
  if (min < 60) return 2;
  if (min < 120) return 3;
  return 4;
}

// Cuadrícula estilo GitHub: columnas = semanas (lunes arriba), últimas 26 semanas
function Heatmap({ minutesByDay }) {
  const scrollRef = useRef(null);

  useEffect(() => {
    // Mostrar las semanas más recientes si no cabe entero (móvil)
    const el = scrollRef.current;
    if (el) el.scrollLeft = el.scrollWidth;
  }, []);

  const weeks = useMemo(() => {
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const dow = (today.getDay() + 6) % 7; // 0 = lunes
    const start = new Date(today);
    start.setDate(today.getDate() - dow - (HEATMAP_WEEKS - 1) * 7);
    const out = [];
    for (let w = 0; w < HEATMAP_WEEKS; w++) {
      const days = [];
      for (let d = 0; d < 7; d++) {
        const date = new Date(start);
        date.setDate(start.getDate() + w * 7 + d);
        days.push({
          date,
          future: date > today,
          minutes: minutesByDay.get(dateKey(date)) || 0,
        });
      }
      out.push(days);
    }
    return out;
  }, [minutesByDay]);

  return (
    <div className="heatmap-scroll" ref={scrollRef}>
      <div className="heatmap-inner">
        <div className="hm-months">
          {weeks.map((week, i) => {
            const m = week[0].date.getMonth();
            const prev = i > 0 ? weeks[i - 1][0].date.getMonth() : null;
            return (
              <span className="hm-month" key={i}>
                {m !== prev ? MONTHS[m] : ""}
              </span>
            );
          })}
        </div>
        <div className="heatmap">
          <div className="hm-col hm-daylabels">
            {["L", "", "X", "", "V", "", ""].map((d, i) => (
              <span className="hm-daylabel" key={i}>
                {d}
              </span>
            ))}
          </div>
          {weeks.map((week, w) => (
            <div className="hm-col" key={w}>
              {week.map((day, d) => (
                <span
                  key={d}
                  className={`hm-cell hm-${day.future ? "future" : heatLevel(day.minutes)}`}
                  title={
                    day.future
                      ? undefined
                      : `${day.date.toLocaleDateString("es-ES", { day: "numeric", month: "short" })} · ${
                          day.minutes ? formatMinutes(day.minutes) : "sin actividad"
                        }`
                  }
                />
              ))}
            </div>
          ))}
        </div>
        <div className="hm-legend">
          <span>Menos</span>
          {[0, 1, 2, 3, 4].map((l) => (
            <span className={`hm-cell hm-${l}`} key={l} />
          ))}
          <span>Más</span>
        </div>
      </div>
    </div>
  );
}

function mondayOf(date) {
  const monday = new Date(date);
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return monday;
}

// La mata del grupo: crece semana a semana mientras se hace scroll.
function Season({ sessions }) {
  const weeks = useMemo(() => {
    const byWeek = new Map();
    for (const session of sessions) {
      const key = dateKey(mondayOf(new Date(session.completed_at)));
      if (!byWeek.has(key)) byWeek.set(key, { minutes: 0, people: new Map() });
      const week = byWeek.get(key);
      const minutes = Number(session.minutes) || 0;
      const name = session.name || "Anónimo";
      week.minutes += minutes;
      week.people.set(name, (week.people.get(name) || 0) + minutes);
    }
    const list = Array.from({ length: SEASON_WEEKS }, (_, index) => {
      const monday = mondayOf(new Date());
      monday.setDate(monday.getDate() - (SEASON_WEEKS - 1 - index) * 7);
      const week = byWeek.get(dateKey(monday));
      return {
        monday,
        minutes: week?.minutes || 0,
        people: [...(week?.people || [])].sort((a, b) => b[1] - a[1]),
      };
    });
    return list.slice(Math.max(0, list.findIndex((week) => week.minutes > 0)));
  }, [sessions]);

  const height = weeks.length * WEEK_HEIGHT;
  const stem = weeks.reduce((path, _, index) => {
    const y = index * WEEK_HEIGHT;
    const x = index % 2 ? 26 : 54;
    const nextX = index % 2 ? 54 : 26;
    return `${path}C${x} ${y + 50} ${nextX} ${y + 78} ${nextX} ${y + WEEK_HEIGHT}`;
  }, "M54 0");

  return (
    <section className="block season">
      <div className="panel-head">
        <h2>Cómo ha crecido la mata</h2>
      </div>
      <div className="season-body">
        <svg className="season-stem" width="80" height={height} viewBox={`0 0 80 ${height}`} aria-hidden="true">
          <path className="season-ghost" d={stem} />
          <path className="season-path" pathLength="1" d={stem} />
        </svg>
        <ol>
          {weeks.map((week) => {
            const tomatoes = Math.floor(week.minutes / MIN_PER_TOMATO);
            return (
              <li key={week.monday.getTime()} style={{ height: WEEK_HEIGHT }}>
                <div className="season-week">
                  <strong>{week.minutes ? formatMinutes(week.minutes) : "Barbecho"}</strong>
                  <span>
                    Semana del{" "}
                    {week.monday.toLocaleDateString("es-ES", { day: "numeric", month: "long" })}
                  </span>
                </div>
                <div className="season-truss">
                  {Array.from({ length: Math.min(tomatoes, 14) }, (_, index) => (
                    <Tomato key={index} />
                  ))}
                  {tomatoes > 14 && <span>+{tomatoes - 14}</span>}
                </div>
                <div className="season-people">
                  {week.people.slice(0, 5).map(([name, minutes]) => (
                    <Sticker
                      key={name}
                      name={name}
                      title={`${name}: ${formatMinutes(minutes)}`}
                      color={avatarColor(name)}
                    />
                  ))}
                </div>
              </li>
            );
          })}
        </ol>
      </div>
    </section>
  );
}

export default function GardenPage() {
  const [sessions, setSessions] = useState(null);
  const [error, setError] = useState("");
  const [myName, setMyName] = useState("");

  useEffect(() => {
    setMyName(localStorage.getItem("pomodoro-amigos-name") || "");
    if (new URLSearchParams(window.location.search).has("demo")) {
      setSessions(demoSessions());
      return;
    }
    loadSessions()
      .then(setSessions)
      .catch(() =>
        setError(
          "No se pudo cargar el huerto. Revisa la conexión con Firebase.",
        ),
      );
  }, []);

  const gardens = useMemo(() => {
    if (!sessions) return null;
    const byUser = new Map();
    for (const s of sessions) {
      const key = s.name || "Anónimo";
      if (!byUser.has(key)) {
        byUser.set(key, { minutes: 0, byDay: new Map() });
      }
      const u = byUser.get(key);
      const min = Number(s.minutes) || 0;
      u.minutes += min;
      if (s.completed_at) {
        const k = dateKey(new Date(s.completed_at));
        u.byDay.set(k, (u.byDay.get(k) || 0) + min);
      }
    }
    const list = [...byUser.entries()].map(([name, u]) => ({
      name,
      minutes: u.minutes,
      byDay: u.byDay,
      tomatoes: Math.floor(u.minutes / MIN_PER_TOMATO),
      rest: u.minutes % MIN_PER_TOMATO,
    }));
    list.sort((a, b) => {
      if (a.name === myName) return -1;
      if (b.name === myName) return 1;
      return b.minutes - a.minutes;
    });
    return list;
  }, [sessions, myName]);

  const groupTomatoes = gardens
    ? gardens.reduce((acc, g) => acc + g.tomatoes, 0)
    : 0;
  const groupMinutes = gardens
    ? gardens.reduce((acc, g) => acc + g.minutes, 0)
    : 0;

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>
            {gardens?.length
              ? `${groupTomatoes} ${groupTomatoes === 1 ? "tomate" : "tomates"}`
              : "Huerto"}
          </h1>
          <p>
            {gardens?.length
              ? `es la cosecha del grupo: ${formatMinutes(groupMinutes)} de concentración, a uno por hora`
              : "Cada hora de concentración da un tomate"}
          </p>
        </div>
      </header>

      {error && <p className="error-note" role="alert">{error}</p>}
      {!gardens && !error && <p className="empty">Regando</p>}

      {gardens && gardens.length === 0 && (
        <div className="panel empty-state">
          <Tomato ripe={0} size={0.4} />
          <h2>Aún no hay nada plantado</h2>
          <p>Con tu primera sesión empieza a crecer el primer tomate.</p>
          <Link href="/" className="btn btn-primary">Ir al reloj</Link>
        </div>
      )}

      {gardens && gardens.length > 0 && (
        <>
          <div className="gardens">
            {gardens.map((g) => {
              const shown = Math.min(g.tomatoes, MAX_TOMATOES_SHOWN);
              const growing = g.rest / MIN_PER_TOMATO;
              return (
                <article className="panel garden" key={g.name}>
                  <div className="garden-head">
                    <Sticker name={g.name} color={avatarColor(g.name)} />
                    <h2>
                      {g.name}
                      {g.name === myName && <small>Tú</small>}
                    </h2>
                    <span className="count">{formatMinutes(g.minutes)}</span>
                  </div>
                  <div className="garden-plot">
                    {Array.from({ length: shown }, (_, i) => (
                      <Tomato key={i} style={{ "--i": i % 24 }} />
                    ))}
                    {g.tomatoes > MAX_TOMATOES_SHOWN && (
                      <span>+{g.tomatoes - MAX_TOMATOES_SHOWN}</span>
                    )}
                    <Tomato
                      className="growing"
                      ripe={growing}
                      size={0.4 + growing * 0.6}
                      title={`${g.rest} de ${MIN_PER_TOMATO} min`}
                    />
                  </div>
                  <p className="garden-next">
                    {g.tomatoes} {g.tomatoes === 1 ? "tomate" : "tomates"}, y al siguiente le
                    faltan {MIN_PER_TOMATO - g.rest} min
                  </p>
                  <Heatmap minutesByDay={g.byDay} />
                </article>
              );
            })}
          </div>
          <Season sessions={sessions} />
        </>
      )}
    </div>
  );
}
