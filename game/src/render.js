// Lantern Labyrinth — all drawing. drawGame(ctx, state, w, h) renders the
// whole screen on any Canvas-2D-like context: the browser passes its real
// canvas, the screenshot script passes a Node canvas with a simulated state,
// so the screenshots are renders of this exact code.

import { cellIndex } from './maze.js';
import {
  LEVELS, formatTime, shardsTaken, exitOpen, exploredShare, parSteps,
} from './state.js';

export const PALETTE = {
  night: '#0a1c26',
  panel: '#102a38',
  panelEdge: '#1e4a5e',
  hedge: '#1d6b4a',
  hedgeTop: '#2e9e68',
  hedgeDark: '#14402c',
  path: '#e9d9a6',
  pathDim: '#8fa3a0',
  pathExplored: '#f4e3ae',
  ink: '#f7efda',
  muted: '#a8c4c9',
  gold: '#ffc94d',
  goldDeep: '#e08a1e',
  shard: '#7fe7ff',
  trail: 'rgba(224,138,30,0.55)',
};

export function layout(w, h, maze) {
  const sidebarW = Math.min(340, Math.max(260, w * 0.27));
  const mazeAreaW = w - sidebarW - 36;
  const mazeAreaH = h - 36;
  const cell = Math.floor(Math.min(mazeAreaW / maze.cols, mazeAreaH / maze.rows));
  const mazeW = cell * maze.cols;
  const mazeH = cell * maze.rows;
  const mazeX = 18 + Math.floor((mazeAreaW - mazeW) / 2);
  const mazeY = 18 + Math.floor((mazeAreaH - mazeH) / 2);
  const sideX = w - sidebarW - 18;
  return {
    w, h, cell, mazeX, mazeY, mazeW, mazeH, sideX, sidebarW,
    minimap: { x: sideX + 16, y: 318, w: sidebarW - 32, h: 196 },
    buttons: {
      hint: { x: sideX + 16, y: h - 168, w: (sidebarW - 44) / 2, h: 46, label: 'Hint (H)' },
      restart: { x: sideX + 28 + (sidebarW - 44) / 2, y: h - 168, w: (sidebarW - 44) / 2, h: 46, label: 'Restart (R)' },
      menu: { x: sideX + 16, y: h - 110, w: (sidebarW - 44) / 2, h: 46, label: 'Levels' },
      sound: { x: sideX + 28 + (sidebarW - 44) / 2, y: h - 110, w: (sidebarW - 44) / 2, h: 46, label: 'Sound (M)' },
    },
  };
}

