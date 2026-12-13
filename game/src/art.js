// art.js — every visual is drawn in code: terrain tiles (forest, river, ruins, ember
// vents) and unit figures with a distinct silhouette per class — plumed knight with a
// tower shield, hooded archer with a longbow, pointed-hat ember mage, haloed cleric,
// cloaked rogue; horned ash-kin on the enemy side. No images, no copied art.
import { TERRAIN } from './config.js';

// Deterministic per-tile speckle so the board texture is stable between frames.
function hash(x, y, n) { let h = (x * 374761393 + y * 668265263 + n * 974634) >>> 0; h = (h ^ (h >> 13)) * 1274126177 >>> 0; return ((h ^ (h >> 16)) >>> 0) / 4294967296; }

export function drawTerrainTile(ctx, ch, px, py, size, gx, gy, time) {
  const t = TERRAIN[ch] || TERRAIN['.'];
  ctx.fillStyle = (gx + gy) % 2 ? t.color : t.dark;
  ctx.fillRect(px, py, size, size);
  // grass / ash speckle
  ctx.fillStyle = 'rgba(0,0,0,0.10)';
  for (let i = 0; i < 5; i++) ctx.fillRect(px + hash(gx, gy, i) * (size - 6), py + hash(gy, gx, i + 9) * (size - 4), 4, 2);
  ctx.fillStyle = 'rgba(255,255,255,0.07)';
  for (let i = 0; i < 3; i++) ctx.fillRect(px + hash(gx, gy, i + 20) * (size - 8), py + hash(gy, gx, i + 30) * (size - 4), 6, 2);

  if (ch === 'F') { // pine trees
    for (const [ox, oy, s] of [[0.26, 0.66, 1.15], [0.64, 0.54, 1.45], [0.46, 0.84, 0.95]]) {
      const cx = px + ox * size, base = py + oy * size, h = size * 0.52 * s, w = size * 0.3 * s;
      ctx.fillStyle = '#5a4030'; ctx.fillRect(cx - 2, base - 4, 4, 6);
      for (let i = 0; i < 3; i++) {
        ctx.fillStyle = ['#2e5c2a', '#386e33', '#43803c'][i];
        const ww = w * (1 - i * 0.24), yy = base - 4 - i * h * 0.26;
        ctx.beginPath(); ctx.moveTo(cx - ww / 2, yy); ctx.lineTo(cx + ww / 2, yy); ctx.lineTo(cx, yy - h * 0.44); ctx.closePath(); ctx.fill();
      }
    }
  } else if (ch === 'H') { // hill mound + flagstone
    ctx.fillStyle = 'rgba(0,0,0,0.16)';
    ctx.beginPath(); ctx.ellipse(px + size / 2, py + size * 0.72, size * 0.38, size * 0.2, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = '#c9b078';
    ctx.beginPath(); ctx.ellipse(px + size / 2, py + size * 0.62, size * 0.34, size * 0.24, 0, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(90,70,40,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.ellipse(px + size / 2, py + size * 0.66, size * 0.24, size * 0.15, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.beginPath(); ctx.ellipse(px + size / 2, py + size * 0.62, size * 0.14, size * 0.09, 0, Math.PI * 1.08, Math.PI * 1.92); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(px + size * 0.3, py + size * 0.6); ctx.lineTo(px + size * 0.44, py + size * 0.47);
    ctx.lineTo(px + size * 0.58, py + size * 0.6); ctx.stroke();
  } else if (ch === 'W') { // river waves
    ctx.strokeStyle = 'rgba(200,235,255,0.65)'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    for (let i = 0; i < 3; i++) {
      const yy = py + size * (0.28 + i * 0.24), off = Math.sin(time / 700 + gx + i * 2) * 3;
      ctx.beginPath();
      ctx.moveTo(px + size * 0.14 + off, yy);
      ctx.quadraticCurveTo(px + size * 0.36 + off, yy - 5, px + size * 0.56 + off, yy);
      ctx.quadraticCurveTo(px + size * 0.74 + off, yy + 5, px + size * 0.9 + off, yy);
      ctx.stroke();
    }
  } else if (ch === 'B') { // plank bridge over water
    ctx.fillStyle = '#3e7ca6'; ctx.fillRect(px, py, size, size);
    ctx.fillStyle = '#9a7248'; ctx.fillRect(px, py + size * 0.16, size, size * 0.68);
    ctx.fillStyle = '#7d5a38';
    for (let i = 0; i < 5; i++) ctx.fillRect(px + i * size / 5, py + size * 0.16, 3, size * 0.68);
    ctx.fillRect(px, py + size * 0.16, size, 5); ctx.fillRect(px, py + size * 0.84 - 5, size, 5);
  } else if (ch === '#') { // ruined wall blocks
    ctx.fillStyle = '#7d7166'; ctx.fillRect(px + 4, py + size * 0.3, size - 8, size * 0.62);
    ctx.fillStyle = '#8d8073';
    ctx.fillRect(px + 4, py + size * 0.3, size - 8, 8);
    ctx.fillRect(px + 8, py + size * 0.14, size * 0.34, size * 0.2);
    ctx.fillRect(px + size * 0.58, py + size * 0.2, size * 0.3, size * 0.14);
    ctx.strokeStyle = 'rgba(40,32,26,0.5)'; ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(px + 4, py + size * 0.55); ctx.lineTo(px + size - 4, py + size * 0.55);
    ctx.moveTo(px + size * 0.4, py + size * 0.3); ctx.lineTo(px + size * 0.4, py + size * 0.55);
    ctx.moveTo(px + size * 0.68, py + size * 0.55); ctx.lineTo(px + size * 0.68, py + size * 0.92);
    ctx.stroke();
  } else if (ch === 'T') { // watchtower
    ctx.fillStyle = '#8a7350'; ctx.fillRect(px + size * 0.24, py + size * 0.34, size * 0.52, size * 0.58);
    ctx.fillStyle = '#6e5a3e';
    for (let i = 0; i < 4; i++) ctx.fillRect(px + size * (0.2 + i * 0.16), py + size * 0.2, size * 0.11, size * 0.18);
    ctx.fillStyle = '#57462f'; ctx.fillRect(px + size * 0.42, py + size * 0.52, size * 0.16, size * 0.4);
    ctx.fillStyle = '#c8452c';
    ctx.beginPath(); ctx.moveTo(px + size / 2, py + size * 0.2); ctx.lineTo(px + size / 2, py + 2);
    ctx.lineTo(px + size * 0.72, py + size * 0.1); ctx.closePath(); ctx.fill();
  } else if (ch === 'E') { // ember vent: cracked crust, glowing seams
    ctx.fillStyle = '#4a3428';
    ctx.beginPath(); ctx.ellipse(px + size / 2, py + size / 2, size * 0.36, size * 0.3, 0, 0, Math.PI * 2); ctx.fill();
    const glow = 0.65 + Math.sin(time / 260 + gx * 2 + gy) * 0.35;
    ctx.strokeStyle = `rgba(255,${Math.floor(110 + glow * 70)},40,${glow})`; ctx.lineWidth = 3; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px + size * 0.24, py + size * 0.62); ctx.lineTo(px + size * 0.44, py + size * 0.48);
    ctx.lineTo(px + size * 0.58, py + size * 0.6); ctx.lineTo(px + size * 0.78, py + size * 0.44);
    ctx.moveTo(px + size * 0.44, py + size * 0.48); ctx.lineTo(px + size * 0.5, py + size * 0.3);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,170,60,${glow})`;
    for (const [ox, oy] of [[0.4, 0.56], [0.56, 0.44], [0.66, 0.58]]) {
      ctx.beginPath(); ctx.arc(px + size * ox, py + size * oy, 3.2, 0, Math.PI * 2); ctx.fill();
    }
  } else if (ch === 'A') { // ash drift + dead shrub
    ctx.fillStyle = 'rgba(60,50,44,0.35)';
    ctx.beginPath(); ctx.ellipse(px + size * 0.4, py + size * 0.7, size * 0.3, size * 0.13, 0, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = '#4c3f34'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(px + size * 0.68, py + size * 0.78); ctx.lineTo(px + size * 0.68, py + size * 0.5);
    ctx.moveTo(px + size * 0.68, py + size * 0.6); ctx.lineTo(px + size * 0.56, py + size * 0.44);
    ctx.moveTo(px + size * 0.68, py + size * 0.56); ctx.lineTo(px + size * 0.8, py + size * 0.42);
    ctx.stroke();
  }
}

// Palette per class: [main, accent, skin/trim]
const PALETTE = {
  knight: ['#3f6fb5', '#d8b84a', '#e8c39a'], archer: ['#3e7a4a', '#8a5a34', '#e8c39a'],
  mage: ['#7a3fa0', '#ff8c3a', '#f0c8a0'], cleric: ['#e8e2d2', '#e8b83a', '#e8c39a'],
  rogue: ['#3a3f4a', '#c8452c', '#d8b090'], brute: ['#8a3324', '#4a2a20', '#b07850'],
  skirmisher: ['#6a4a7a', '#2e2a33', '#c09878'], hexer: ['#4a2a5e', '#9a5fd0', '#c8b8d8'],
  warlord: ['#5e1f16', '#e86a2a', '#b07850'],
};

// Draw one unit figure centred at (cx, baseY), `s` = overall height in px.
// facing: 1 right, -1 left. bob: idle bounce offset. flash: white hit-flash 0..1.
export function drawUnitFigure(ctx, unit, cx, baseY, s, facing = 1, bob = 0, flash = 0) {
  const [main, accent, skin] = PALETTE[unit.cls] || PALETTE.knight;
  const enemy = unit.side === 'enemy';
  const y = baseY + bob;
  ctx.save();
  ctx.translate(cx, y);
  ctx.scale(facing, 1);
  // shadow
  ctx.fillStyle = 'rgba(0,0,0,0.30)';
  ctx.beginPath(); ctx.ellipse(0, 2, s * 0.3, s * 0.09, 0, 0, Math.PI * 2); ctx.fill();
  const body = (color) => { ctx.fillStyle = flash > 0.4 ? '#ffffff' : color; };
  // legs + boots under every figure (robes cover most, boots peek out)
  body(enemy ? '#33241e' : '#4a3a2a');
  ctx.fillRect(-s * 0.13, -s * 0.16, s * 0.09, s * 0.16);
  ctx.fillRect(s * 0.04, -s * 0.16, s * 0.09, s * 0.16);
  ctx.fillRect(-s * 0.15, -s * 0.035, s * 0.13, s * 0.04);
  ctx.fillRect(s * 0.03, -s * 0.035, s * 0.13, s * 0.04);

  if (unit.cls === 'knight' || unit.cls === 'brute' || unit.cls === 'warlord') {
    const bulk = unit.cls === 'knight' ? 0.34 : 0.42;
    body(main); // armoured torso
    ctx.beginPath();
    ctx.moveTo(-s * bulk / 2, 0); ctx.lineTo(-s * bulk / 2.4, -s * 0.52);
    ctx.lineTo(s * bulk / 2.4, -s * 0.52); ctx.lineTo(s * bulk / 2, 0); ctx.closePath(); ctx.fill();
    body(accent); ctx.fillRect(-s * bulk / 2.4, -s * 0.34, s * bulk / 1.2, s * 0.07); // belt
    // pauldrons
    body(main);
    ctx.beginPath(); ctx.arc(-s * 0.2, -s * 0.52, s * 0.11, 0, Math.PI * 2); ctx.fill();
    ctx.beginPath(); ctx.arc(s * 0.2, -s * 0.52, s * 0.11, 0, Math.PI * 2); ctx.fill();
    // head + helm
    body(skin); ctx.beginPath(); ctx.arc(0, -s * 0.64, s * 0.13, 0, Math.PI * 2); ctx.fill();
    body(enemy ? '#3a2a24' : '#b8c4d4');
    ctx.beginPath(); ctx.arc(0, -s * 0.66, s * 0.145, Math.PI, Math.PI * 2); ctx.fill();
    ctx.fillRect(-s * 0.145, -s * 0.68, s * 0.29, s * 0.05);
    if (unit.cls === 'knight') { // plume
      body('#c8452c');
      ctx.beginPath(); ctx.moveTo(0, -s * 0.8); ctx.quadraticCurveTo(-s * 0.22, -s * 0.86, -s * 0.26, -s * 0.62);
      ctx.quadraticCurveTo(-s * 0.1, -s * 0.72, 0, -s * 0.72); ctx.closePath(); ctx.fill();
      // tower shield with banner mark
      body('#2e5490'); ctx.strokeStyle = accent; ctx.lineWidth = s * 0.03;
      ctx.beginPath();
      ctx.moveTo(s * 0.14, -s * 0.56); ctx.lineTo(s * 0.38, -s * 0.56); ctx.lineTo(s * 0.38, -s * 0.16);
      ctx.quadraticCurveTo(s * 0.38, -s * 0.02, s * 0.26, 0); ctx.quadraticCurveTo(s * 0.14, -s * 0.02, s * 0.14, -s * 0.16);
      ctx.closePath(); ctx.fill(); ctx.stroke();
      body(accent);
      ctx.beginPath(); ctx.moveTo(s * 0.26, -s * 0.46); ctx.lineTo(s * 0.32, -s * 0.3); ctx.lineTo(s * 0.2, -s * 0.3); ctx.closePath(); ctx.fill();
      // sword
      ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = s * 0.045; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(-s * 0.24, -s * 0.4); ctx.lineTo(-s * 0.4, -s * 0.68); ctx.stroke();
    } else { // horns + big axe / war-maul
      body('#d8cbb2');
      for (const dir of [-1, 1]) {
        ctx.beginPath(); ctx.moveTo(dir * s * 0.12, -s * 0.72);
        ctx.quadraticCurveTo(dir * s * 0.3, -s * 0.8, dir * s * 0.3, -s * 0.58);
        ctx.quadraticCurveTo(dir * s * 0.2, -s * 0.66, dir * s * 0.12, -s * 0.62); ctx.closePath(); ctx.fill();
      }
      ctx.strokeStyle = '#5a4030'; ctx.lineWidth = s * 0.05; ctx.lineCap = 'round';
      ctx.beginPath(); ctx.moveTo(s * 0.26, -s * 0.18); ctx.lineTo(s * 0.42, -s * 0.72); ctx.stroke();
      body('#9aa4b2');
      ctx.beginPath(); ctx.moveTo(s * 0.42, -s * 0.78); ctx.quadraticCurveTo(s * 0.62, -s * 0.62, s * 0.44, -s * 0.42);
      ctx.quadraticCurveTo(s * 0.36, -s * 0.6, s * 0.42, -s * 0.78); ctx.fill();
      if (unit.cls === 'warlord') { body(accent); ctx.beginPath(); ctx.arc(0, -s * 0.42, s * 0.07, 0, Math.PI * 2); ctx.fill(); }
    }
  } else if (unit.cls === 'archer' || unit.cls === 'skirmisher') {
    body(accent); // cloak flowing behind
    ctx.beginPath(); ctx.moveTo(-s * 0.08, -s * 0.56); ctx.quadraticCurveTo(-s * 0.34, -s * 0.34, -s * 0.3, -s * 0.02);
    ctx.lineTo(-s * 0.1, -s * 0.02); ctx.closePath(); ctx.fill();
    body(main); // tunic
    ctx.beginPath(); ctx.moveTo(-s * 0.19, -s * 0.04); ctx.lineTo(-s * 0.15, -s * 0.54); ctx.lineTo(s * 0.15, -s * 0.54); ctx.lineTo(s * 0.19, -s * 0.04); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = flash > 0.4 ? '#fff' : main; ctx.lineWidth = s * 0.09; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s * 0.1, -s * 0.46); ctx.lineTo(s * 0.3, -s * 0.42); ctx.stroke();
    body(accent); ctx.fillRect(-s * 0.14, -s * 0.3, s * 0.28, s * 0.06);
    body(skin); ctx.beginPath(); ctx.arc(0, -s * 0.65, s * 0.12, 0, Math.PI * 2); ctx.fill();
    body(main); // hood
    ctx.beginPath(); ctx.arc(0, -s * 0.66, s * 0.155, Math.PI * 0.95, Math.PI * 2.05); ctx.lineTo(s * 0.1, -s * 0.52); ctx.lineTo(-s * 0.14, -s * 0.52); ctx.closePath(); ctx.fill();
    // longbow held forward
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = s * 0.04; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.arc(s * 0.1, -s * 0.42, s * 0.34, -Math.PI * 0.42, Math.PI * 0.42); ctx.stroke();
    ctx.strokeStyle = 'rgba(240,240,230,0.9)'; ctx.lineWidth = 1.5;
    const bx = s * 0.1 + Math.cos(Math.PI * 0.42) * s * 0.34, by = Math.sin(Math.PI * 0.42) * s * 0.34;
    ctx.beginPath(); ctx.moveTo(bx, -s * 0.42 - by); ctx.lineTo(bx, -s * 0.42 + by); ctx.stroke();
    // quiver
    body(accent); ctx.save(); ctx.translate(-s * 0.16, -s * 0.44); ctx.rotate(0.4); ctx.fillRect(-s * 0.04, -s * 0.14, s * 0.08, s * 0.26); ctx.restore();
  } else if (unit.cls === 'mage' || unit.cls === 'hexer') {
    body(main); // flowing robe
    ctx.beginPath(); ctx.moveTo(-s * 0.27, -s * 0.02); ctx.quadraticCurveTo(-s * 0.15, -s * 0.5, -s * 0.12, -s * 0.56);
    ctx.lineTo(s * 0.12, -s * 0.56); ctx.quadraticCurveTo(s * 0.16, -s * 0.4, s * 0.27, -s * 0.02); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = flash > 0.4 ? '#fff' : main; ctx.lineWidth = s * 0.1; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s * 0.08, -s * 0.46); ctx.lineTo(s * 0.27, -s * 0.34); ctx.stroke();
    body(accent); ctx.fillRect(-s * 0.13, -s * 0.32, s * 0.26, s * 0.06);
    body(skin); ctx.beginPath(); ctx.arc(0, -s * 0.65, s * 0.115, 0, Math.PI * 2); ctx.fill();
    body(main); // pointed hat, bent tip
    ctx.beginPath(); ctx.moveTo(-s * 0.2, -s * 0.7); ctx.lineTo(s * 0.2, -s * 0.7);
    ctx.quadraticCurveTo(s * 0.08, -s * 0.92, s * 0.24, -s * 1.0);
    ctx.quadraticCurveTo(s * 0.02, -s * 0.94, -s * 0.04, -s * 0.72); ctx.closePath(); ctx.fill();
    body(accent); ctx.fillRect(-s * 0.2, -s * 0.73, s * 0.4, s * 0.05);
    // staff with glowing orb
    ctx.strokeStyle = '#5a4030'; ctx.lineWidth = s * 0.04; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s * 0.24, 0); ctx.lineTo(s * 0.3, -s * 0.78); ctx.stroke();
    const pulse = 0.75 + Math.sin(Date.now() / 300) * 0.25;
    ctx.fillStyle = flash > 0.4 ? '#fff' : accent;
    ctx.globalAlpha = pulse;
    ctx.beginPath(); ctx.arc(s * 0.31, -s * 0.84, s * 0.09, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 0.3;
    ctx.beginPath(); ctx.arc(s * 0.31, -s * 0.84, s * 0.15, 0, Math.PI * 2); ctx.fill();
    ctx.globalAlpha = 1;
  } else if (unit.cls === 'cleric') {
    body(main); // white robe, gold trim
    ctx.beginPath(); ctx.moveTo(-s * 0.23, 0); ctx.quadraticCurveTo(-s * 0.13, -s * 0.5, -s * 0.1, -s * 0.56);
    ctx.lineTo(s * 0.1, -s * 0.56); ctx.quadraticCurveTo(s * 0.13, -s * 0.5, s * 0.23, 0); ctx.closePath(); ctx.fill();
    body(accent);
    ctx.beginPath(); ctx.arc(0, -s * 0.4, s * 0.07, 0, Math.PI * 2); ctx.fill(); // sun emblem
    ctx.strokeStyle = flash > 0.4 ? '#fff' : accent; ctx.lineWidth = s * 0.025;
    for (let i = 0; i < 8; i++) {
      const a = i * Math.PI / 4;
      ctx.beginPath(); ctx.moveTo(Math.cos(a) * s * 0.09, -s * 0.4 + Math.sin(a) * s * 0.09);
      ctx.lineTo(Math.cos(a) * s * 0.13, -s * 0.4 + Math.sin(a) * s * 0.13); ctx.stroke();
    }
    body(skin); ctx.beginPath(); ctx.arc(0, -s * 0.66, s * 0.12, 0, Math.PI * 2); ctx.fill();
    body('#8a5a34'); // hair
    ctx.beginPath(); ctx.arc(0, -s * 0.68, s * 0.13, Math.PI, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = flash > 0.4 ? '#fff' : '#f5c84a'; ctx.lineWidth = s * 0.035; // halo
    ctx.beginPath(); ctx.ellipse(0, -s * 0.86, s * 0.14, s * 0.045, 0, 0, Math.PI * 2); ctx.stroke();
    // mace
    ctx.strokeStyle = '#7a5230'; ctx.lineWidth = s * 0.04; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s * 0.2, -s * 0.3); ctx.lineTo(s * 0.32, -s * 0.58); ctx.stroke();
    body('#c8a83a'); ctx.beginPath(); ctx.arc(s * 0.34, -s * 0.62, s * 0.08, 0, Math.PI * 2); ctx.fill();
  } else { // rogue: low crouch, twin daggers, scarf
    body(main);
    ctx.beginPath(); ctx.moveTo(-s * 0.2, 0); ctx.quadraticCurveTo(-s * 0.22, -s * 0.42, -s * 0.08, -s * 0.5);
    ctx.lineTo(s * 0.12, -s * 0.5); ctx.quadraticCurveTo(s * 0.2, -s * 0.3, s * 0.16, 0); ctx.closePath(); ctx.fill();
    body(skin); ctx.beginPath(); ctx.arc(s * 0.02, -s * 0.6, s * 0.115, 0, Math.PI * 2); ctx.fill();
    body(main); // hood
    ctx.beginPath(); ctx.arc(s * 0.02, -s * 0.61, s * 0.15, Math.PI * 0.9, Math.PI * 2.1); ctx.lineTo(s * 0.14, -s * 0.48); ctx.lineTo(-s * 0.12, -s * 0.48); ctx.closePath(); ctx.fill();
    body(accent); // scarf tails
    ctx.beginPath(); ctx.moveTo(-s * 0.06, -s * 0.5); ctx.quadraticCurveTo(-s * 0.34, -s * 0.44, -s * 0.38, -s * 0.28);
    ctx.quadraticCurveTo(-s * 0.2, -s * 0.34, -s * 0.04, -s * 0.4); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#dfe6ee'; ctx.lineWidth = s * 0.04; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(s * 0.16, -s * 0.34); ctx.lineTo(s * 0.34, -s * 0.46); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-s * 0.14, -s * 0.3); ctx.lineTo(-s * 0.3, -s * 0.2); ctx.stroke();
  }
  // eyes
  ctx.fillStyle = '#241a14';
  ctx.beginPath(); ctx.arc(s * 0.045, -s * (unit.cls === 'rogue' ? 0.6 : 0.65), s * 0.018 + 0.6, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
}
