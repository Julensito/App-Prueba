/**
 * Pruebas de extremo a extremo de la API (servidor real + base de datos real).
 * Requiere `npm run build` antes. Ejecutar: npm test
 */
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ADMIN_PW, Client, TINY_PNG, answersFor, decodeQrPng, startServer, type Server } from './helpers.ts';

let srv: Server;
let admin: Client;
let teamA: Client;
let teamB: Client;
let codes: { id: number; accessCode: string; name: string }[];
let qrContent: Record<number, string> = {};

before(async () => {
  srv = await startServer();
  admin = new Client(srv.url);
  teamA = new Client(srv.url);
  teamB = new Client(srv.url);
});
after(async () => {
  await srv?.stop();
  srv?.cleanup();
});

test('el panel de administrador exige autenticación', async () => {
  const anon = new Client(srv.url);
  assert.equal((await anon.json('/api/admin/overview')).status, 401);
  assert.equal((await anon.json('/api/admin/qr.pdf')).status, 401);
  assert.equal((await anon.json('/api/admin/login', { password: 'incorrecta' })).status, 401);
  const ok = await admin.json('/api/admin/login', { password: ADMIN_PW });
  assert.equal(ok.status, 200);
  const ov = await admin.json('/api/admin/overview');
  assert.equal(ov.status, 200);
  codes = ov.data.teams;
  assert.equal(codes.length, 2);
});

test('protección CSRF: sin cabecera X-Lumiere se rechaza', async () => {
  const res = await new Client(srv.url).raw('/api/team/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code: codes[0].accessCode }),
  }, false);
  assert.equal(res.status, 403);
});

test('los equipos inician sesión con su código', async () => {
  assert.equal((await teamA.json('/api/team/login', { code: 'NOEXISTE' })).status, 401);
  const a = await teamA.json('/api/team/login', { code: codes[0].accessCode.toLowerCase() });
  assert.equal(a.status, 200);
  assert.equal((await teamB.json('/api/team/login', { code: codes[1].accessCode })).status, 200);
  const st = await teamA.json('/api/team/state');
  assert.equal(st.data.team.name, codes[0].name);
  assert.deepEqual(st.data.word, [null, null, null, null, null, null, null]);
  assert.ok(st.data.missions.every((m: any) => m.status === 'locked' && m.name === null));
});

test('los QR (PNG y PDF) contienen identificadores reales y legibles', async () => {
  for (let n = 1; n <= 7; n++) {
    const res = await admin.raw(`/api/admin/qr/${n}.png`);
    const txt = decodeQrPng(Buffer.from(await res.arrayBuffer()));
    assert.ok(txt, `QR ${n} no se pudo decodificar`);
    assert.match(txt!, new RegExp(`^${srv.url}/m/LMR[A-Z0-9]{12}$`));
    qrContent[n] = txt!;
  }
  assert.equal(new Set(Object.values(qrContent)).size, 7, 'los 7 QR deben ser distintos');

  // PDF: 1 portada + 7 páginas; rasterizamos y decodificamos cada QR impreso
  const pdfRes = await admin.raw('/api/admin/qr.pdf');
  assert.equal(pdfRes.headers.get('content-type'), 'application/pdf');
  const pdf = Buffer.from(await pdfRes.arrayBuffer());
  const pdfPath = path.join(srv.dataDir, 'qr.pdf');
  fs.writeFileSync(pdfPath, pdf);
  const info = execFileSync('pdfinfo', [pdfPath]).toString();
  assert.match(info, /Pages:\s+8/);
  assert.match(info, /Page size:\s+595\.28 x 841\.89 pts \(A4\)/);
  for (let n = 1; n <= 7; n++) {
    const prefix = path.join(srv.dataDir, `page${n}`);
    execFileSync('pdftoppm', ['-png', '-r', '110', '-f', String(n + 1), '-l', String(n + 1), '-singlefile', pdfPath, prefix]);
    const txt = decodeQrPng(fs.readFileSync(prefix + '.png'));
    assert.equal(txt, qrContent[n], `el QR impreso de la misión ${n} no coincide`);
  }
  const text = execFileSync('pdftotext', [pdfPath, '-']).toString().replace(/\s+/g, '');
  assert.match(text, /OPERACIÓN/);
  assert.match(text, /RECUPERAR/);
  assert.match(text, /LALUZ/);
  assert.match(text, /EXPEDIENTE07/);
  assert.match(text, /ELEXPEDIENTEFINAL/);
  assert.match(text, /Códigomanual/);
});

