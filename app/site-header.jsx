"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { cleanRoomCode, useActiveRoomCode } from "../lib/activeRoom";
import Icon from "./icons";
import ThemePicker from "./theme-picker";
import { formatElapsed, formatTime, useTimer } from "./timer-context";
import { Tomato } from "./tomato";

export default function SiteHeader() {
  const pathname = usePathname();
  const rememberedRoomCode = useActiveRoomCode();
  const { running, remaining, total, elapsed, mode, phase, soundEnabled, setSoundEnabled } =
    useTimer();
  const roomCode =
    cleanRoomCode(pathname.match(/^\/room\/([^/]+)/)?.[1]) || rememberedRoomCode;
  const timerHref = roomCode ? `/room/${roomCode}` : "/";
  const onTimer = pathname === "/" || /^\/room\/[^/]+$/.test(pathname);
  const isBreak = mode === "pomodoro" && phase !== "work";
  const links = [
    { href: timerHref, label: "Reloj", active: onTimer },
    { href: "/salas", label: "Salas", active: pathname.startsWith("/salas") },
    { href: "/huerto", label: "Huerto", active: pathname.startsWith("/huerto") },
    {
      href: roomCode ? `/room/${roomCode}/stats` : "/stats",
      label: "Estadísticas",
      active: pathname.endsWith("/stats"),
    },
  ];

  return (
    <header className="site-header">
      <Link href={timerHref} className="logo" aria-label="Shared Pomodoro, ir al reloj">
        <Tomato />
        <span>shared pomodoro</span>
      </Link>
      <nav className="site-nav" aria-label="Navegación principal">
        {links.map((link) => (
          <Link
            key={link.label}
            href={link.href}
            className={link.active ? "active" : ""}
            aria-current={link.active ? "page" : undefined}
          >
            {link.label}
          </Link>
        ))}
      </nav>
      <div className="header-end">
        {running && !onTimer && (
          <Link href={timerHref} className="header-timer" title="Volver al reloj">
            <Tomato
              ripe={
                isBreak ? 0 : mode === "stopwatch" ? (elapsed % 3600) / 3600 : 1 - remaining / total
              }
            />
            {mode === "stopwatch" ? formatElapsed(elapsed) : formatTime(remaining)}
            <span>{isBreak ? "Descanso" : "Enfoque"}</span>
          </Link>
        )}
        <ThemePicker />
        <button
          type="button"
          className="icon-button"
          aria-pressed={!soundEnabled}
          aria-label={soundEnabled ? "Silenciar la campana" : "Activar la campana"}
          title={soundEnabled ? "Campana activada" : "Campana silenciada"}
          onClick={() => setSoundEnabled(!soundEnabled)}
        >
          <Icon name={soundEnabled ? "sound" : "muted"} />
        </button>
      </div>
    </header>
  );
}
