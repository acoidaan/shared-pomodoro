"use client";

import { useEffect, useState } from "react";
import { DEFAULT_THEME, THEME_KEY, THEMES } from "../lib/themes";
import Icon from "./icons";
import { Tomato } from "./tomato";

export default function ThemePicker() {
  const [theme, setTheme] = useState(DEFAULT_THEME);
  useEffect(() => setTheme(document.documentElement.dataset.paleta), []);

  const choose = (id) => {
    setTheme(id);
    try {
      localStorage.setItem(THEME_KEY, id);
    } catch {
      // sin almacenamiento, el tema dura lo que la pestaña
    }
    const apply = () => {
      document.documentElement.dataset.paleta = id;
    };
    if (
      document.startViewTransition &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      document.startViewTransition(apply);
    } else {
      apply();
    }
  };

  return (
    <>
      <button
        type="button"
        className="icon-button theme-button"
        popoverTarget="temas"
        aria-label="Elegir tema"
        title="Elegir tema"
      >
        <Icon name="palette" />
      </button>
      <fieldset id="temas" popover="auto" className="themes">
        <legend>Tu tema</legend>
        {THEMES.map(([id, label]) => (
          <label key={id} data-paleta={id}>
            <input
              type="radio"
              name="tema"
              value={id}
              checked={theme === id}
              onChange={() => choose(id)}
            />
            <Tomato ripe={0.7} />
            {label}
          </label>
        ))}
        <p>Solo cambia en este navegador</p>
      </fieldset>
    </>
  );
}