test('no se puede escanear antes de iniciar la misión', async () => {
  const r = await teamA.json('/api/team/unlock', { token: qrContent[1] });
  assert.equal(r.status, 409);
});

test('iniciar el contador y desbloquear solo con el QR correcto', async () => {
  assert.equal((await admin.json('/api/admin/timer', { action: 'setDuration', minutes: 90 })).status, 200);
  const start = await admin.json('/api/admin/timer', { action: 'start' });
  assert.equal(start.data.status, 'running');

  // no basta con escribir el número de misión ni inventar códigos
  for (const bad of ['1', 'mision-1', 'LMR-AAAA-AAAA-AAAA', `${srv.url}/m/LMRAAAAAAAAAAAA`]) {
    const r = await teamA.json('/api/team/unlock', { token: bad });
    assert.ok([400, 404].includes(r.status), `«${bad}» no debería desbloquear (${r.status})`);
  }
  assert.equal((await teamA.json('/api/team/missions/1')).status, 403);

  // URL completa del QR
  const u = await teamA.json('/api/team/unlock', { token: qrContent[3] });
  assert.equal(u.status, 200);
  assert.equal(u.data.mission, 3);
  // código manual con guiones y minúsculas
  const token1 = qrContent[1].split('/m/')[1];
  const manual = 'lmr-' + token1.slice(3).match(/.{4}/g)!.join('-').toLowerCase();
  assert.equal((await teamA.json('/api/team/unlock', { token: manual })).data.mission, 1);
  // una Q confundida con O/0 también se acepta (esos caracteres no existen en los códigos)
  const confused = qrContent[4].split('/m/')[1].replace(/^LMR/, '').replace(/Q/g, 'O');
  const r4 = await teamA.json('/api/team/unlock', { token: 'LMR ' + confused });
  assert.equal(r4.data.mission, 4);

  const st = await teamA.json('/api/team/state');
  const byNum = (n: number) => st.data.missions.find((m: any) => m.number === n);
  assert.equal(byNum(1).status, 'available');
  assert.equal(byNum(3).status, 'available');
  assert.equal(byNum(2).status, 'locked');
  assert.equal(byNum(4).status, 'available');
  // el otro equipo no se ve afectado
  const stB = await teamB.json('/api/team/state');
  assert.ok(stB.data.missions.every((m: any) => m.status === 'locked'));
});

test('abrir una misión la pone «En curso» y no expone el solucionario', async () => {
  const r = await teamA.json('/api/team/missions/1');
  assert.equal(r.status, 200);
  assert.equal(r.data.status, 'in_progress');
  assert.equal(r.data.content.adminGuide, undefined);
  assert.equal(r.data.content.letter, '?');
  assert.equal(r.data.hasAudio, false);
  assert.equal((await teamA.raw('/api/audio/1')).status, 404);
  assert.equal((await teamA.raw('/api/audio/2')).status, 403);
});

test('validación de archivos: contenido falso y tamaño excesivo', async () => {
  const fake = await teamA.submit(1, answersFor(1), [{ name: 'foto.png', type: 'image/png', data: Buffer.from('<script>alert(1)</script>') }]);
  assert.equal(fake.status, 415);
  const big = await teamA.submit(1, answersFor(1), [{ name: 'grande.jpg', type: 'image/jpeg', data: Buffer.alloc(16 * 1024 * 1024, 1) }]);
  assert.equal(big.status, 413);
  const missing = await teamA.submit(1, { clasificacion: 'x' });
  assert.equal(missing.status, 400);
  // ninguna entrega quedó registrada
  assert.equal((await teamA.json('/api/team/missions/1')).data.submissions.length, 0);
});

let sub1: any;
test('entrega con fotografía: queda pendiente y bloqueada', async () => {
  const r = await teamA.submit(1, answersFor(1), [{ name: 'evidencia.png', type: 'image/png', data: TINY_PNG }]);
  assert.equal(r.status, 200, JSON.stringify(r.data));
  sub1 = r.data.submission;
  assert.equal(sub1.status, 'pending_review');
  assert.equal(sub1.files.length, 1);
  const st = await teamA.json('/api/team/state');
  assert.equal(st.data.missions[0].status, 'pending_review');
  const again = await teamA.submit(1, answersFor(1));
  assert.equal(again.status, 409);
});

