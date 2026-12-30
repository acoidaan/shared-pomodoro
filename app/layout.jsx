import { Bricolage_Grotesque, Instrument_Sans } from "next/font/google";
import "./globals.css";
import { DEFAULT_THEME, THEME_SCRIPT } from "../lib/themes";
import { RoomProvider } from "./room-context";
import { TimerProvider } from "./timer-context";
import { ToastProvider } from "./toast-context";
import SiteHeader from "./site-header";
import { RecentRoomsWatcher } from "./room-card";

const display = Bricolage_Grotesque({
  subsets: ["latin"],
  axes: ["wdth", "opsz"],
  variable: "--font-display",
});
const text = Instrument_Sans({ subsets: ["latin"], variable: "--font-text" });

export const metadata = {
  title: "Shared Pomodoro: estudiad a la vez",
  description:
    "Un reloj de pomodoro compartido: todos en la misma sala ven el mismo tiempo y las tareas de cada uno.",
};

export default function RootLayout({ children }) {
  return (
    <html
      lang="es"
      className={`${display.variable} ${text.variable}`}
      data-paleta={DEFAULT_THEME}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_SCRIPT }} />
      </head>
      <body>
        <ToastProvider>
          <TimerProvider>
            <RoomProvider>
              <SiteHeader />
              <main className="container">{children}</main>
              <RecentRoomsWatcher />
            </RoomProvider>
          </TimerProvider>
        </ToastProvider>
      </body>
    </html>
  );
}
