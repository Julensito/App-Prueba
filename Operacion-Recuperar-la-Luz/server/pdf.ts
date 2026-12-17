import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import { createRequire } from 'node:module';
import { MISSIONS } from './content/missions.js';
import { db } from './db.js';
import { formatMissionToken } from './util.js';

const require = createRequire(import.meta.url);
const font = (pkg: string, file: string) => require.resolve(`@fontsource/${pkg}/files/${file}`);
const FONTS = {
  display: font('orbitron', 'orbitron-latin-900-normal.woff'),
  displayMed: font('orbitron', 'orbitron-latin-600-normal.woff'),
  body: font('exo-2', 'exo-2-latin-400-normal.woff'),
  bodyBold: font('exo-2', 'exo-2-latin-700-normal.woff'),
};

export function missionTokens(): Map<number, string> {
  const rows = db.prepare('SELECT mission, token FROM mission_tokens').all() as { mission: number; token: string }[];
  return new Map(rows.map((r) => [r.mission, r.token]));
}

export function missionQrUrl(baseUrl: string, token: string) {
  return `${baseUrl}/m/${token}`;
}

export async function missionQrPng(content: string, width = 900): Promise<Buffer> {
  return QRCode.toBuffer(content, { errorCorrectionLevel: 'Q', margin: 2, width, color: { dark: '#000000', light: '#ffffff' } });
}

type Theme = 'oscuro' | 'claro';