test('el archivo llega al administrador y es privado para el otro equipo', async () => {
  const ov = await admin.json('/api/admin/overview');
  const s = ov.data.submissions.find((x: any) => x.id === sub1.id);
  assert.ok(s);
  assert.equal(s.teamName, codes[0].name);
  assert.equal(s.mission, 1);
  assert.ok(s.answers.some((a: any) => a.value === 'respuesta prompt'));
  const fileUrl = s.files[0].url;
  const viaAdmin = Buffer.from(await (await admin.raw(fileUrl)).arrayBuffer());
  assert.deepEqual(viaAdmin, TINY_PNG);
  assert.equal((await teamA.raw(fileUrl)).status, 200);
  assert.equal((await teamB.raw(fileUrl)).status, 403);
  assert.equal((await new Client(srv.url).raw(fileUrl)).status, 403);
  assert.equal(ov.data.stats.pending, 1);
});

test('rechazar exige motivo y permite volver a entregar', async () => {
  assert.equal((await admin.json(`/api/admin/submissions/${sub1.id}/reject`, { comment: '' })).status, 400);
  assert.equal((await admin.json(`/api/admin/submissions/${sub1.id}/reject`, { comment: 'Falta el formato de salida' })).status, 200);
  const st = await teamA.json('/api/team/state');
  assert.equal(st.data.missions[0].status, 'rejected');
  assert.equal(st.data.missions[0].reviewComment, 'Falta el formato de salida');
  assert.equal(st.data.word[0], null, 'el rechazo no desbloquea la letra');
  const r = await teamA.submit(1, answersFor(1));
  assert.equal(r.status, 200);
  sub1 = r.data.submission;
});

test('aprobar desbloquea la letra correcta en la posición correcta', async () => {
  assert.equal((await admin.json(`/api/admin/submissions/${sub1.id}/approve`, { comment: '¡Bien!' })).status, 200);
  assert.equal((await admin.json(`/api/admin/submissions/${sub1.id}/approve`, {})).status, 409, 'no se revisa dos veces');
  const st = await teamA.json('/api/team/state');
  assert.deepEqual(st.data.word, ['L', null, null, null, null, null, null]);
  assert.equal(st.data.missions[0].letter, 'L');
  const stB = await teamB.json('/api/team/state');
  assert.deepEqual(stB.data.word, [null, null, null, null, null, null, null]);
});

test('el contador persiste: pausa, reanudación y reinicio del servidor', async () => {
  const p = await admin.json('/api/admin/timer', { action: 'pause' });
  assert.equal(p.data.status, 'paused');
  assert.equal((await teamA.submit(3, answersFor(3))).status, 409, 'en pausa no se entrega');
  const frozen = p.data.remainingMs;
  await new Promise((r) => setTimeout(r, 1200));
  const still = (await teamA.json('/api/team/state')).data.timer.remainingMs;
  assert.equal(still, frozen, 'en pausa el tiempo no avanza');
  await admin.json('/api/admin/timer', { action: 'resume' });

  // reinicio completo del proceso servidor con la misma base de datos
  const before = (await teamA.json('/api/team/state')).data.timer;
  const dataDir = srv.dataDir;
  await srv.stop();
  await new Promise((r) => setTimeout(r, 1500));
  srv = await startServer(dataDir);
  for (const c of [admin, teamA, teamB]) c.base = srv.url;
  const after = (await teamA.json('/api/team/state')).data.timer;
  assert.equal(after.status, 'running');
  const elapsed = before.remainingMs - after.remainingMs;
  assert.ok(elapsed >= 1000 && elapsed < 10_000, `el contador debe seguir corriendo, no reiniciarse (Δ=${elapsed} ms)`);
  // la sesión del equipo y su progreso sobreviven al reinicio
  assert.equal((await teamA.json('/api/team/state')).data.word[0], 'L');
});

test('tiempo agotado: alerta y tiempo extra del administrador', async () => {
  const exp = await admin.json('/api/admin/timer', { action: 'addTime', minutes: -95 });
  assert.equal(exp.data.expired, true);
  const r = await teamA.submit(3, answersFor(3));
  assert.equal(r.status, 409);
  assert.match(r.data.error, /Tiempo agotado/);
  const more = await admin.json('/api/admin/timer', { action: 'addTime', minutes: 15 });
  assert.equal(more.data.expired, false);
  assert.ok(more.data.remainingMs > 0);
});

