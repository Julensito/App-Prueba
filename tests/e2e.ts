/**
 * Prueba en navegador real (Chromium + Playwright) con emulación de móvil.
 * La cámara se simula con un vídeo que muestra un QR generado por la propia app,
 * de modo que se verifica el escáner html5-qrcode de extremo a extremo.
 *
 * Requiere: npm run build, ffmpeg y Playwright con Chromium.
 * Ejecutar: npm run test:e2e   (capturas en test-results/)
 */
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import type { Page } from 'playwright';
// Playwright puede estar instalado globalmente (require respeta NODE_PATH; import no)
const { chromium, devices } = createRequire(import.meta.url)('playwright') as typeof import('playwright');
import { ADMIN_PW, Client, ROOT, TINY_PNG, answersFor, startServer } from './helpers.ts';

const OUT = path.join(ROOT, 'test-results');
fs.mkdirSync(OUT, { recursive: true });
const shot = async (p: Page, name: string) => {
  // ninguna pantalla debe desbordar en horizontal (evita scroll lateral en móviles)
  const overflow = await p.evaluate(() => {
    const vw = document.documentElement.clientWidth;
    const bad = [...document.querySelectorAll('body *')].filter((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.right > vw + 1 && getComputedStyle(el).position !== 'fixed' && !el.closest('.table-wrap, .rays, .tabs, .bg-fx');
    });
    return bad.slice(0, 3).map((el) => el.className || el.tagName);
  });
  assert.deepEqual(overflow, [], `${name}: elementos que desbordan en horizontal`);
  await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: true });
};
const step = (s: string) => console.log('✔', s);

const srv = await startServer();
const api = new Client(srv.url);
await api.json('/api/admin/login', { password: ADMIN_PW });
const teams = (await api.json('/api/admin/overview')).data.teams;

// vídeo de cámara falsa con el QR de la misión 2
const qrPng = Buffer.from(await (await api.raw('/api/admin/qr/2.png')).arrayBuffer());
const qrFile = path.join(srv.dataDir, 'qr2.png');
const y4m = path.join(srv.dataDir, 'cam.y4m');
fs.writeFileSync(qrFile, qrPng);
execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-loop', '1', '-i', qrFile, '-vf',
  'scale=420:420,pad=640:480:(ow-iw)/2:(oh-ih)/2:white,format=yuv420p', '-t', '2', '-r', '15', y4m]);

