"use client";

import Link from "next/link";
import Icon from "./icons";
import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

const ToastContext = createContext(null);
const TOAST_DURATION_MS = 7000;
const MAX_TOASTS = 4;

// Avisos pequeños en pantalla. Si la pestaña está en segundo plano y hay
// permiso, también se manda una notificación del sistema.
export function useToast() {
  return useContext(ToastContext) || { showToast: () => {} };
}

function systemNotify(title, body) {
  if (typeof Notification === "undefined") return;
  if (Notification.permission !== "granted") return;
  if (document.visibilityState === "visible") return;
  try {
    new Notification(title, { body, tag: `${title}:${body}` });
  } catch {
    // algunos navegadores móviles solo permiten notificar desde un service worker
  }
}

export function ToastProvider({ children }) {
  const [toasts, setToasts] = useState([]);
  const timeoutsRef = useRef(new Map());

  const dismiss = useCallback((id) => {
    setToasts((current) => current.filter((toast) => toast.id !== id));
    window.clearTimeout(timeoutsRef.current.get(id));
    timeoutsRef.current.delete(id);
  }, []);

  const showToast = useCallback(
    ({ title, body = "", tone = "info", action = null, notifySystem = true }) => {
      const id = `${Date.now()}-${Math.random()}`;
      setToasts((current) =>
        [...current, { id, title, body, tone, action }].slice(-MAX_TOASTS),
      );
      timeoutsRef.current.set(
        id,
        window.setTimeout(() => dismiss(id), TOAST_DURATION_MS),
      );
      if (notifySystem) systemNotify(title, body);
    },
    [dismiss],
  );

  useEffect(() => {
    const timeouts = timeoutsRef.current;
    return () => timeouts.forEach((timeout) => window.clearTimeout(timeout));
  }, []);

  const value = useMemo(() => ({ showToast }), [showToast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toast-stack" role="status" aria-live="polite">
        {toasts.map((toast) => (
          <div key={toast.id} className={`toast toast-${toast.tone}`}>
            <div className="toast-text">
              <strong>{toast.title}</strong>
              {toast.body && <span>{toast.body}</span>}
            </div>
            {toast.action?.onClick && (
              <button
                type="button"
                className="btn toast-action"
                onClick={() => {
                  toast.action.onClick();
                  dismiss(toast.id);
                }}
              >
                {toast.action.label}
              </button>
            )}
            {toast.action?.href && (
              <Link
                href={toast.action.href}
                className="btn toast-action"
                onClick={() => dismiss(toast.id)}
              >
                {toast.action.label}
              </Link>
            )}
            <button
              type="button"
              className="icon-button"
              aria-label="Cerrar aviso"
              onClick={() => dismiss(toast.id)}
            >
              <Icon name="close" />
            </button>
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
