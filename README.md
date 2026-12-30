# Shared Pomodoro

Un espacio de concentración compartido para crear salas privadas, sincronizar un
temporizador y enseñar las prioridades de cada participante en tiempo real.

## Modos de reloj

- **Pomodoro**: bloques de concentración con descansos cortos y uno largo por ciclo.
- **Temporizador**: una cuenta atrás con la duración que elijas.
- **Cronómetro**: cuenta hacia arriba sin límite; guardas cuando terminas.

En cualquier modo, **Terminar y guardar** registra los minutos ya trabajados
si tienes que parar antes de tiempo. Dentro de una sala el botón se llama
**Guardar mi tiempo**: guarda solo tus minutos y no detiene el reloj del resto.

El estado del reloj se recuerda en el navegador: tras una recarga sigue en
marcha y, si cierras la pestaña un rato, al volver lo encuentras en pausa donde
lo dejaste. La barra espaciadora empieza o pausa la sesión.

**+5 min** alarga el bloque en marcha y el altavoz de la cabecera silencia los
avisos. Los ritmos 25/5, 50/10 y 90/20 están a un toque, y cualquier duración se
puede escribir.

El botón de la esquina del reloj, o la tecla `F`, lo pone a pantalla completa. Con
el reloj en marcha la pantalla no se apaga. Se sale con `Esc`.

Cada persona elige su tema (Caja, Invernadero, Noche o Amarillo) con el botón de
la paleta. Se guarda en su navegador y no cambia el de los demás.

Un enlace puede traer la tarea y la duración ya puestas:
`/#tarea=Complejos&min=50&descanso=10`. Si hay un reloj a medias o estás en una
sala, solo se añade la tarea.

Los cambios de cada versión están en [`CHANGELOG.md`](CHANGELOG.md).

## Stack

- Next.js + React
- Firebase Authentication anónima
- Cloud Firestore para salas, miembros, historial y estadísticas
- Migración automática de sesiones guardadas anteriormente en el navegador
- Vercel para el despliegue gratuito

## Desarrollo local

```bash
npm install
npm run dev
```

Abre <http://localhost:3000>. Los cambios se recargan automáticamente.

Para comprobar la versión de producción:

```bash
npm run build
npm start
```

## Configurar Firebase gratis

Firebase se utiliza para las salas reales. El plan Spark es suficiente para un
proyecto personal y no requiere añadir un método de pago.

### 1. Crear el proyecto

1. Abre <https://console.firebase.google.com/>.
2. Pulsa **Crear un proyecto**.
3. Puedes desactivar Google Analytics; no es necesario para esta aplicación.
4. Dentro del proyecto, crea una **aplicación web** desde el icono `</>`.
5. Firebase mostrará un objeto `firebaseConfig`. Conserva esos valores.

### 2. Activar identificación anónima

1. En Firebase abre **Authentication**.
2. Pulsa **Comenzar**.
3. En **Sign-in method**, activa el proveedor **Anónimo**.

Cada navegador recibirá una identidad privada sin pedir registro, correo ni
contraseña al usuario.

### 3. Crear Firestore

1. Abre **Firestore Database**.
2. Pulsa **Crear base de datos**.
3. Elige una región europea cercana.
4. Puedes iniciar en modo producción: las reglas correctas están incluidas en
   `firestore.rules`.

### 4. Variables de entorno

Copia el archivo de ejemplo:

```bash
cp .env.local.example .env.local
```

Rellena las variables con el objeto `firebaseConfig` mostrado por Firebase:

```env
NEXT_PUBLIC_FIREBASE_API_KEY=
NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN=
NEXT_PUBLIC_FIREBASE_PROJECT_ID=
NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET=
NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID=
NEXT_PUBLIC_FIREBASE_APP_ID=
```

Esta configuración es pública por diseño. La seguridad depende de
`firestore.rules`, no de ocultar estos valores.

### 5. Publicar las reglas

Con Firebase CLI:

```bash
npx firebase-tools login
npx firebase-tools use --add
npx firebase-tools deploy --only firestore:rules
```

También puedes copiar manualmente `firestore.rules` en **Firestore → Rules** y
pulsar **Publicar**.

> Vuelve a publicar las reglas cada vez que cambie `firestore.rules` (por
> ejemplo, las salas abiertas necesitan las reglas de diciembre de 2026).

### Emuladores locales (opcional)

