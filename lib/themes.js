// Los colores de cada tema están al principio de app/globals.css.
export const THEMES = [
  ["caja", "Caja"],
  ["invernadero", "Invernadero"],
  ["noche", "Noche"],
  ["amarillo", "Amarillo"],
];
export const DEFAULT_THEME = "caja";
export const THEME_KEY = "shared-pomodoro-theme";

// Va en el <head> para que la página salga ya con su tema, sin destello.
// `?tema=` manda sobre lo guardado: OBS no comparte los datos del navegador.
export const THEME_SCRIPT = `try{var t=new URLSearchParams(location.search).get("tema")||localStorage.getItem("${THEME_KEY}");if(${JSON.stringify(THEMES.map(([id]) => id))}.includes(t))document.documentElement.dataset.paleta=t}catch(e){}`;