export function cellAtPoint(lay, maze, px, py) {
  const x = Math.floor((px - lay.mazeX) / lay.cell);
  const y = Math.floor((py - lay.mazeY) / lay.cell);
  if (x < 0 || y < 0 || x >= maze.cols || y >= maze.rows) return null;
  return { x, y };
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function text(ctx, value, x, y, size, color, align = 'left', weight = '700') {
  ctx.fillStyle = color;
  ctx.font = `${weight} ${size}px Georgia, 'Times New Roman', serif`;
  ctx.textAlign = align;
  ctx.textBaseline = 'middle';
  ctx.fillText(value, x, y);
}

export function drawGame(ctx, state, w, h) {
  const lay = layout(w, h, state.maze);
  ctx.fillStyle = PALETTE.night;
  ctx.fillRect(0, 0, w, h);
  drawStars(ctx, w, h, state.seed);
  drawMaze(ctx, state, lay);
  drawSidebar(ctx, state, lay);
  if (state.screen === 'menu') drawMenu(ctx, state, lay);
  if (state.screen === 'paused') drawPaused(ctx, lay);
  if (state.screen === 'won') drawWin(ctx, state, lay);
  return lay;
}

function drawStars(ctx, w, h, seed) {
  let a = seed >>> 0;
  const rand = () => {
    a = (Math.imul(a, 1664525) + 1013904223) >>> 0;
    return a / 4294967296;
  };
  ctx.fillStyle = 'rgba(247,239,218,0.5)';
  for (let i = 0; i < 90; i++) {
    const x = rand() * w;
    const y = rand() * h;
    const r = rand() * 1.6 + 0.4;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

export function drawMaze(ctx, state, lay) {
  const { maze } = state;
  const { cell, mazeX, mazeY } = lay;
  const shake = state.bumpShake > 0 ? Math.sin(state.bumpShake * 22) * 3 * state.bumpShake : 0;

  ctx.save();
  ctx.translate(shake, 0);
  // Garden bed under the maze.
  ctx.fillStyle = PALETTE.hedgeDark;
  roundRect(ctx, mazeX - 10, mazeY - 10, lay.mazeW + 20, lay.mazeH + 20, 14);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  // Corridor floors: warm where explored, cool and dim where still unknown.
  for (const c of maze.cells) {
    const explored = state.explored.has(cellIndex(maze, c.x, c.y));
    ctx.fillStyle = explored ? PALETTE.pathExplored : PALETTE.pathDim;
    ctx.fillRect(mazeX + c.x * cell, mazeY + c.y * cell, cell, cell);
  }

  // Breadcrumb trail of where the lantern has walked.
  ctx.fillStyle = PALETTE.trail;
  for (const p of state.trail) {
    ctx.beginPath();
    ctx.arc(mazeX + (p.x + 0.5) * cell, mazeY + (p.y + 0.5) * cell, Math.max(2, cell * 0.09), 0, Math.PI * 2);
    ctx.fill();
  }

  drawExitGate(ctx, state, lay);
  for (const shard of state.shards) {
    if (!shard.taken) drawShard(ctx, lay, shard);
  }
  drawHintThread(ctx, state, lay);
  drawHedges(ctx, state, lay);
  drawLanternPlayer(ctx, state, lay);
  ctx.restore();
}

function drawHedges(ctx, state, lay) {
  const { maze } = state;
  const { cell, mazeX, mazeY } = lay;
  const thick = Math.max(4, cell * 0.24);
  ctx.lineCap = 'round';
  for (const c of maze.cells) {
    const x0 = mazeX + c.x * cell;
    const y0 = mazeY + c.y * cell;
    const segments = [];
    if (c.walls[0]) segments.push([x0, y0, x0 + cell, y0]);
    if (c.walls[3]) segments.push([x0, y0, x0, y0 + cell]);
    if (c.y === maze.rows - 1 && c.walls[2]) segments.push([x0, y0 + cell, x0 + cell, y0 + cell]);
    if (c.x === maze.cols - 1 && c.walls[1]) segments.push([x0 + cell, y0, x0 + cell, y0 + cell]);
    for (const [x1, y1, x2, y2] of segments) {
      ctx.strokeStyle = PALETTE.hedge;
      ctx.lineWidth = thick;
      ctx.beginPath(); ctx.moveTo(x1, y1); ctx.lineTo(x2, y2); ctx.stroke();
      ctx.strokeStyle = PALETTE.hedgeTop;
      ctx.lineWidth = Math.max(2, thick * 0.38);
      ctx.beginPath(); ctx.moveTo(x1, y1 - thick * 0.18); ctx.lineTo(x2, y2 - thick * 0.18); ctx.stroke();
    }
  }
}

function drawExitGate(ctx, state, lay) {
  const { cell, mazeX, mazeY } = lay;
  const cx = mazeX + (state.exit.x + 0.5) * cell;
  const cy = mazeY + (state.exit.y + 0.5) * cell;
  const open = exitOpen(state);
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.7);
  glow.addColorStop(0, open ? 'rgba(255,201,77,0.85)' : 'rgba(255,201,77,0.35)');
  glow.addColorStop(1, 'rgba(255,201,77,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 1.7, cy - cell * 1.7, cell * 3.4, cell * 3.4);
  // Gate posts and arch.
  ctx.fillStyle = PALETTE.goldDeep;
  const pw = Math.max(3, cell * 0.14);
  ctx.fillRect(cx - cell * 0.34, cy - cell * 0.34, pw, cell * 0.72);
  ctx.fillRect(cx + cell * 0.34 - pw, cy - cell * 0.34, pw, cell * 0.72);
  ctx.fillStyle = PALETTE.gold;
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.3, cell * 0.36, Math.PI, 0);
  ctx.lineTo(cx + cell * 0.36, cy - cell * 0.16);
  ctx.lineTo(cx - cell * 0.36, cy - cell * 0.16);
  ctx.closePath();
  ctx.fill();
  // Door: bright when open, barred while shards are missing.
  ctx.fillStyle = open ? '#fff3c4' : '#7a5a33';
  ctx.fillRect(cx - cell * 0.24, cy - cell * 0.14, cell * 0.48, cell * 0.52);
  if (!open) {
    ctx.strokeStyle = '#4c3a20';
    ctx.lineWidth = Math.max(2, cell * 0.07);
    for (let i = -1; i <= 1; i++) {
      ctx.beginPath();
      ctx.moveTo(cx + i * cell * 0.15, cy - cell * 0.14);
      ctx.lineTo(cx + i * cell * 0.15, cy + cell * 0.38);
      ctx.stroke();
    }
  }
  // EXIT label on a dark pill so it stays readable in any corner cell.
  const labelW = Math.max(34, cell * 0.92);
  const labelH = Math.max(15, cell * 0.4);
  const labelY = Math.min(cy + cell * 0.52, mazeY + state.maze.rows * cell - labelH / 2 - 2);
  ctx.fillStyle = 'rgba(10,28,38,0.88)';
  roundRect(ctx, cx - labelW / 2, labelY - labelH / 2, labelW, labelH, labelH / 2);
  ctx.fill();
  text(ctx, 'EXIT', cx, labelY + 1, Math.max(10, cell * 0.32), PALETTE.gold, 'center', '900');
}

function drawShard(ctx, lay, shard) {
  const { cell, mazeX, mazeY } = lay;
  const cx = mazeX + (shard.x + 0.5) * cell;
  const cy = mazeY + (shard.y + 0.5) * cell;
  const r = cell * 0.26;
  const glow = ctx.createRadialGradient(cx, cy, 1, cx, cy, cell * 0.85);
  glow.addColorStop(0, 'rgba(127,231,255,0.75)');
  glow.addColorStop(1, 'rgba(127,231,255,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 0.85, cy - cell * 0.85, cell * 1.7, cell * 1.7);
  ctx.fillStyle = PALETTE.shard;
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.72, cy);
  ctx.lineTo(cx, cy + r);
  ctx.lineTo(cx - r * 0.72, cy);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#e8fbff';
  ctx.beginPath();
  ctx.moveTo(cx, cy - r);
  ctx.lineTo(cx + r * 0.72, cy);
  ctx.lineTo(cx, cy);
  ctx.closePath();
  ctx.fill();
}

function drawHintThread(ctx, state, lay) {
  if (!state.hintPath || state.hintPath.length === 0) return;
  if (state.screen === 'playing' && state.elapsed > state.hintUntil) return;
  const { cell, mazeX, mazeY } = lay;
  ctx.strokeStyle = PALETTE.gold;
  ctx.lineWidth = Math.max(3, cell * 0.14);
  ctx.lineCap = 'round';
  ctx.setLineDash([cell * 0.28, cell * 0.2]);
  ctx.beginPath();
  ctx.moveTo(mazeX + (state.drawPlayer.x + 0.5) * cell, mazeY + (state.drawPlayer.y + 0.5) * cell);
  for (const p of state.hintPath) {
    ctx.lineTo(mazeX + (p.x + 0.5) * cell, mazeY + (p.y + 0.5) * cell);
  }
  ctx.stroke();
  ctx.setLineDash([]);
}

function drawLanternPlayer(ctx, state, lay) {
  const { cell, mazeX, mazeY } = lay;
  const cx = mazeX + (state.drawPlayer.x + 0.5) * cell;
  const cy = mazeY + (state.drawPlayer.y + 0.5) * cell;
  const flicker = 1 + Math.sin(state.elapsed * 9) * 0.05;
  const glow = ctx.createRadialGradient(cx, cy, 2, cx, cy, cell * 1.9 * flicker);
  glow.addColorStop(0, 'rgba(255,190,80,0.8)');
  glow.addColorStop(1, 'rgba(255,190,80,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(cx - cell * 2, cy - cell * 2, cell * 4, cell * 4);
  // Little hooded keeper carrying the lantern.
  ctx.fillStyle = '#274b73';
  ctx.beginPath();
  ctx.arc(cx, cy + cell * 0.08, cell * 0.3, Math.PI, 0);
  ctx.lineTo(cx + cell * 0.3, cy + cell * 0.36);
  ctx.lineTo(cx - cell * 0.3, cy + cell * 0.36);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = '#f2c894';
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.05, cell * 0.17, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = '#1d3a5c';
  ctx.beginPath();
  ctx.arc(cx, cy - cell * 0.13, cell * 0.19, Math.PI, 0);
  ctx.fill();
  // Lantern in front, toward the facing direction.
  const facingOffset = {
    east: [cell * 0.34, cell * 0.12], west: [-cell * 0.34, cell * 0.12],
    north: [cell * 0.2, -cell * 0.3], south: [cell * 0.2, cell * 0.34],
  }[state.facing] || [cell * 0.34, cell * 0.12];
  const lx = cx + facingOffset[0];
  const ly = cy + facingOffset[1];
  ctx.fillStyle = '#5c3d14';
  ctx.fillRect(lx - cell * 0.11, ly - cell * 0.16, cell * 0.22, cell * 0.32);
  ctx.fillStyle = '#ffd873';
  ctx.fillRect(lx - cell * 0.07, ly - cell * 0.11, cell * 0.14, cell * 0.22);
}

export function drawSidebar(ctx, state, lay) {
  const x = lay.sideX;
  const w = lay.sidebarW;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, 18, w, lay.h - 36, 16);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 2;
  ctx.stroke();

  text(ctx, 'LANTERN', x + w / 2, 52, 30, PALETTE.gold, 'center', '900');
  text(ctx, 'LABYRINTH', x + w / 2, 84, 30, PALETTE.ink, 'center', '900');
  text(ctx, `Level ${state.levelIndex + 1} · ${state.level.name}`, x + w / 2, 116, 17, PALETTE.muted, 'center');

  // The timed, counted run: clock and steps, big enough to read at a glance.
  drawStat(ctx, x + 16, 138, (w - 44) / 2, 'TIME', formatTime(state.elapsed));
  drawStat(ctx, x + 28 + (w - 44) / 2, 138, (w - 44) / 2, 'STEPS', String(state.steps));
  drawStat(ctx, x + 16, 216, (w - 44) / 2, 'SHARDS', `${shardsTaken(state)} / ${state.shards.length}`);
  drawStat(ctx, x + 28 + (w - 44) / 2, 216, (w - 44) / 2, 'HINTS', String(state.hintsLeft));
  text(ctx, exitOpen(state) ? 'Golden gate: OPEN' : 'Golden gate: sealed — find shards',
    x + w / 2, 298, 16, exitOpen(state) ? PALETTE.gold : PALETTE.muted, 'center');

  drawMinimap(ctx, state, lay);
  const share = Math.round(exploredShare(state) * 100);
  text(ctx, `Map explored ${share}%`, x + w / 2, lay.minimap.y + lay.minimap.h + 20, 16, PALETTE.muted, 'center');

  if (state.message) {
    wrapText(ctx, state.message, x + 18, lay.h - 232, w - 36, 17, PALETTE.ink);
  }
  for (const [name, button] of Object.entries(lay.buttons)) {
    const label = name === 'sound' ? (state.soundOn ? 'Sound: on' : 'Sound: off') : button.label;
    drawButton(ctx, button, label, name === 'hint' && state.hintsLeft <= 0);
  }
  text(ctx, 'Arrows / WASD · click a corridor to walk', x + w / 2, lay.h - 40, 14, PALETTE.muted, 'center', '400');
}

function drawStat(ctx, x, y, w, label, value) {
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  roundRect(ctx, x, y, w, 64, 10);
  ctx.fill();
  text(ctx, label, x + w / 2, y + 17, 13, PALETTE.muted, 'center', '700');
  text(ctx, value, x + w / 2, y + 43, 30, PALETTE.ink, 'center', '900');
}

export function drawMinimap(ctx, state, lay) {
  const { maze } = state;
  const box = lay.minimap;
  ctx.fillStyle = '#07141c';
  roundRect(ctx, box.x, box.y, box.w, box.h, 10);
  ctx.fill();
  ctx.strokeStyle = PALETTE.panelEdge;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, 'MAP — fills as you explore', box.x + box.w / 2, box.y + 16, 13, PALETTE.muted, 'center');
  const innerY = box.y + 30;
  const innerH = box.h - 40;
  const cw = Math.min((box.w - 20) / maze.cols, innerH / maze.rows);
  const ox = box.x + (box.w - cw * maze.cols) / 2;
  const oy = innerY + (innerH - cw * maze.rows) / 2;
  for (const c of maze.cells) {
    if (!state.explored.has(cellIndex(maze, c.x, c.y))) continue;
    ctx.fillStyle = PALETTE.path;
    ctx.fillRect(ox + c.x * cw, oy + c.y * cw, cw, cw);
    ctx.strokeStyle = PALETTE.hedgeDark;
    ctx.lineWidth = Math.max(1, cw * 0.22);
    ctx.beginPath();
    if (c.walls[0]) { ctx.moveTo(ox + c.x * cw, oy + c.y * cw); ctx.lineTo(ox + (c.x + 1) * cw, oy + c.y * cw); }
    if (c.walls[3]) { ctx.moveTo(ox + c.x * cw, oy + c.y * cw); ctx.lineTo(ox + c.x * cw, oy + (c.y + 1) * cw); }
    if (c.walls[2]) { ctx.moveTo(ox + c.x * cw, oy + (c.y + 1) * cw); ctx.lineTo(ox + (c.x + 1) * cw, oy + (c.y + 1) * cw); }
    if (c.walls[1]) { ctx.moveTo(ox + (c.x + 1) * cw, oy + c.y * cw); ctx.lineTo(ox + (c.x + 1) * cw, oy + (c.y + 1) * cw); }
    ctx.stroke();
  }
  // Shards and gate appear on the map once their cell has been explored;
  // the gate beacon is always faintly marked so the goal is worth finding.
  for (const shard of state.shards) {
    if (shard.taken || !state.explored.has(cellIndex(maze, shard.x, shard.y))) continue;
    ctx.fillStyle = PALETTE.shard;
    ctx.beginPath();
    ctx.arc(ox + (shard.x + 0.5) * cw, oy + (shard.y + 0.5) * cw, Math.max(2.5, cw * 0.3), 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.fillStyle = PALETTE.gold;
  ctx.fillRect(ox + state.exit.x * cw + cw * 0.15, oy + state.exit.y * cw + cw * 0.15, cw * 0.7, cw * 0.7);
  ctx.fillStyle = '#ff8a3d';
  ctx.beginPath();
  ctx.arc(ox + (state.player.x + 0.5) * cw, oy + (state.player.y + 0.5) * cw, Math.max(3, cw * 0.38), 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#fff3c4';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawButton(ctx, button, label, disabled = false) {
  ctx.fillStyle = disabled ? '#1a3442' : '#1e4a5e';
  roundRect(ctx, button.x, button.y, button.w, button.h, 10);
  ctx.fill();
  ctx.strokeStyle = disabled ? '#274b5c' : PALETTE.goldDeep;
  ctx.lineWidth = 1.5;
  ctx.stroke();
  text(ctx, label, button.x + button.w / 2, button.y + button.h / 2, 17,
    disabled ? PALETTE.muted : PALETTE.ink, 'center');
}

function wrapText(ctx, value, x, y, maxWidth, size, color) {
  ctx.font = `400 ${size}px Georgia, 'Times New Roman', serif`;
  const words = value.split(' ');
  const lines = [];
  let line = '';
  for (const word of words) {
    const trial = line ? `${line} ${word}` : word;
    if (ctx.measureText(trial).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else line = trial;
  }
  if (line) lines.push(line);
  lines.slice(0, 3).forEach((l, i) => text(ctx, l, x, y + i * (size + 5), size, color, 'left', '400'));
}

function overlayPanel(ctx, lay, w, h) {
  ctx.fillStyle = 'rgba(4,14,20,0.72)';
  ctx.fillRect(0, 0, lay.sideX - 9, lay.h);
  const x = lay.mazeX + (lay.mazeW - w) / 2;
  const y = (lay.h - h) / 2;
  ctx.fillStyle = PALETTE.panel;
  roundRect(ctx, x, y, w, h, 18);
  ctx.fill();
  ctx.strokeStyle = PALETTE.goldDeep;
  ctx.lineWidth = 2;
  ctx.stroke();
  return { x, y, w, h };
}

export function menuLevelButtons(lay) {
  const panelW = Math.min(560, lay.mazeW - 40);
  const panelX = lay.mazeX + (lay.mazeW - panelW) / 2;
  const panelY = (lay.h - 470) / 2;
  return LEVELS.map((level, i) => ({
    levelIndex: i,
    x: panelX + 40,
    y: panelY + 196 + i * 50,
    w: panelW - 80,
    h: 40,
    label: `${i + 1}. ${level.name} — ${level.cols}×${level.rows}, ${level.shards} shards`,
  }));
}

function drawMenu(ctx, state, lay) {
  const panel = overlayPanel(ctx, lay, Math.min(560, lay.mazeW - 40), 470);
  const cx = panel.x + panel.w / 2;
  text(ctx, 'Lantern Labyrinth', cx, panel.y + 52, 42, PALETTE.gold, 'center', '900');
  wrapText(ctx, 'Carry your lantern through the night hedges. Gather every moon shard to unseal the golden gate, then escape — against the clock, counting every step.',
    panel.x + 44, panel.y + 96, panel.w - 88, 18, PALETTE.ink);
  text(ctx, 'Choose a level (or press 1–5):', cx, panel.y + 172, 17, PALETTE.muted, 'center');
  for (const button of menuLevelButtons(lay)) {
    drawButton(ctx, button, button.label, false);
  }
  text(ctx, 'Arrows / WASD move · click a corridor to walk there · H hint (+5s)',
    cx, panel.y + 452, 15, PALETTE.muted, 'center', '400');
}

function drawPaused(ctx, lay) {
  const panel = overlayPanel(ctx, lay, 360, 170);
  const cx = panel.x + panel.w / 2;
  text(ctx, 'Paused', cx, panel.y + 58, 36, PALETTE.gold, 'center', '900');
  text(ctx, 'Press P or click the maze to continue', cx, panel.y + 112, 17, PALETTE.ink, 'center', '400');
}

export function winNextButton(lay) {
  const panelW = Math.min(520, lay.mazeW - 40);
  const panelX = lay.mazeX + (lay.mazeW - panelW) / 2;
  const panelY = (lay.h - 430) / 2;
  return { x: panelX + 60, y: panelY + 338, w: panelW - 120, h: 52, label: 'Next level (Enter)' };
}

function drawWin(ctx, state, lay) {
  const panel = overlayPanel(ctx, lay, Math.min(520, lay.mazeW - 40), 430);
  const cx = panel.x + panel.w / 2;
  text(ctx, 'The gate opens!', cx, panel.y + 54, 40, PALETTE.gold, 'center', '900');
  const stars = '★★★'.slice(0, state.stars) + '☆☆☆'.slice(0, 3 - state.stars);
  text(ctx, stars, cx, panel.y + 106, 44, PALETTE.gold, 'center', '900');
  const rows = [
    ['Time', formatTime(state.elapsed)],
    ['Steps', `${state.steps}  (par ${parSteps(state)})`],
    ['Shards', `${shardsTaken(state)} / ${state.shards.length}`],
    ['Map explored', `${Math.round(exploredShare(state) * 100)}%`],
    ['Score', String(state.score)],
  ];
  rows.forEach(([label, value], i) => {
    const y = panel.y + 156 + i * 36;
    text(ctx, label, panel.x + 70, y, 19, PALETTE.muted, 'left', '400');
    text(ctx, value, panel.x + panel.w - 70, y, 21, PALETTE.ink, 'right', '900');
  });
  drawButton(ctx, winNextButton(lay),
    state.levelIndex >= LEVELS.length - 1 ? 'Play again (Enter)' : 'Next level (Enter)');
}