Para desarrollar sin tocar el proyecto real:

```bash
npx firebase-tools emulators:start --only auth,firestore --project demo-pomodoro
```

y en `.env.local` usa valores de prueba (`NEXT_PUBLIC_FIREBASE_PROJECT_ID=demo-pomodoro`)
junto con `NEXT_PUBLIC_FIREBASE_EMULATOR_HOST=127.0.0.1`. Los emuladores aplican
las mismas reglas de `firestore.rules`. Necesitan Java instalado.

Reinicia `npm run dev` después de crear `.env.local`.

Con los emuladores y la app en marcha, `tests/fallos.mjs` repasa en un navegador
los fallos corregidos. Playwright no es dependencia del proyecto:

```bash
npm install --no-save playwright && npx playwright install chromium
node tests/fallos.mjs http://localhost:3000
```

## Salas

- El anfitrión pulsa **Crear sala** (en el inicio o en la página **Salas**, donde
  además puede ponerle nombre y hacerla abierta).
- Se genera un código corto y una URL como `/room/ABC123`.
- Los invitados entran mediante el enlace, escribiendo el código o, si la sala es
  abierta, desde **Salas → Salas abiertas**. En el móvil, «Copiar invitación»
  abre el menú de compartir.
- **Tus salas**: cada sala en la que entras queda guardada en el navegador. En
  **Salas** (y en el inicio) ves quién está dentro ahora mismo y qué hace el
  reloj, y entras con un clic, sin recordar códigos.
- **Avisos**: dentro de una sala te avisa cuando alguien entra o sale. Fuera de
  ella, mientras la app esté abierta en cualquier página, te avisa cuando alguien
  entra en una de tus salas, con un botón para unirte. Si la pestaña está en
  segundo plano y diste permiso, llega como notificación del sistema.
- El creador puede hacer la sala abierta o privada en cualquier momento.
- También puede cambiarle el nombre, con el lápiz junto al título.
- Puedes mirar el Huerto o las estadísticas sin salir de la sala.
- Cualquier participante puede iniciar, pausar y ajustar el temporizador.
- Todos reciben el mismo estado y la misma hora de finalización.
- Cada participante conserva su color pastel y solo edita su propia lista.
- Las listas de enfoque se muestran al resto en tiempo real. Al pasar por la
  pegatina de alguien en el tomate se ve su tarea actual.
- Las salas caducan después de siete días sin actividad del temporizador compartido.
- El anfitrión puede cerrarlas manualmente y borrar sus datos compartidos.

## Historial y estadísticas

Cada sesión terminada (o guardada a medias) se guarda en un historial compartido para que el grupo de
amigos pueda comparar tiempo, sesiones y actividad semanal. Si se completa
dentro de una sala, también se registra en el historial específico de esa sala.

Al abrir las estadísticas por primera vez, las sesiones antiguas de cada usuario
y los datos que todavía existan en `localStorage` se migran automáticamente una
sola vez al historial común.

Un pomodoro guardado antes de terminar aparece como «parcial»: suma sus minutos
al tiempo total, pero no cuenta como pomodoro completado.

Toda la persistencia y la colaboración en tiempo real utilizan Firebase. El
proyecto ya no necesita una cuenta ni variables de Supabase.

## Overlay para OBS

Dentro de una sala, el botón **Overlay OBS** abre una vista transparente con:

- Estado y fase actual.
- Tiempo restante.
- Progreso del bloque.
- Participantes activos.
- Tareas pendientes de cada persona.

En OBS añade una **Fuente de navegador** con la URL `/overlay/CODIGO`. Un tamaño
recomendado es `820 × 280`. La URL que se abre ya lleva tu tema (`?tema=noche`).
La overlay solo observa la sala y no aparece como un participante adicional.

## Despliegue gratuito en Vercel

1. Importa el repositorio desde <https://vercel.com/>.
2. Añade las variables `NEXT_PUBLIC_FIREBASE_*` en **Environment Variables**.
3. Despliega el proyecto.

No incluyas `.env.local` en Git. Cada `git push` a la rama configurada provocará
un nuevo despliegue automático.

## Próximos pasos

- Transferencia de propiedad para cerrar una sala si su creador desaparece.
- Limpieza administrativa de salas caducadas que nunca vuelvan a abrirse.
- Invitaciones directas y perfiles opcionales.
- Variantes compacta y vertical de la overlay para OBS.
