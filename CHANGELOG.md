# Registro de cambios

Cambios notables del proyecto, del más reciente al más antiguo. Cada entrada
explica qué cambia para quien usa la app y, si hace falta, cómo funciona por
dentro.

## 2026-12-30 — Pantalla completa y tareas en las pegatinas

### Añadido

- Botón en la esquina del reloj, y tecla `F`, para verlo a pantalla completa: solo
  el tomate, el tiempo, la tarea y los botones. Se sale con `Esc` o con el mismo
  botón.
- Mientras el reloj está en marcha a pantalla completa, la pantalla no se apaga.
- **En qué está cada uno**: al pasar el ratón por una pegatina del tomate, o al
  tocarla en el móvil, salen el nombre y la tarea que tiene entre manos.
- En iPhone, donde el navegador no deja ocultar sus barras, el reloj ocupa toda
  la ventana.

## 2026-12-30 — El reloj es un tomate

Nueva estética en toda la app y repaso de lo que fallaba. No cambian ni los
datos guardados en el navegador ni los de Firebase, y no hace falta volver a
publicar las reglas.

### Añadido

- **El bloque actual es un tomate que madura** de abajo arriba. En los descansos
  crece uno verde. Cada persona de la sala lleva su pegatina de fruta pegada en
  él, y los bloques del plan cuelgan de una rama.
- **Animaciones**: al cargar, al terminar un bloque, al entrar alguien y al bajar
  por el Huerto, donde «Cómo ha crecido la mata» se dibuja con el scroll. Si el
  sistema pide menos movimiento, se quitan.
- **Cuatro temas**: Caja, Invernadero, Noche y Amarillo. Cada persona elige el
  suyo desde la cabecera y se recuerda en su navegador. La overlay de OBS lleva
  el tema en la dirección (`?tema=noche`).
- **+5 min** para alargar el bloque sin perder el punto.
- **Silenciar** la campana desde la cabecera, con el mismo ajuste que ya había.
  «Probar la campana» está debajo del reloj.
- **Ritmos** 25/5, 50/10 y 90/20 con un toque, y las duraciones se pueden
  escribir.
- **Hora de fin** del bloque y del plan, y la tarea actual junto al reloj.
- **Tareas**: se editan, y borrar se puede deshacer.
- **Salas**: el anfitrión puede cambiar el nombre. Quitar una sala de «Tus salas»
  se puede deshacer.
- **Estadísticas**: dentro de una sala, pestañas «Esta sala» y «Todo el grupo».
- Al reiniciar o cambiar de modo con minutos sin guardar, pregunta si guardarlos.

### Corregido

- La hora de fin se adelantaba sola con el reloj en marcha.
- Cambiar una duración en pausa borraba lo trabajado.
- En Android, la notificación daba un error y el descanso no empezaba.
- En una sala, quien iba un segundo por detrás perdía su sesión.
- Terminar un bloque mirando otra página no contaba para la sala, y cambiar de
  página te sacaba de ella y avisaba a los demás.
- Una sala con el reloj caducado se quedaba en 00:00.
- Llegar tarde a un bloque te apuntaba los minutos enteros.
- La tarea número 13 desaparecía sin avisar. Ahora el campo dice que hay 12.
- Un temporizador de más de 10 horas solo guardaba 10.
- Con la pestaña en segundo plano, el reloj iba a saltos y salías como
  desconectado.
- El recuento de hoy no volvía a cero a medianoche.
- Los fallos al copiar la invitación o cerrar la sala no se veían.

### Cómo funciona

- `lib/ticker.js` marca el paso desde un Web Worker, que el navegador no frena en
  segundo plano.
- `RoomProvider` vive en `app/layout.jsx`: la sala sigue abierta al cambiar de
  página.
- `app/globals.css` es una sola hoja, con los colores de cada tema al principio.
  La lista de temas está en `lib/themes.js`.
- `tests/fallos.mjs` comprueba los diez fallos principales contra los emuladores.

## 2026-12-27 — La alarma vuelve a sonar

### Arreglado

