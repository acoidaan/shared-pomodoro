# Registro de cambios

Cambios notables del proyecto, del más reciente al más antiguo. Cada entrada
explica qué cambia para quien usa la app y, si hace falta, cómo funciona por
dentro.

## 2026-12-15 — El reloj sobrevive a recargas y atajo de teclado

### Añadido

- **Estado del reloj guardado en el navegador** (`localStorage`, clave
  `shared-pomodoro-timer-state`). Se recuerdan el modo, las duraciones
  elegidas, la fase, el progreso del plan, el tiempo restante o transcurrido y
  los pomodoros completados del día.
  - Si vuelves en menos de un minuto (una recarga, por ejemplo), el reloj
    sigue en marcha como si nada.
  - Si tardas más (has cerrado la pestaña), el reloj vuelve **en pausa justo
    donde lo dejaste**. Así no se cuenta como trabajado el tiempo que
    estuviste fuera. Pulsa «Continuar» o «Terminar y guardar».
  - Si una fase terminó mientras la pestaña seguía abierta en segundo plano,
    se completa al volver y se guarda la sesión de forma normal.
  - Dentro de una sala manda el estado compartido de Firestore: lo guardado en
    local se descarta en cuanto llega el de la sala.
- **Atajo de teclado**: la barra espaciadora empieza o pausa la sesión. Se
  ignora mientras escribes en un campo o si tienes un botón enfocado.

### Archivos

- `app/timer-context.jsx`: restauración y guardado del estado del reloj.
- `app/page.jsx`: atajo de teclado.
- `README.md`: nueva sección «Modos de reloj».

## 2026-12-15 — Guardar sesiones a medias y modo cronómetro

### Añadido

- **Botón «Terminar y guardar»**. Antes una sesión solo se guardaba si el
  contador llegaba a cero; si parabas a mitad, esos minutos se perdían. Ahora
  el botón aparece a partir de 1 minuto trabajado, guarda los minutos y deja
  el reloj listo para empezar de nuevo.
  - En pomodoro el plan no avanza, porque el bloque no se completó.
  - En una sala el botón se llama **«Guardar mi tiempo»**: guarda solo tus
    minutos y no para el reloj del resto. Si te quedas hasta el final del
    bloque, solo se guarda lo que faltaba, así que nada cuenta dos veces.
- **Modo Cronómetro**: cuenta hacia arriba sin límite y pasa a formato
  `h:mm:ss` a partir de una hora. Se sincroniza en las salas y se ve en el
  panel de participantes y en el overlay de OBS.
- **Avisos para no perder tiempo**: la app pide confirmación al reiniciar o
  cambiar de modo si hay minutos sin guardar, y el navegador avisa al cerrar
  la pestaña.

### Cambiado

- Las sesiones guardadas a medias llevan `partial: true`. Suman minutos, pero
  no cuentan como pomodoro completado. En el historial aparecen como
  «Pomodoro (parcial)» o «Temporizador (parcial)».
- Las sesiones de cronómetro se guardan con `mode: "stopwatch"` y aparecen
  como «Cronómetro», con un punto verde.
- El estado compartido de las salas incluye ahora `startedAt` y `elapsed`
  para el cronómetro. Su construcción está en `sharedTimerSnapshot()`, que
  antes estaba duplicada en dos sitios.

### Corregido

- En una sala, reiniciar el temporizador con el reloj en pausa no se
  propagaba al resto de participantes si la duración no cambiaba.
