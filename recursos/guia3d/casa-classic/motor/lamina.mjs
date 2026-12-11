import sharp from 'sharp';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';

const [, , planPath, bocetosDir, salidaPng, titulo = 'Lámina técnica — Coctelería'] = process.argv;

function esc(txt) {
  return String(txt)
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
}

async function main() {
  const tomas = JSON.parse(await readFile(planPath, 'utf8'));
  const cols = Math.min(3, tomas.length);
  const filas = Math.ceil(tomas.length / cols);
  const cardW = 396;
  const cardH = 704;
  const gap = 28;
  const pad = 36;
  const headerH = 92;
  const footerH = 110;
  const cellH = cardH + footerH;

  const width = pad * 2 + cols * cardW + (cols - 1) * gap;
  const height = pad * 2 + headerH + filas * cellH + (filas - 1) * gap;

  const totalSeg = tomas.reduce((acc, t) => acc + t.segundos, 0);
  const headerSvg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <rect width="100%" height="100%" fill="#F4F1EA"/>
    <text x="${pad}" y="${pad + 34}" font-family="Helvetica, Arial, sans-serif" font-size="28" font-weight="700" fill="#1E1D1A">${esc(titulo)}</text>
    <text x="${pad}" y="${pad + 64}" font-family="Helvetica, Arial, sans-serif" font-size="16" fill="#5B5850">${tomas.length} tomas · ${totalSeg} s · Esqueleto articulado reutilizable · Motor CPU sin Blender</text>
  </svg>`;

  const composites = [{ input: Buffer.from(headerSvg), top: 0, left: 0 }];

  for (let i = 0; i < tomas.length; i++) {
    const toma = tomas[i];
    const col = i % cols;
    const row = Math.floor(i / cols);
    const left = pad + col * (cardW + gap);
    const top = pad + headerH + row * (cellH + gap);

    composites.push({
      input: join(bocetosDir, `${toma.id}.png`),
      top,
      left,
    });

    const proy = toma.proyeccion || 'perspectiva';
    const poseIni = toma.pose_inicio || toma.keyframes?.[0]?.pose || '-';
    const poseFin = toma.pose_fin || toma.keyframes?.at(-1)?.pose || '-';
    const labelSvg = `<svg width="${cardW}" height="${footerH}" xmlns="http://www.w3.org/2000/svg">
      <rect width="100%" height="100%" fill="#EBE6DC"/>
      <text x="12" y="26" font-family="Helvetica, Arial, sans-serif" font-size="16" font-weight="700" fill="#1E1D1A">${i + 1}. ${esc(toma.titulo)} (${toma.segundos}s)</text>
      <text x="12" y="48" font-family="Helvetica, Arial, sans-serif" font-size="13" fill="#4E4B44">${esc(toma.encuadre)} · ${esc(proy)}</text>
      <text x="12" y="68" font-family="Helvetica, Arial, sans-serif" font-size="12" fill="#6D695E">Pose: ${esc(poseIni)} → ${esc(poseFin)}</text>
      <text x="12" y="88" font-family="Helvetica, Arial, sans-serif" font-size="12" fill="#6D695E">Mov: ${esc(toma.movimiento)}</text>
    </svg>`;
    composites.push({
      input: Buffer.from(labelSvg),
      top: top + cardH,
      left,
    });
  }

  await sharp({
    create: {
      width,
      height,
      channels: 4,
      background: '#F4F1EA',
    },
  })
    .composite(composites)
    .png({ compressionLevel: 6 })
    .toFile(salidaPng);

  console.log(`Lámina generada: ${salidaPng}`);
}

main();