- **La alarma no sonaba** al terminar una fase en varios casos:
  - El navegador solo deja sonar audio después de interactuar con la página,
    y el audio solo se activaba al pulsar «Empezar». Si el reloj lo arrancaba
    otra persona de la sala, o volvía en marcha tras recargar, el navegador
    silenciaba la alarma. Ahora el sonido se activa con cualquier clic o tecla
    en la página.
  - Con la pestaña en segundo plano, Chrome ralentiza los temporizadores y la
    alarma podía llegar hasta un minuto tarde. Ahora se programa por
    adelantado en el reloj de audio del navegador, que no se ralentiza.
    Si se pausa, se reinicia o cambia el reloj de la sala, se reprograma.
    Si por lo que sea no llegó a sonar, suena al completar la fase.
- **Más audible**: la campana es más fuerte y repite la melodía dos veces.

### Añadido

- Ajuste **«Alarma al terminar cada fase»** en el panel de configuración, con
  botón **«Probar»**. La preferencia se guarda en el navegador.
- Aviso bajo el reloj cuando el navegador está silenciando la alarma de un
  reloj en marcha; con tocar la página se activa.

### Archivos

- `app/timer-context.jsx`, `app/page.jsx`, `app/globals.css`.

## 2026-12-25 — Abrir con una tarea ya puesta

### Añadido

- Un enlace como `/#tarea=Complejos&min=50&descanso=10` abre el pomodoro con la
  tarea en la lista y la duración elegida. Sirve para lanzar sesiones desde un
  plan de estudio. Si hay un reloj a medias o estás en una sala, solo se añade
  la tarea.

## 2026-12-19 — Pulido visual (unslop)

Pulido en toda la app para quitar los rasgos típicos de interfaz generada por
IA, sin cambiar la paleta, la tipografía serif de los titulares, la
distribución ni el anillo del reloj.

### Cambiado

- **Logo**: el tomate ya no lleva degradado, sombra de color ni brillo. Ahora
  es plano, en terracota, con su hoja.
- **Etiquetas**: las 17 etiquetas en MAYÚSCULAS con letras espaciadas
  («CONCENTRACIÓN», «PROGRESO DEL PLAN»…) pasan a texto normal.
- **Grosores de letra**: de 9 grosores distintos (500 a 900) a solo 500 y 600.
  La jerarquía la dan el tamaño y el color.
- **Color**: fuera las 21 manchas de color difuminado detrás de los bloques y
  del fondo, y las sombras de color de botones y logo. Los degradados entre
  dos tonos (botón principal, barras, logo) pasan a color sólido. Se mantienen
  los degradados dentro de un mismo neutro y el suelo del huerto.
- **Emoji**: el contador de la cabecera muestra una palabra («Enfoque»,
  «Descanso», «Temporizador», «Cronómetro») en vez de 🍅☕⏳⏱️. Fuera también
  los emoji de las notificaciones, del aviso de error del huerto y de los
  recuentos de tomates.
- **Textos**: sin exclamaciones en notificaciones ni estados vacíos, y sin
  punto final en los titulares. «Backend pendiente» pasa a «Salas sin
  conectar».
- **Relleno decorativo fuera**: los iconos «01/02/03» de las tarjetas de
  resumen, el «✦» del consejo de enfoque, el brillo detrás del anillo y el
  balanceo en bucle de las plantas.
- **Detalles**: `transition: all` pasa a propiedades concretas, y los
  espaciados más visibles (tarjetas de resumen, bloque de salas, tarjetas de
  sala) se ajustan a la cuadrícula de 4px.

### Sin cambiar, a propósito

- Los puntos que laten siguen donde indican algo en directo: el reloj en
  marcha o gente dentro de una sala.
- Las plantas y tomates del huerto son el contenido de esa página.
  Sugerencia para más adelante: dibujarlos en SVG con el mismo estilo plano
  que el logo.

### Archivos

- `app/globals.css`, `app/header-timer.jsx`, `app/page.jsx`,
  `app/timer-context.jsx`, `app/huerto/page.jsx`, `app/room-controls.jsx`,
  `app/salas/page.jsx`, `app/stats/page.jsx`, `app/room/[code]/room-client.jsx`,
  `app/room/[code]/stats/room-stats-client.jsx`.

## 2026-12-15 — «Tus salas» se rellena con tu historial

### Arreglado

