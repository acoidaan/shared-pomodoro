// Repasa los fallos corregidos el 2026-12-30. Necesita los emuladores y la app en marcha (ver README).
// Uso: node tests/fallos.mjs http://localhost:3000 ["nombre del caso"]
import { chromium } from 'playwright';
const B = process.argv[2], only = process.argv[3];
const b = await chromium.launch();
const FS = 'http://127.0.0.1:8080/v1/projects/demo-pomodoro/databases/(default)/documents';
const rest = (p, o = {}) => fetch(FS + p, { ...o, headers: { Authorization: 'Bearer owner', 'content-type': 'application/json' } }).then((r) => r.json());
const sessionsOf = async (name) => (await rest('/:runQuery'.replace('/:', ':'), { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'sessions' }], where: { fieldFilter: { field: { fieldPath: 'name' }, op: 'EQUAL', value: { stringValue: name } } } } }) })).filter((x) => x.document).map((x) => x.document.fields);
const uid = () => Math.random().toString(36).slice(2, 7);
const user = async (name, { state, init, tasks } = {}) => {
  const c = await b.newContext({ viewport: { width: 1280, height: 900 } });
  await c.addInitScript(([name, state, tasks]) => {
    if (sessionStorage.getItem('qa')) return; sessionStorage.setItem('qa', '1');
    localStorage.setItem('pomodoro-amigos-name', name);
    if (tasks) localStorage.setItem('shared-pomodoro-focus-tasks', JSON.stringify(tasks));
    if (state) localStorage.setItem('shared-pomodoro-timer-state', JSON.stringify({ savedAt: Date.now(), ...state }));
  }, [name, state, tasks]);
  if (init) await c.addInitScript(init);
  const p = await c.newPage(); p.on('dialog', (d) => d.accept()); return p;
};
const go = async (p, path) => { await p.goto(B + path, { waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => window.__ffPhase, null, { timeout: 30000 }); await p.waitForTimeout(600); };
const btn = (p, re) => p.getByRole('button', { name: re }).first();
const st = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('shared-pomodoro-timer-state') || '{}'));
const makeRoom = async (p) => { await go(p, '/'); await btn(p, /^Crear sala$/).click(); await p.waitForURL(/\/room\//, { timeout: 30000 }); await btn(p, /^(Empezar|Continuar)/).waitFor({ timeout: 30000 }); return p.url().split('/').pop(); };
const paused = { mode: 'pomodoro', workMin: 25, breakMin: 5, longBreakMin: 15, timerMin: 30, cycles: 1, phase: 'work', planPos: 0, running: false, remaining: 720, total: 1500, savedSeconds: 0, completedPomodoros: 0 };

const cases = {
  async 'hora de fin estable'() {
    const p = await user('T' + uid()); await p.clock.install(); await go(p, '/');
    await btn(p, /^Empezar/).click(); await p.clock.runFor(1000);
    const read = () => p.evaluate(() => document.body.innerText.match(/(?:Terminar(?:á|e)?i?s?|Acab\w*)[^\d]*(\d\d:\d\d)/)?.[1]);
    const a = await read(); await p.clock.runFor(10 * 60 * 1000); const z = await read();
    return [a && a === z, `${a} -> ${z} tras 10 min`];
  },
  async 'cambiar el descanso en pausa no borra lo trabajado'() {
    const p = await user('T' + uid(), { state: paused }); await go(p, '/');
    await btn(p, /Sumar 1 a Descanso( corto)?$/i).click(); await p.waitForTimeout(500);
    const s = await st(p); return [Math.round(s.remaining) === 720, `quedaban 720 s, ahora ${Math.round(s.remaining)}`];
  },
  async 'Android: la notificacion no rompe el cambio de fase'() {
    const p = await user('T' + uid(), { init: () => { window.Notification = class { constructor() { throw new TypeError('Illegal constructor'); } static permission = 'granted'; static requestPermission() {} }; } });
    await go(p, '/'); await btn(p, /^Empezar/).click(); await p.evaluate(() => window.__ffPhase()); await p.waitForTimeout(3500);
    const s = await st(p); return [s.phase === 'break' && s.running, `fase=${s.phase} en marcha=${s.running}`];
  },
  async 'en sala, quien va retrasado tambien guarda su sesion'() {
    const A = 'A' + uid(), Z = 'Z' + uid(); const a = await user(A), z = await user(Z);
    const code = await makeRoom(a); await go(z, '/room/' + code); await btn(z, /^(Empezar|Continuar)/).waitFor({ timeout: 30000 });
    await btn(a, /^Empezar/).click(); await btn(z, /^Pausar/).waitFor(); await a.waitForTimeout(600);
    await a.evaluate(() => window.__ffPhase()); await a.waitForTimeout(4500);
    const n = [(await sessionsOf(A)).length, (await sessionsOf(Z)).length]; return [n[0] === 1 && n[1] === 1, `sesiones guardadas: ${n[0]} y ${n[1]}`];
  },
  async 'terminar desde el Huerto cuenta para la sala'() {
    const A = 'H' + uid(); const a = await user(A); const code = await makeRoom(a);
    await btn(a, /^Empezar/).click(); await a.waitForTimeout(500); await a.getByRole('link', { name: 'Huerto' }).first().click(); await a.waitForURL(/huerto/); await a.waitForTimeout(500);
    await a.evaluate(() => window.__ffPhase()); await a.waitForTimeout(3500);
    const s = await sessionsOf(A); return [s[0]?.roomCode?.stringValue === code, `sala guardada: ${s[0]?.roomCode?.stringValue || 'ninguna'}`];
  },
  async 'mirar otra pagina no te saca de la sala'() {
    const A = 'M' + uid(); const a = await user(A), z = await user('N' + uid()); const code = await makeRoom(a);
    await go(z, '/room/' + code); await btn(z, /^(Empezar|Continuar)/).waitFor({ timeout: 30000 }); await z.waitForTimeout(1500);
    await a.getByRole('link', { name: 'Huerto' }).first().click(); await a.waitForURL(/huerto/); await a.waitForTimeout(1500);
    const t = await z.locator('.toast-stack').innerText(); return [!/ha salido/.test(t), t.replace(/\s+/g, ' ').slice(0, 90) || 'sin avisos'];
  },
  async 'sala con reloj caducado no se queda en 00:00'() {
    const A = 'C' + uid(); const a = await user(A); const code = await makeRoom(a); const z = await user('D' + uid());
    await btn(a, /^Empezar/).click(); await a.waitForTimeout(800); await a.close();
    const doc = await rest('/rooms/' + code); doc.fields.timer.mapValue.fields.endsAt = { integerValue: String(Date.now() - 3600e3) };
    await rest('/rooms/' + code, { method: 'PATCH', body: JSON.stringify({ fields: doc.fields }) });
    await go(z, '/room/' + code); await btn(z, /^(Empezar|Continuar)/).waitFor({ timeout: 30000 }); await z.waitForTimeout(500);
    const s = await st(z); return [s.remaining > 0, `restante=${s.remaining}`];
  },
  async 'llegar tarde solo suma tus minutos'() {
    const A = 'L' + uid(), Z = 'K' + uid(); const a = await user(A), z = await user(Z, {}); const code = await makeRoom(a);
    await btn(a, /^Empezar/).click(); await a.waitForTimeout(800); await a.close();
    const doc = await rest('/rooms/' + code); doc.fields.timer.mapValue.fields.endsAt = { integerValue: String(Date.now() + 120e3) };
    await rest('/rooms/' + code, { method: 'PATCH', body: JSON.stringify({ fields: doc.fields }) });
    await go(z, '/room/' + code); await btn(z, /^Pausar/).waitFor({ timeout: 30000 }); await z.waitForTimeout(500); await z.evaluate(() => window.__ffPhase()); await z.waitForTimeout(3500);
    const m = Number((await sessionsOf(Z))[0]?.minutes?.integerValue); return [m <= 3, `entro a falta de 2 min y se le apuntan ${m}`];
  },
  async 'la tarea 13 no desaparece en silencio'() {
    const p = await user('T' + uid(), { tasks: Array.from({ length: 12 }, (_, i) => ({ id: String(i), text: 'Tarea ' + i, done: false })) }); await go(p, '/');
    const i = p.getByLabel('Nueva tarea'); if (await i.isDisabled()) return [true, 'campo bloqueado con aviso'];
    await i.fill('Tarea trece'); await i.press('Enter'); await p.waitForTimeout(300);
    const kept = (await i.inputValue()) || (await p.getByText('Tarea trece').count()); return [Boolean(kept), kept ? 'se conserva' : 'texto perdido sin aviso'];
  },
  async 'temporizador de 12 h guarda 12 h'() {
    const A = 'G' + uid(); const p = await user(A, { state: { ...paused, mode: 'timer', timerMin: 720, total: 43200, remaining: 43200 } }); await go(p, '/');
    await btn(p, /^Empezar/).click(); await p.evaluate(() => window.__ffPhase()); await p.waitForTimeout(3500);
    const m = (await sessionsOf(A))[0]?.minutes?.integerValue; return [m === '720', `guardados ${m} de 720 min`];
  },
};
const run = Object.entries(cases).filter(([n]) => !only || n.includes(only));
let i = 0, bad = 0;
await Promise.all(Array.from({ length: 5 }, async () => { while (i < run.length) { const [n, f] = run[i++]; let r; try { r = await f(); } catch (e) { r = [false, 'EXCEPCION ' + e.message.split('\n')[0]]; } if (!r[0]) bad++; console.log(r[0] ? 'OK   ' : 'FALLA', n, '|', r[1]); } }));
await b.close(); console.log(`${run.length - bad}/${run.length} bien`); process.exit(bad ? 1 : 0);