export async function buildQrPdf(baseUrl: string, theme: Theme = 'oscuro'): Promise<Buffer> {
  const dark = theme === 'oscuro';
  const C = {
    bg: dark ? '#05070f' : '#ffffff',
    panel: dark ? '#0b1230' : '#eef2ff',
    line: dark ? '#1d2a5c' : '#c7d0f0',
    blue: '#2f7bff',
    cyan: dark ? '#4cc9ff' : '#1565d8',
    violet: dark ? '#9b5cff' : '#6b2fd6',
    text: dark ? '#e8ecff' : '#0b1230',
    muted: dark ? '#8a94c2' : '#4a557f',
  };

  const doc = new PDFDocument({
    size: 'A4',
    margin: 0,
    info: { Title: 'OPERACIÓN RECUPERAR LA LUZ — Códigos QR de misión', Author: 'Operación Recuperar la Luz' },
  });
  doc.registerFont('display', FONTS.display);
  doc.registerFont('displayMed', FONTS.displayMed);
  doc.registerFont('body', FONTS.body);
  doc.registerFont('bodyBold', FONTS.bodyBold);

  const chunks: Buffer[] = [];
  doc.on('data', (c: Buffer) => chunks.push(c));
  const done = new Promise<Buffer>((resolve) => doc.on('end', () => resolve(Buffer.concat(chunks))));

  const W = doc.page.width; // 595.28
  const H = doc.page.height; // 841.89
  const M = 42;

  const background = () => {
    doc.rect(0, 0, W, H).fill(C.bg);
    // retícula tecnológica
    doc.save().lineWidth(0.4).strokeColor(C.line).opacity(dark ? 0.55 : 0.6);
    for (let x = 0; x <= W; x += 28) doc.moveTo(x, 0).lineTo(x, H).stroke();
    for (let y = 0; y <= H; y += 28) doc.moveTo(0, y).lineTo(W, y).stroke();
    doc.restore();
    // halo superior
    const g = doc.radialGradient(W / 2, -60, 10, W / 2, -60, 520);
    g.stop(0, C.violet, dark ? 0.45 : 0.18).stop(1, C.bg, 0);
    doc.rect(0, 0, W, H).fill(g);
    // marco con esquinas
    const L = 26;
    doc.save().lineWidth(2).strokeColor(C.cyan);
    const corners: [number, number, number, number][] = [
      [M - 16, M - 16, 1, 1],
      [W - M + 16, M - 16, -1, 1],
      [M - 16, H - M + 16, 1, -1],
      [W - M + 16, H - M + 16, -1, -1],
    ];
    for (const [x, y, dx, dy] of corners) doc.moveTo(x + dx * L, y).lineTo(x, y).lineTo(x, y + dy * L).stroke();
    doc.restore();
  };

  const header = (left: string, right: string) => {
    doc.font('displayMed').fontSize(8).fillColor(C.muted);
    doc.text(left, M, M, { width: W / 2 - M, characterSpacing: 2 });
    doc.text(right, W / 2, M, { width: W / 2 - M, align: 'right', characterSpacing: 2 });
    doc.moveTo(M, M + 16).lineTo(W - M, M + 16).lineWidth(0.8).strokeColor(C.blue).stroke();
  };

  const footer = (txt: string) => {
    doc.moveTo(M, H - M - 18).lineTo(W - M, H - M - 18).lineWidth(0.8).strokeColor(C.line).stroke();
    doc.font('body').fontSize(8).fillColor(C.muted).text(txt, M, H - M - 10, { width: W - 2 * M, align: 'center' });
  };

  /* ---------------- PORTADA ---------------- */
  background();
  header('CENTRO DE MANDO', 'ACCESO: PROFESOR');
  doc.font('displayMed').fontSize(13).fillColor(C.cyan).text('EXPEDIENTE CLASIFICADO', M, 150, { width: W - 2 * M, align: 'center', characterSpacing: 6 });
  doc.font('display').fontSize(36).fillColor(C.text).text('OPERACIÓN', M, 180, { width: W - 2 * M, align: 'center', characterSpacing: 4 });
  doc.font('display').fontSize(46).fillColor(C.cyan).text('RECUPERAR', M, 228, { width: W - 2 * M, align: 'center', characterSpacing: 5 });
  doc.font('display').fontSize(46).fillColor(C.cyan).text('LA LUZ', M, 284, { width: W - 2 * M, align: 'center', characterSpacing: 5 });
  doc.font('displayMed').fontSize(12).fillColor(C.violet).text('— GIMCANA TECNOLÓGICA —', M, 346, { width: W - 2 * M, align: 'center', characterSpacing: 4 });

  doc.font('body').fontSize(11).fillColor(C.text).text(
    'Este documento contiene los siete códigos QR de misión. Imprime cada página en A4, recórtala si lo deseas y escóndela en la zona recomendada. Cada código desbloquea exclusivamente su misión dentro de la aplicación.',
    M + 40, 380, { width: W - 2 * M - 80, align: 'center', lineGap: 3 },
  );

  // tabla de despliegue
  let y = 460;
  doc.roundedRect(M + 10, y - 14, W - 2 * M - 20, 7 * 30 + 26, 8).fillOpacity(dark ? 0.85 : 1).fill(C.panel).fillOpacity(1);
  for (const m of MISSIONS) {
    doc.font('display').fontSize(10).fillColor(C.cyan).text(`M${m.number}`, M + 28, y, { width: 34 });
    doc.font('bodyBold').fontSize(10).fillColor(C.text).text(m.name, M + 66, y, { width: 210 });
    doc.font('body').fontSize(9).fillColor(C.muted).text(m.zone, M + 282, y + 1, { width: W - 2 * M - 300 });
    y += 30;
  }

  // acceso a la app
  const appQr = await missionQrPng(baseUrl, 400);
  const qy = 718;
  doc.roundedRect(M + 10, qy - 8, 76, 76, 6).fill('#ffffff');
  doc.image(appQr, M + 14, qy - 4, { width: 68 });
  doc.font('bodyBold').fontSize(10).fillColor(C.text).text('Acceso a la aplicación (no es una misión)', M + 100, qy + 6, { width: 360 });
  doc.font('body').fontSize(10).fillColor(C.cyan).text(baseUrl, M + 100, qy + 22, { width: 360 });
  doc.font('body').fontSize(8).fillColor(C.muted).text('No muestres este documento a los alumnos antes de la actividad.', M + 100, qy + 40, { width: 360 });
  footer('OPERACIÓN RECUPERAR LA LUZ · Documento de despliegue · 7 misiones');

  /* ---------------- UNA PÁGINA POR MISIÓN ---------------- */
  const tokens = missionTokens();
  for (const m of MISSIONS) {
    const token = tokens.get(m.number)!;
    doc.addPage({ size: 'A4', margin: 0 });
    background();
    header(`RECUPERAR LA LUZ // EXPEDIENTE 0${m.number}`, 'ESCANEAR CON LA APP');

    doc.font('displayMed').fontSize(13).fillColor(C.violet).text(`MISIÓN ${m.number} DE 7`, M, 92, { width: W - 2 * M, align: 'center', characterSpacing: 6 });
    doc.font('display').fontSize(m.name.length > 30 ? 22 : 26).fillColor(C.text).text(m.name.toUpperCase(), M + 10, 116, {
      width: W - 2 * M - 20, align: 'center', characterSpacing: 1.5, lineGap: 2,
    });
    const afterTitle = doc.y + 6;
    doc.font('body').fontSize(11).fillColor(C.cyan).text(m.theme, M, afterTitle, { width: W - 2 * M, align: 'center' });

    // QR grande sobre panel blanco (los escáneres necesitan módulos oscuros sobre fondo claro)
    const size = 300;
    const qx = (W - size) / 2;
    const qyy = 232;
    doc.save();
    doc.roundedRect(qx - 22, qyy - 22, size + 44, size + 44, 14).lineWidth(2).strokeColor(C.cyan).stroke();
    doc.roundedRect(qx - 14, qyy - 14, size + 28, size + 28, 10).fill('#ffffff');
    doc.restore();
    const png = await missionQrPng(missionQrUrl(baseUrl, token), 1000);
    doc.image(png, qx, qyy, { width: size, height: size });

    doc.font('body').fontSize(9).fillColor(C.muted).text('Código manual (si la cámara falla)', M, qyy + size + 34, { width: W - 2 * M, align: 'center' });
    doc.font('bodyBold').fontSize(17).fillColor(C.text).text(formatMissionToken(token), M, qyy + size + 48, {
      width: W - 2 * M, align: 'center', characterSpacing: 2,
    });

    // ambientación
    const fy = 645;
    doc.roundedRect(M + 20, fy, W - 2 * M - 40, 64, 8).fillOpacity(dark ? 0.85 : 1).fill(C.panel).fillOpacity(1);
    doc.rect(M + 20, fy, 4, 64).fill(C.violet);
    doc.font('bodyBold').fontSize(12).fillColor(C.text).text(`«${m.pdfFlavor}»`, M + 40, fy + 14, { width: W - 2 * M - 80, align: 'center', lineGap: 2 });

    doc.font('bodyBold').fontSize(9).fillColor(C.cyan).text('ZONA RECOMENDADA', M, 726, { width: W - 2 * M, align: 'center', characterSpacing: 2 });
    doc.font('body').fontSize(10).fillColor(C.text).text(m.zone, M, 740, { width: W - 2 * M, align: 'center' });
    footer('Abre la aplicación y pulsa «ESCANEAR NUEVA MISIÓN». Agentes: no retiréis este código, otros equipos lo necesitan.');
  }

  doc.end();
  return done;
}