- «Tus salas» salía vacía aunque ya hubieras usado salas, porque solo apuntaba
  las salas visitadas después de la actualización. Ahora, la primera vez que
  abres el inicio o «Salas», se añaden solas las salas donde ya guardaste
  sesiones: el historial guarda el código de la sala de cada sesión. Solo se
  añaden las que siguen existiendo y no han caducado. Funciona también sin
  las reglas nuevas publicadas.
- Mensajes más claros:
  - Si «Salas abiertas» falla por falta de permisos, se dice que faltan las
    reglas nuevas de Firestore y que mientras tanto se puede entrar con el
    código o el enlace.
  - Se explica que las salas creadas antes de esta función son privadas
    hasta que su creador pulse «Hacer abierta».

### Archivos

- `lib/roomDirectory.js` (`importRecentRoomsFromHistory`, `useImportRecentRooms`),
  `app/room-card.jsx`, `app/salas/page.jsx`.

## 2026-12-15 — Salas fáciles de encontrar y avisos de entrada

> **Acción necesaria:** publica las reglas nuevas de `firestore.rules`
> (`npx firebase-tools deploy --only firestore:rules`, o pegándolas en
> Firebase → Firestore → Reglas). Sin ellas todo lo demás funciona, pero no se
> pueden listar las «Salas abiertas» ni cambiar una sala entre abierta y privada.

### Añadido

- **Página «Salas»** (`/salas`, nuevo enlace en el menú):
  - **Tus salas**: todas las salas en las que has entrado quedan guardadas en
    el navegador (máximo 10). Cada una muestra en directo quién está dentro y
    qué hace el reloj (concentración, descanso, cronómetro…), con un botón
    «Unirme»/«Entrar». Se pueden quitar con la ×.
  - **Salas abiertas**: las salas que su creador marca como abiertas aparecen
    aquí para que cualquiera se una sin código ni invitación.
  - Formulario para crear sala con **nombre propio** y casilla «Sala abierta»,
    y para entrar con código.
- **Accesos rápidos en el inicio**: tus 3 salas más recientes, con quién está
  dentro, debajo del bloque «Crea una sala».
- **Avisos de entrada y salida**:
  - Dentro de una sala: «Luis se ha unido» / «Luis ha salido de la sala».
  - Fuera de ella, en cualquier página de la app: «Ana ha entrado en
    Biblioteca», con botón «Unirme». Vigila todas «Tus salas».
  - Si la pestaña está en segundo plano y hay permiso de notificaciones, el
    aviso de entrada llega también como notificación del sistema.
- **Sala abierta o privada**: el creador puede cambiarla desde la barra de la
  sala, que muestra una etiqueta «Abierta» o «Privada».
- **Compartir en el móvil**: en pantallas táctiles, «Copiar invitación» abre el
  menú de compartir del sistema (WhatsApp, Telegram…).
- **Emuladores de Firebase** para desarrollo: configuración en `firebase.json`
  y variable opcional `NEXT_PUBLIC_FIREBASE_EMULATOR_HOST` (ver README).

### Cambiado

- `firestore.rules`: se pueden listar las salas con `visibility == 'public'`.
  El creador puede cambiar `title` y `visibility`. Al crear una sala se
  validan el título (1–60 caracteres) y la visibilidad.
- Las salas nuevas guardan el campo `visibility` (`private` por defecto). Las
  salas antiguas, sin ese campo, se tratan como privadas.

### Limitaciones conocidas

- Los avisos solo llegan con la app abierta en alguna pestaña. Para avisar con
  la app cerrada harían falta notificaciones push (Cloud Functions + FCM), que
  requieren el plan de pago de Firebase.
- «Tus salas» vive en el navegador: en otro dispositivo empieza vacía, porque
  los usuarios son anónimos y no hay cuenta que sincronizar.

### Archivos

- Nuevos: `app/salas/page.jsx`, `app/room-card.jsx`, `app/toast-context.jsx`,
  `lib/roomDirectory.js`.
- Modificados: `app/room-context.jsx`, `app/room-controls.jsx`, `app/page.jsx`,
  `app/layout.jsx`, `app/site-nav.jsx`, `app/globals.css`, `lib/rooms.js`,
  `lib/firebaseClient.js`, `firestore.rules`, `firebase.json`,
  `.env.local.example`, `.gitignore`, `README.md`.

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