test('la palabra final está bloqueada hasta aprobar las 7 misiones', async () => {
  const r = await teamA.json('/api/team/final', { word: 'LUMIÈRE' });
  assert.equal(r.status, 403);
  assert.equal((await teamA.json('/api/team/state')).data.canEnterFinal, false);
});

test('la misión 7 exige las misiones 1 a 6 aprobadas', async () => {
  await teamA.json('/api/team/unlock', { token: qrContent[7] });
  const m7 = await teamA.json('/api/team/missions/7');
  assert.equal(m7.data.gateOpen, false);
  assert.ok(!JSON.stringify(m7.data.content.challenge).includes('RG RAF'), 'el mensaje cifrado no se envía antes de tiempo');
  const r = await teamA.submit(7, answersFor(7), [{ name: 'equipo.png', type: 'image/png', data: TINY_PNG }]);
  assert.equal(r.status, 403);
});

test('flujo completo hasta LUMIÈRE (con validación del acento)', async () => {
  for (const n of [2, 3, 4, 5, 6]) {
    assert.equal((await teamA.json('/api/team/unlock', { token: qrContent[n] })).status, 200);
    const s = await teamA.submit(n, answersFor(n));
    assert.equal(s.status, 200, `misión ${n}: ${JSON.stringify(s.data)}`);
    assert.equal((await admin.json(`/api/admin/submissions/${s.data.submission.id}/approve`, {})).status, 200);
  }
  const m7 = await teamA.json('/api/team/missions/7');
  assert.equal(m7.data.gateOpen, true);
  assert.ok(JSON.stringify(m7.data.content.challenge).includes('RG RAF BAKRBK'));
  assert.equal((await teamA.submit(7, answersFor(7))).status, 400, 'la misión 7 exige foto');
  const s7 = await teamA.submit(7, answersFor(7), [{ name: 'equipo.png', type: 'image/png', data: TINY_PNG }]);
  assert.equal(s7.status, 200);
  await admin.json(`/api/admin/submissions/${s7.data.submission.id}/approve`, {});

  const st = await teamA.json('/api/team/state');
  assert.deepEqual(st.data.word, ['L', 'U', 'M', 'I', 'È', 'R', 'E']);
  assert.equal(st.data.canEnterFinal, true);

  const noAccent = await teamA.json('/api/team/final', { word: 'LUMIERE' });
  assert.equal(noAccent.data.ok, false);
  assert.match(noAccent.data.hint, /acento/);
  assert.equal((await teamA.json('/api/team/final', { word: 'LUMIÉRE' })).data.ok, false);
  assert.equal((await teamA.json('/api/team/final', { word: 'LUZ' })).data.ok, false);
  // minúsculas + forma descompuesta (e + acento combinable) se aceptan
  const ok = await teamA.json('/api/team/final', { word: '  lumie\u0300re ' });
  assert.equal(ok.data.ok, true);
  assert.equal((await teamA.json('/api/team/state')).data.finalSolved, true);

  const ov = await admin.json('/api/admin/overview');
  const a = ov.data.teams.find((t: any) => t.id === codes[0].id);
  assert.ok(a.finalSolvedAt);
  assert.equal(a.finalAttempts, 4);
});

test('reiniciar la actividad conserva equipos y QR', async () => {
  assert.equal((await admin.json('/api/admin/reset', { confirm: 'no' })).status, 400);
  assert.equal((await admin.json('/api/admin/reset', { confirm: 'REINICIAR' })).status, 200);
  const ov = await admin.json('/api/admin/overview');
  assert.equal(ov.data.submissions.length, 0);
  assert.equal(ov.data.timer.status, 'idle');
  assert.equal(ov.data.teams[0].accessCode, codes[0].accessCode);
  const png = await admin.raw('/api/admin/qr/1.png');
  assert.equal(decodeQrPng(Buffer.from(await png.arrayBuffer()))!.split('/m/')[1], qrContent[1].split('/m/')[1]);
  assert.equal(fs.readdirSync(path.join(srv.dataDir, 'uploads')).length, 0, 'se borran los archivos entregados');
});