const browser = await chromium.launch({
  args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-video-capture=${y4m}`],
});

try {
  // ---------- profesor (escritorio) ----------
  const adminCtx = await browser.newContext({ viewport: { width: 1280, height: 900 }, deviceScaleFactor: 1 });
  const admin = await adminCtx.newPage();
  admin.on('dialog', (d) => d.accept());
  await admin.goto(srv.url + '/admin');
  await admin.getByLabel('Contraseña de administrador').fill('incorrecta');
  await admin.getByRole('button', { name: 'Entrar' }).click();
  await admin.getByText('Contraseña incorrecta.').waitFor();
  await admin.getByLabel('Contraseña de administrador').fill(ADMIN_PW);
  await admin.getByRole('button', { name: 'Entrar' }).click();
  await admin.getByRole('button', { name: /INICIAR MISIÓN/ }).waitFor();
  await shot(admin, '01-admin-antes-de-iniciar');
  step('Login de administrador (contraseña incorrecta rechazada)');

  // ---------- equipo (iPhone) ----------
  const phone = await browser.newContext({ ...devices['iPhone 13'], permissions: ['camera'] });
  let team = await phone.newPage();
  team.on('dialog', (d) => d.accept());
  await team.goto(srv.url);
  await team.getByLabel('Código de equipo').fill(teams[0].accessCode);
  await team.getByRole('button', { name: 'Entrar en la operación' }).click();
  await team.getByText('Esperando la orden de inicio').waitFor();
  assert.equal(await team.getByRole('button', { name: /ESCANEAR NUEVA MISIÓN/ }).isDisabled(), true);
  await shot(team, '02-movil-esperando');
  step('Login de equipo en iPhone; escáner bloqueado antes del inicio');

  await admin.getByRole('button', { name: /INICIAR MISIÓN/ }).click();
  await admin.getByRole('button', { name: /Pausar/ }).waitFor();
  await team.getByText('TIEMPO RESTANTE').waitFor({ timeout: 8000 });
  step('El profesor inicia la misión y el móvil lo refleja');

  // ---------- escaneo con cámara ----------
  await team.getByRole('button', { name: /ESCANEAR NUEVA MISIÓN/ }).click();
  await team.getByText('MISIÓN 2 DESBLOQUEADA').waitFor({ timeout: 30000 });
  await shot(team, '03-movil-mision-desbloqueada');
  await team.waitForURL('**/mision/2', { timeout: 8000 });
  await team.getByRole('heading', { name: 'Universo del Diseño' }).waitFor();
  await team.getByText('Audio pendiente de incorporación').waitFor();
  await shot(team, '04-movil-mision-2');
  step('La cámara lee el QR impreso y desbloquea exactamente la misión 2');

  // ---------- código manual (misión 1) ----------
  const manual = (await api.json('/api/admin/missions')).data.missions[0].manualCode as string;
  // página con la cámara denegada: se comprueba el mensaje de error y el plan B manual
  await team.close();
  const denied = await phone.newPage();
  await denied.addInitScript(() => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('Permission denied', 'NotAllowedError'));
  });
  await denied.goto(srv.url + '/');
  await denied.getByRole('button', { name: /ESCANEAR NUEVA MISIÓN/ }).click();
  await denied.getByText(/Permiso de cámara denegado/).waitFor();
  await shot(denied, '04b-movil-camara-denegada');
  step('Cámara denegada: mensaje claro y opción de código manual');
  team = denied;
  team.on('dialog', (d) => d.accept());
  await team.getByPlaceholder('LMR-XXXX-XXXX-XXXX').fill('LMR-0000-0000-0000');
  await team.getByRole('button', { name: 'Desbloquear misión' }).click();
  await team.getByText(/Código no reconocido|no válido/).waitFor();
  await team.getByPlaceholder('LMR-XXXX-XXXX-XXXX').fill(manual.toLowerCase());
  await team.getByRole('button', { name: 'Desbloquear misión' }).click();
  await team.waitForURL('**/mision/1', { timeout: 10000 });
  step('Código manual: inventado rechazado, impreso aceptado');

  // ---------- entrega con archivo desde el móvil ----------
  const a = answersFor(1);
  await team.getByLabel(/Clasificación de fragmentos/).fill(a.clasificacion);
  await team.getByLabel(/Fragmentos de ruido/).fill(a.ruido);
  await team.getByLabel(/Vuestro prompt completo/).fill('Rol: guionista. Contexto: gimcana. Objetivo: motivar. Instrucciones: 30 s. Estilo: épico. Formato: tabla.');
  await team.getByTestId('file-input').setInputFiles({ name: 'captura-ia.png', mimeType: 'image/png', buffer: TINY_PNG });
  await team.getByText('captura-ia.png').waitFor();
  await team.getByRole('button', { name: 'ENVIAR ENTREGA' }).click();
  await team.getByText('Entrega pendiente de aprobación').waitFor({ timeout: 10000 });
  assert.equal(await team.getByRole('button', { name: 'ENVIAR ENTREGA' }).count(), 0, 'no se puede modificar la entrega');
  await shot(team, '05-movil-entrega-pendiente');
  step('Entrega con foto enviada desde el móvil y bloqueada');

  // ---------- revisión del profesor ----------
  await admin.getByRole('tab', { name: /Revisión de pruebas/ }).click();
  const box = admin.locator('details.acc').filter({ hasText: 'Laboratorio de Inteligencia Artificial' }).first();
  await box.getByText('captura-ia.png').or(box.locator('img.thumb')).first().waitFor({ timeout: 8000 });
  assert.ok(await box.getByText('Rol: guionista').isVisible());
  await shot(admin, '06-admin-revision');
  await box.getByRole('button', { name: /RECHAZAR MISIÓN/ }).click();
  await admin.getByText('Escribe el motivo del rechazo.').waitFor();
  await box.getByPlaceholder(/Buen trabajo/).fill('Os falta justificar el fragmento F.');
  await box.getByRole('button', { name: /RECHAZAR MISIÓN/ }).click();
  await team.getByText('Os falta justificar el fragmento F.').first().waitFor({ timeout: 8000 });
  step('Rechazo con motivo: el equipo lo ve y puede reenviar');

  await team.getByRole('button', { name: 'ENVIAR ENTREGA' }).waitFor();
  await team.getByLabel(/Comentario adicional/).fill('Corregido');
  await team.getByRole('button', { name: 'ENVIAR ENTREGA' }).click();
  await team.getByText('Entrega pendiente de aprobación').waitFor({ timeout: 10000 });
  await admin.getByRole('button', { name: /APROBAR MISIÓN/ }).first().click();
  await team.goto(srv.url + '/');
  await team.locator('.tile.on', { hasText: 'L' }).waitFor({ timeout: 8000 });
  assert.equal(await team.locator('.tile.on').count(), 1);
  step('Aprobación: la letra L aparece en la pantalla principal');

  // ---------- persistencia del contador al recargar ----------
  const readTimer = async () => (await team.locator('.digit-pair').allInnerTexts()).map((t) => t.replace(/\s/g, '')).join(':');
  const before = await readTimer();
  await team.waitForTimeout(2200);
  await team.reload();
  await team.locator('.digit-pair').first().waitFor();
  const after = await readTimer();
  const toS = (t: string) => t.split(':').reduce((acc, v) => acc * 60 + Number(v), 0);
  const diff = toS(before) - toS(after);
  assert.ok(diff >= 2 && diff <= 6, `tras recargar el contador debe seguir (${before} → ${after})`);
  assert.ok(toS(after) < 90 * 60, 'no se reinicia a 90:00');
  step(`Contador persistente tras recargar (${before} → ${after})`);

  // ---------- final bloqueado ----------
  assert.equal(await team.getByRole('textbox', { name: 'Palabra final' }).isDisabled(), true);
  await shot(team, '07-movil-panel-con-letra');
  step('Campo de palabra final deshabilitado con 1/7');

  // ---------- completar el resto (vía API, mismo equipo) ----------
  const teamApi = new Client(srv.url);
  await teamApi.json('/api/team/login', { code: teams[0].accessCode });
  const ms = (await api.json('/api/admin/missions')).data.missions;
  for (const n of [2, 3, 4, 5, 6, 7]) {
    await teamApi.json('/api/team/unlock', { token: ms[n - 1].qrUrl });
    const s = await teamApi.submit(n, answersFor(n), n === 7 ? [{ name: 'equipo.png', type: 'image/png', data: TINY_PNG }] : []);
    assert.equal(s.status, 200, JSON.stringify(s.data));
    await api.json(`/api/admin/submissions/${s.data.submission.id}/approve`, {});
  }
  await team.locator('.word.complete').waitFor({ timeout: 8000 });
  await team.getByRole('textbox', { name: 'Palabra final' }).waitFor({ state: 'visible' });
  await team.waitForFunction(() => !(document.querySelector('[aria-label="Palabra final"]') as HTMLInputElement)?.disabled);
  await team.waitForTimeout(1800);
  await shot(team, '08-movil-siete-letras');
  step('Las 7 letras se iluminan y el campo final se activa');

  await team.getByRole('textbox', { name: 'Palabra final' }).fill('lumiere');
  await team.getByRole('button', { name: 'DESBLOQUEAR' }).click();
  await team.getByText(/revisad el acento/).waitFor();
  await team.getByRole('textbox', { name: 'Palabra final' }).fill('lumi');
  await team.getByRole('button', { name: 'È' }).click();
  await team.getByRole('textbox', { name: 'Palabra final' }).press('End');
  await team.getByRole('textbox', { name: 'Palabra final' }).pressSequentially('re');
  await team.getByRole('button', { name: 'DESBLOQUEAR' }).click();
  await team.getByText('ACCESO CONCEDIDO').waitFor();
  await team.getByText('LUZ RECUPERADA').waitFor({ timeout: 8000 });
  await team.waitForTimeout(4000);
  await shot(team, '09-movil-luz-recuperada');
  step('Sin acento → pista; «lumiÈre» → animación y pantalla luminosa');

  await admin.getByRole('tab', { name: /Resumen/ }).click();
  await admin.getByText(/ha recuperado la luz/).waitFor({ timeout: 8000 });
  await shot(admin, '10-admin-luz-recuperada');
  step('El profesor recibe la señal para encender las luces');

  // ---------- Android + equipo 2 aislado ----------
  const android = await browser.newContext({ ...devices['Pixel 7'] });
  const t2 = await android.newPage();
  await t2.goto(srv.url);
  await t2.getByLabel('Código de equipo').fill(teams[1].accessCode);
  await t2.getByRole('button', { name: 'Entrar en la operación' }).click();
  await t2.getByText('0 de 7 letras recuperadas').waitFor();
  const fileUrl = (await api.json('/api/admin/overview')).data.submissions.find((s: any) => s.files.length).files[0].url;
  const r = await t2.request.get(srv.url + fileUrl);
  assert.equal(r.status(), 403);
  await shot(t2, '11-android-equipo-2');
  step('Android: el equipo 2 no ve el progreso ni los archivos del equipo 1');

  // ---------- recursos admin ----------
  await admin.getByRole('tab', { name: /QR y audios/ }).click();
  await admin.locator('.qr-card img').first().waitFor();
  await shot(admin, '12-admin-qr-audios');
  console.log('\nE2E completado. Capturas en', OUT);
} finally {
  await browser.close();
  await srv.stop();
  srv.cleanup();
}
