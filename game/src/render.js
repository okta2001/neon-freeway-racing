// NEON FREEWAY — the look: a night skyline, a neon-edged road projected in
// pseudo-3D, vector cars with glowing tails, and a HUD that stays off the road.
import {
  CAMERA_DEPTH, CAMERA_HEIGHT, DRAW_DISTANCE, HEIGHT, LANES, LAPS,
  MAX_SPEED, PLAYER_Z, ROAD_WIDTH, SEGMENT_LENGTH, WIDTH,
} from './config.js';
import { mulberry32 } from './random.js';
import { segmentAt } from './track.js';
import { kmh, racePosition, SCREEN_COUNTDOWN, SCREEN_FINISH, SCREEN_OVER, SCREEN_PAUSE, SCREEN_PLAY, SCREEN_TITLE } from './world.js';

const HORIZON_Y = HEIGHT / 2;

function interpolate(a, b, t) {
  return a + (b - a) * t;
}

function exponentialFog(distance, density) {
  return 1 / Math.exp(distance * distance * density);
}

function polygon(ctx, x1, y1, x2, y2, x3, y3, x4, y4, color) {
  ctx.fillStyle = color;
  ctx.beginPath();
  ctx.moveTo(x1, y1);
  ctx.lineTo(x2, y2);
  ctx.lineTo(x3, y3);
  ctx.lineTo(x4, y4);
  ctx.closePath();
  ctx.fill();
}

function project(p, cameraX, cameraY, cameraZ) {
  p.camera.x = (p.world.x || 0) - cameraX;
  p.camera.y = (p.world.y || 0) - cameraY;
  p.camera.z = (p.world.z || 0) - cameraZ;
  p.screen.scale = CAMERA_DEPTH / p.camera.z;
  p.screen.x = Math.round(WIDTH / 2 + p.screen.scale * p.camera.x * (WIDTH / 2));
  p.screen.y = Math.round(HEIGHT / 2 - p.screen.scale * p.camera.y * (HEIGHT / 2));
  p.screen.w = Math.round(p.screen.scale * ROAD_WIDTH * (WIDTH / 2));
}

// ---- the night sky ---------------------------------------------------------

let skyCache = null;
function skyline(seed) {
  if (skyCache && skyCache.seed === seed) return skyCache;
  const random = mulberry32(seed * 101 + 7);
  const stars = [];
  for (let i = 0; i < 130; i += 1) {
    stars.push({ x: random() * WIDTH, y: random() * (HORIZON_Y - 70), r: 0.5 + random() * 1.4, tw: random() * 6.28 });
  }
  const far = [];
  let x = -20;
  while (x < WIDTH + 40) {
    const w = 26 + random() * 66;
    far.push({ x, w, h: 40 + random() * 110, windows: Math.floor(random() * 26) });
    x += w + 4 + random() * 18;
  }
  const near = [];
  x = -30;
  while (x < WIDTH + 60) {
    const w = 40 + random() * 90;
    near.push({ x, w, h: 70 + random() * 150, neon: ['#00f0ff', '#ff2bd6', '#ffd319'][Math.floor(random() * 3)], windows: Math.floor(random() * 40) });
    x += w + 10 + random() * 30;
  }
  skyCache = { seed, stars, far, near };
  return skyCache;
}

function renderSky(ctx, world, now) {
  const sky = ctx.createLinearGradient(0, 0, 0, HORIZON_Y);
  sky.addColorStop(0, '#05030f');
  sky.addColorStop(0.55, '#1b0b3d');
  sky.addColorStop(0.85, '#57204a');
  sky.addColorStop(1, '#ff7a3c');
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, WIDTH, HORIZON_Y + 1);

  const { stars, far, near } = skyline(world.seed);
  for (const star of stars) {
    ctx.globalAlpha = 0.35 + 0.65 * Math.abs(Math.sin(now * 0.7 + star.tw));
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(star.x, star.y, star.r, star.r);
  }
  ctx.globalAlpha = 1;

  // The moon, low and bright over the freeway, clear of the HUD bar.
  const moon = ctx.createRadialGradient(1120, 205, 8, 1120, 205, 80);
  moon.addColorStop(0, 'rgba(255,244,214,0.95)');
  moon.addColorStop(0.25, 'rgba(255,244,214,0.55)');
  moon.addColorStop(1, 'rgba(255,244,214,0)');
  ctx.fillStyle = moon;
  ctx.fillRect(1030, 115, 180, 180);
  ctx.fillStyle = '#fff4d6';
  ctx.beginPath();
  ctx.arc(1120, 205, 38, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = 'rgba(214,190,140,0.5)';
  ctx.beginPath();
  ctx.arc(1107, 194, 8, 0, Math.PI * 2);
  ctx.arc(1133, 216, 5, 0, Math.PI * 2);
  ctx.fill();

  for (const b of far) {
    ctx.fillStyle = '#150b33';
    ctx.fillRect(b.x, HORIZON_Y - b.h, b.w, b.h);
    ctx.fillStyle = 'rgba(255,211,25,0.5)';
    for (let i = 0; i < b.windows; i += 1) {
      const wx = b.x + 4 + ((i * 7) % Math.max(8, b.w - 8));
      const wy = HORIZON_Y - b.h + 6 + ((i * 11) % Math.max(10, b.h - 12));
      ctx.fillRect(wx, wy, 2, 3);
    }
  }
  const glow = ctx.createLinearGradient(0, HORIZON_Y - 40, 0, HORIZON_Y);
  glow.addColorStop(0, 'rgba(255,122,60,0)');
  glow.addColorStop(1, 'rgba(255,122,60,0.35)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, HORIZON_Y - 40, WIDTH, 40);
  for (const b of near) {
    ctx.fillStyle = '#0c0620';
    ctx.fillRect(b.x, HORIZON_Y - b.h, b.w, b.h);
    ctx.fillStyle = b.neon;
    ctx.globalAlpha = 0.85;
    ctx.fillRect(b.x, HORIZON_Y - b.h, b.w, 3);
    ctx.globalAlpha = 1;
    ctx.fillStyle = 'rgba(255,211,25,0.65)';
    for (let i = 0; i < b.windows; i += 1) {
      const wx = b.x + 5 + ((i * 9) % Math.max(10, b.w - 10));
      const wy = HORIZON_Y - b.h + 8 + ((i * 13) % Math.max(12, b.h - 16));
      ctx.fillRect(wx, wy, 2, 3);
    }
    if ((b.x | 0) % 3 === 0) {
      ctx.fillStyle = Math.sin(now * 2 + b.x) > 0 ? '#ff2b3c' : '#5a0e14';
      ctx.beginPath();
      ctx.arc(b.x + b.w / 2, HORIZON_Y - b.h - 5, 3, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

// ---- the road --------------------------------------------------------------

function renderSegment(ctx, segment, x1, y1, w1, x2, y2, w2, fog) {
  const light = segment.color === 'light';
  polygon(ctx, 0, y1, WIDTH, y1, WIDTH, y2, 0, y2, light ? '#0d0820' : '#0a0618');
  polygon(ctx, x1 - w1 * 1.18, y1, x1 + w1 * 1.18, y1, x2 + w2 * 1.18, y2, x2 - w2 * 1.18, y2, light ? '#ff2bd6' : '#e8e6ff');
  polygon(ctx, x1 - w1, y1, x1 + w1, y1, x2 + w2, y2, x2 - w2, y2, light ? '#241640' : '#17102e');
  if (light) {
    for (let lane = 1; lane < LANES; lane += 1) {
      const lx1 = x1 - w1 + (2 * w1 * lane) / LANES;
      const lx2 = x2 - w2 + (2 * w2 * lane) / LANES;
      polygon(ctx, lx1 - w1 * 0.012, y1, lx1 + w1 * 0.012, y1, lx2 + w2 * 0.012, y2, lx2 - w2 * 0.012, y2, '#00f0ff');
    }
  }
  if (segment.index === 0) {
    // The start/finish line: a checkered band across the road.
    const bandH = Math.max(2, (y1 - y2) * 0.4);
    for (let k = 0; k < 8; k += 1) {
      const cx1 = x1 - w1 + (2 * w1 * k) / 8;
      const cx2 = x1 - w1 + (2 * w1 * (k + 1)) / 8;
      ctx.fillStyle = k % 2 === 0 ? '#ffffff' : '#111111';
      ctx.fillRect(cx1, y1 - bandH, cx2 - cx1, bandH);
    }
  }
  if (fog > 0.01) {
    ctx.fillStyle = `rgba(16,6,32,${(fog * 0.8).toFixed(3)})`;
    ctx.fillRect(0, y2, WIDTH, y1 - y2);
  }
}

function drawLamp(ctx, x, y, w, h, clipY) {
  if (y - h >= clipY) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, WIDTH, clipY);
  ctx.clip();
  ctx.strokeStyle = '#2c2350';
  ctx.lineWidth = Math.max(2, w * 0.12);
  ctx.beginPath();
  ctx.moveTo(x, y);
  ctx.lineTo(x, y - h);
  ctx.stroke();
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = Math.max(2, w * 0.08);
  ctx.beginPath();
  ctx.moveTo(x, y - h);
  ctx.lineTo(x + w * 0.9, y - h * 0.96);
  ctx.stroke();
  const glow = ctx.createRadialGradient(x + w * 0.9, y - h * 0.96, 1, x + w * 0.9, y - h * 0.96, w * 1.6);
  glow.addColorStop(0, 'rgba(255,240,180,0.95)');
  glow.addColorStop(1, 'rgba(255,240,180,0)');
  ctx.fillStyle = glow;
  ctx.fillRect(x - w, y - h * 1.15, w * 3, h * 0.4);
  ctx.fillStyle = '#fff0b4';
  ctx.beginPath();
  ctx.arc(x + w * 0.9, y - h * 0.96, Math.max(2, w * 0.16), 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();
}

function drawBillboard(ctx, x, y, w, h, board, clipY) {
  if (y - h >= clipY) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, WIDTH, clipY);
  ctx.clip();
  ctx.fillStyle = '#0c0620';
  ctx.fillRect(x - w / 2, y - h, w, h);
  ctx.strokeStyle = board.color;
  ctx.lineWidth = Math.max(2, w * 0.012);
  ctx.strokeRect(x - w / 2, y - h, w, h);
  ctx.fillStyle = board.color;
  ctx.font = `900 ${Math.max(8, h * 0.22)}px 'Arial Black', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(board.text, x, y - h * 0.62);
  ctx.fillStyle = '#e8e6ff';
  ctx.font = `700 ${Math.max(7, h * 0.11)}px Arial, sans-serif`;
  ctx.fillText(board.sub, x, y - h * 0.28);
  ctx.restore();
}

function drawGantry(ctx, x, y, w, clipY) {
  const h = w * 0.32;
  if (y - h >= clipY) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, WIDTH, clipY);
  ctx.clip();
  const poleL = x - w * 0.58;
  const poleR = x + w * 0.52;
  ctx.fillStyle = '#1c1440';
  ctx.fillRect(poleL, y - h, w * 0.06, h);
  ctx.fillRect(poleR, y - h, w * 0.06, h);
  ctx.fillStyle = '#0c0620';
  ctx.fillRect(poleL, y - h, poleR - poleL + w * 0.06, h * 0.3);
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 3;
  ctx.strokeRect(poleL, y - h, poleR - poleL + w * 0.06, h * 0.3);
  for (let k = 0; k < 12; k += 1) {
    ctx.fillStyle = k % 2 === 0 ? '#ffffff' : '#111111';
    ctx.fillRect(poleL + (k * (poleR - poleL)) / 12, y - h * 0.7, (poleR - poleL) / 12, h * 0.08);
  }
  ctx.fillStyle = '#ffd319';
  ctx.font = `900 ${Math.max(10, h * 0.22)}px 'Arial Black', sans-serif`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('FINISH', x, y - h * 0.85);
  ctx.restore();
}

function renderSprite(ctx, segment, sprite, clipY) {
  const scale = segment.p1.screen.scale;
  if (!Number.isFinite(scale) || scale <= 0) return;
  // A sprite in a segment at or behind the camera would blow up to fill the
  // screen: it is behind the player, so it is not drawn at all.
  if (segment.p1.camera.z < 150) return;
  const destW = scale * sprite.worldW * (WIDTH / 2);
  if (destW > WIDTH) return;
  const destH = scale * sprite.worldH * (WIDTH / 2);
  const destX = segment.p1.screen.x + scale * sprite.worldX * (WIDTH / 2);
  const destY = segment.p1.screen.y;
  if (sprite.kind === 'lamp') drawLamp(ctx, destX, destY, destW, destH, clipY);
  else if (sprite.kind === 'billboard') drawBillboard(ctx, destX, destY, destW, destH, sprite.board, clipY);
  else if (sprite.kind === 'pylon') drawLamp(ctx, destX, destY, destW * 1.4, destH * 1.3, clipY);
  else if (sprite.kind === 'gantry') drawGantry(ctx, destX, destY, destW, clipY);
}

// ---- the cars --------------------------------------------------------------

/** A rear-view car, drawn with vector shapes: body, roof, spoiler, tail bar. */
export function drawCarShape(ctx, x, y, w, h, type, opts = {}) {
  const { brake = false, boosting = false, tilt = 0, bounce = 0, ghost = false } = opts;
  ctx.save();
  ctx.translate(x, y + bounce);
  ctx.rotate(tilt);
  if (ghost) ctx.globalAlpha = 0.35;
  const body = type.color;
  const dark = type.roof;
  // Underglow.
  ctx.fillStyle = 'rgba(0,240,255,0.28)';
  ctx.beginPath();
  ctx.ellipse(0, h * 0.06, w * 0.56, h * 0.08, 0, 0, Math.PI * 2);
  ctx.fill();
  // Wheels.
  ctx.fillStyle = '#05030a';
  ctx.fillRect(-w * 0.48, -h * 0.3, w * 0.1, h * 0.3);
  ctx.fillRect(w * 0.38, -h * 0.3, w * 0.1, h * 0.3);
  // Body.
  const grad = ctx.createLinearGradient(0, -h, 0, 0);
  grad.addColorStop(0, body);
  grad.addColorStop(1, dark);
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, 0);
  ctx.lineTo(-w * 0.46, -h * 0.62);
  ctx.lineTo(-w * 0.38, -h * 0.86);
  ctx.lineTo(w * 0.38, -h * 0.86);
  ctx.lineTo(w * 0.46, -h * 0.62);
  ctx.lineTo(w * 0.5, 0);
  ctx.closePath();
  ctx.fill();
  // Roof and rear window.
  ctx.fillStyle = dark;
  ctx.beginPath();
  ctx.moveTo(-w * 0.36, -h * 0.84);
  ctx.lineTo(-w * 0.3, -h * 1.02);
  ctx.lineTo(w * 0.3, -h * 1.02);
  ctx.lineTo(w * 0.36, -h * 0.84);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = 'rgba(10,16,40,0.9)';
  ctx.beginPath();
  ctx.moveTo(-w * 0.3, -h * 0.86);
  ctx.lineTo(-w * 0.26, -h * 0.99);
  ctx.lineTo(w * 0.26, -h * 0.99);
  ctx.lineTo(w * 0.3, -h * 0.86);
  ctx.closePath();
  ctx.fill();
  // Spoiler.
  ctx.fillStyle = dark;
  ctx.fillRect(-w * 0.44, -h * 1.08, w * 0.88, h * 0.07);
  ctx.fillStyle = body;
  ctx.fillRect(-w * 0.44, -h * 1.1, w * 0.88, h * 0.03);
  // Tail light bar.
  ctx.fillStyle = brake ? '#ff5b4d' : '#d21f2b';
  ctx.shadowColor = '#ff2b3c';
  ctx.shadowBlur = brake ? 26 : 12;
  ctx.fillRect(-w * 0.42, -h * 0.42, w * 0.84, h * 0.09);
  ctx.shadowBlur = 0;
  ctx.fillStyle = '#00f0ff';
  ctx.fillRect(-w * 0.42, -h * 0.33, w * 0.84, h * 0.025);
  // Nitro flame.
  if (boosting) {
    ctx.fillStyle = 'rgba(255,150,40,0.95)';
    ctx.beginPath();
    ctx.moveTo(-w * 0.2, 0);
    ctx.lineTo(-w * 0.1, h * (0.3 + Math.random() * 0.25));
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
    ctx.fillStyle = 'rgba(255,220,90,0.95)';
    ctx.beginPath();
    ctx.moveTo(w * 0.2, 0);
    ctx.lineTo(w * 0.1, h * (0.3 + Math.random() * 0.25));
    ctx.lineTo(0, 0);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();
}

function renderTrafficCar(ctx, segment, car, clipY) {
  const scale = segment.p1.screen.scale;
  if (!Number.isFinite(scale) || scale <= 0) return;
  // A car right on the camera would fill the screen: it is overlapping the
  // player's car, so it is not drawn as a separate sprite.
  if (segment.p1.camera.z < 150) return;
  const destW = scale * car.type.width * ROAD_WIDTH * (WIDTH / 2);
  if (destW > 500) return;
  const destH = destW * (car.type.height / car.type.width) * 1.5;
  const destX = segment.p1.screen.x + scale * car.offset * ROAD_WIDTH * (WIDTH / 2);
  const destY = segment.p1.screen.y;
  if (destY - destH >= clipY || destW < 4) return;
  ctx.save();
  ctx.beginPath();
  ctx.rect(0, 0, WIDTH, clipY);
  ctx.clip();
  drawCarShape(ctx, destX, destY, destW, destH, car.type, {});
  ctx.restore();
}

// ---- the HUD ---------------------------------------------------------------

function heart(ctx, x, y, size, filled) {
  ctx.save();
  ctx.translate(x, y);
  ctx.scale(size / 16, size / 16);
  ctx.beginPath();
  ctx.moveTo(8, 14);
  ctx.bezierCurveTo(0, 8, 0, 2, 4, 2);
  ctx.bezierCurveTo(6, 2, 8, 4, 8, 5);
  ctx.bezierCurveTo(8, 4, 10, 2, 12, 2);
  ctx.bezierCurveTo(16, 2, 16, 8, 8, 14);
  ctx.closePath();
  if (filled) {
    ctx.fillStyle = '#ff2b6b';
    ctx.fill();
  } else {
    ctx.strokeStyle = 'rgba(255,43,107,0.5)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  }
  ctx.restore();
}

function bar(ctx, x, y, w, h, fraction, color, bg = 'rgba(255,255,255,0.16)') {
  ctx.fillStyle = bg;
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, w * Math.max(0, Math.min(1, fraction)), h);
}

function trackMapPoints(track) {
  if (track._map) return track._map;
  // A top-down loop: the heading turns with each segment's curve, so the
  // ribbon closes into a circuit shape instead of a scribble.
  const pts = [];
  let theta = 0;
  let x = 0;
  let y = 0;
  for (const segment of track.segments) {
    theta += segment.curve * 0.011;
    x += Math.sin(theta) * 1.6;
    y += Math.cos(theta) * 1.6;
    pts.push([x, y]);
  }
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const [px, py] of pts) {
    if (px < minX) minX = px;
    if (px > maxX) maxX = px;
    if (py < minY) minY = py;
    if (py > maxY) maxY = py;
  }
  const scale = Math.min(176 / Math.max(1, maxX - minX), 30 / Math.max(1, maxY - minY));
  const offX = 12 + (176 - (maxX - minX) * scale) / 2;
  const offY = 6 + (30 - (maxY - minY) * scale) / 2;
  track._map = pts.map(([px, py]) => [(px - minX) * scale + offX, (py - minY) * scale + offY]);
  return track._map;
}

function renderMinimap(ctx, world) {
  const x = 20;
  const y = HEIGHT - 66;
  ctx.fillStyle = 'rgba(8,4,24,0.6)';
  ctx.fillRect(x, y, 220, 46);
  ctx.strokeStyle = 'rgba(0,240,255,0.5)';
  ctx.lineWidth = 1;
  ctx.strokeRect(x, y, 220, 46);
  ctx.fillStyle = '#8f86b8';
  ctx.font = "700 11px Arial, sans-serif";
  ctx.textAlign = 'left';
  ctx.fillText('TRACK', x + 8, y + 14);
  const points = trackMapPoints(world.track);
  ctx.strokeStyle = 'rgba(0,240,255,0.9)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  points.forEach(([px, py], i) => {
    if (i === 0) ctx.moveTo(x + px, y + 8 + py);
    else ctx.lineTo(x + px, y + 8 + py);
  });
  ctx.stroke();
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(x + points[0][0] - 2, y + 8 + points[0][1] - 2, 4, 4);
  const progress = (world.position % world.trackLength) / world.trackLength;
  const at = points[Math.floor(progress * (points.length - 1)) % points.length];
  ctx.fillStyle = '#ffd319';
  ctx.beginPath();
  ctx.arc(x + at[0], y + 8 + at[1], 4.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = '#05030f';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function renderHud(ctx, world, now) {
  const player = world.player;
  ctx.fillStyle = 'rgba(8,4,24,0.55)';
  ctx.fillRect(0, 0, WIDTH, 108);
  // Score and lives, top left.
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.fillStyle = '#8f86b8';
  ctx.font = "700 13px Arial, sans-serif";
  ctx.fillText('SCORE', 20, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = "900 30px 'Arial Black', sans-serif";
  ctx.fillText(String(Math.floor(world.score)).padStart(7, '0'), 20, 56);
  for (let i = 0; i < 3; i += 1) heart(ctx, 28 + i * 26, 78, 18, i < world.lives);
  ctx.fillStyle = '#8f86b8';
  ctx.font = "700 12px Arial, sans-serif";
  ctx.fillText(`BEST ${Math.floor(world.best)}`, 104, 86);
  // Lap, minimap and time, top centre.
  ctx.textAlign = 'center';
  ctx.fillStyle = '#8f86b8';
  ctx.font = "700 13px Arial, sans-serif";
  ctx.fillText('LAP', WIDTH / 2 - 130, 26);
  ctx.fillStyle = '#ffffff';
  ctx.font = "900 30px 'Arial Black', sans-serif";
  ctx.fillText(`${Math.min(world.lap, LAPS)}/${LAPS}`, WIDTH / 2 - 130, 56);
  ctx.fillStyle = '#8f86b8';
  ctx.font = "700 13px Arial, sans-serif";
  ctx.fillText('TIME', WIDTH / 2 + 130, 26);
  const timeLeft = Math.max(0, world.timeLeft);
  ctx.fillStyle = timeLeft < 15 ? '#ff2b3c' : '#ffffff';
  ctx.font = "900 30px 'Arial Black', sans-serif";
  ctx.fillText(`${Math.floor(timeLeft / 60)}:${String(Math.floor(timeLeft % 60)).padStart(2, '0')}`, WIDTH / 2 + 130, 56);
  bar(ctx, WIDTH / 2 + 72, 66, 116, 6, timeLeft / 75, timeLeft < 15 ? '#ff2b3c' : '#00f0ff');
  ctx.fillStyle = '#8f86b8';
  ctx.font = "700 12px Arial, sans-serif";
  ctx.fillText(`POS ${racePosition(world)}/${world.traffic.length + 1}`, WIDTH / 2 + 130, 86);
  // Speed and nitro, top right.
  ctx.textAlign = 'right';
  ctx.fillStyle = '#8f86b8';
  ctx.font = "700 13px Arial, sans-serif";
  ctx.fillText('SPEED', WIDTH - 20, 26);
  ctx.fillStyle = player.boosting ? '#ffd319' : '#ffffff';
  ctx.font = "900 44px 'Arial Black', sans-serif";
  ctx.fillText(String(kmh(player.speed)), WIDTH - 78, 60);
  ctx.fillStyle = '#8f86b8';
  ctx.font = "700 13px Arial, sans-serif";
  ctx.fillText('km/h', WIDTH - 20, 60);
  ctx.textAlign = 'left';
  ctx.fillStyle = '#8f86b8';
  ctx.font = "700 12px Arial, sans-serif";
  ctx.fillText('NITRO', WIDTH - 156, 86);
  bar(ctx, WIDTH - 116, 78, 96, 8, player.nitro / 100, player.boosting ? '#ffd319' : '#ff2bd6');
  // The track ribbon, bottom left, out of the way of the road.
  renderMinimap(ctx, world);
  // Centre message and near-miss banner.
  if (world.message && now < world.message.until) {
    const fade = Math.min(1, (world.message.until - now) * 2);
    ctx.globalAlpha = fade;
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd319';
    ctx.shadowColor = '#ff7a3c';
    ctx.shadowBlur = 24;
    ctx.font = "900 58px 'Arial Black', sans-serif";
    ctx.fillText(world.message.text, WIDTH / 2, 250);
    ctx.shadowBlur = 0;
    if (world.message.sub) {
      ctx.fillStyle = '#ffffff';
      ctx.font = "700 22px Arial, sans-serif";
      ctx.fillText(world.message.sub, WIDTH / 2, 286);
    }
    ctx.globalAlpha = 1;
  }
  if (world.banner && now < world.banner.until) {
    // Pop in over the first 0.2 s, then hold full size: the scale must never
    // run away from a long-lived banner (a staged one lives "forever").
    const lived = now - (world.banner.born ?? now);
    const pop = lived < 0.2 ? 0.5 + (lived / 0.2) * 0.5 : 1;
    ctx.save();
    ctx.translate(WIDTH / 2, 330);
    ctx.scale(pop, pop);
    ctx.globalAlpha = Math.min(1, (world.banner.until - now) * 3);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#7cff6b';
    ctx.shadowColor = '#7cff6b';
    ctx.shadowBlur = 18;
    ctx.font = "900 34px 'Arial Black', sans-serif";
    ctx.fillText(world.banner.text, 0, 0);
    ctx.restore();
    ctx.globalAlpha = 1;
  }
  // Early hint, then it gets out of the way.
  if (world.screen === SCREEN_PLAY && world.raceTime < 9) {
    ctx.globalAlpha = Math.min(1, (9 - world.raceTime) / 2);
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(232,230,255,0.9)';
    ctx.font = "700 16px Arial, sans-serif";
    ctx.fillText('← → STEER   •   ↑ GAS   •   ↓ BRAKE   •   SPACE NITRO   •   P PAUSE   •   M MUTE', WIDTH / 2, HEIGHT - 18);
    ctx.globalAlpha = 1;
  }
}

// ---- the screens -----------------------------------------------------------

function dim(ctx, alpha) {
  ctx.fillStyle = `rgba(5,3,15,${alpha})`;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

function bigTitle(ctx, text, y, color, size = 92) {
  ctx.textAlign = 'center';
  ctx.fillStyle = color;
  ctx.shadowColor = color;
  ctx.shadowBlur = 32;
  ctx.font = `900 ${size}px 'Arial Black', sans-serif`;
  ctx.fillText(text, WIDTH / 2, y);
  ctx.shadowBlur = 0;
}

function renderTitle(ctx, world, now) {
  const grad = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  grad.addColorStop(0, 'rgba(5,3,15,0.25)');
  grad.addColorStop(0.55, 'rgba(5,3,15,0.1)');
  grad.addColorStop(1, 'rgba(5,3,15,0.72)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  bigTitle(ctx, 'NEON', 200, '#00f0ff', 104);
  bigTitle(ctx, 'FREEWAY', 300, '#ff2bd6', 104);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = "700 24px Arial, sans-serif";
  ctx.fillText('OUTRUN THE NIGHT  •  3 LAPS  •  DODGE THE TRAFFIC', WIDTH / 2, 348);
  ctx.fillStyle = '#ffd319';
  ctx.font = "700 18px Arial, sans-serif";
  ctx.fillText('NEAR MISSES PAY +250  •  NITRO REFILLS EVERY LAP  •  BEAT THE CLOCK', WIDTH / 2, 382);
  const pulse = 0.65 + 0.35 * Math.sin(now * 3);
  ctx.globalAlpha = pulse;
  ctx.fillStyle = '#ffffff';
  ctx.font = "900 30px 'Arial Black', sans-serif";
  ctx.fillText('PRESS ENTER OR CLICK TO RACE', WIDTH / 2, 470);
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#8f86b8';
  ctx.font = "700 16px Arial, sans-serif";
  ctx.fillText('← → steer    ↑ gas    ↓ brake    SPACE nitro    P pause    M mute', WIDTH / 2, 512);
  if (world.best > 0) {
    ctx.fillStyle = '#ffd319';
    ctx.font = "700 18px Arial, sans-serif";
    ctx.fillText(`BEST SCORE ${Math.floor(world.best)}`, WIDTH / 2, 552);
  }
}

function renderCountdown(ctx, world) {
  const n = Math.max(1, Math.min(3, Math.ceil(world.countdown - 0.2)));
  ctx.textAlign = 'center';
  for (let i = 0; i < 3; i += 1) {
    ctx.fillStyle = '#ff2b3c';
    ctx.beginPath();
    ctx.arc(WIDTH / 2 - 70 + i * 70, 210, 22, 0, Math.PI * 2);
    ctx.fill();
  }
  bigTitle(ctx, String(n), 420, '#ffd319', 150);
  ctx.fillStyle = '#ffffff';
  ctx.font = "700 22px Arial, sans-serif";
  ctx.fillText('GET READY — GREEN MEANS GO', WIDTH / 2, 500);
}

function statsPanel(ctx, world, lines) {
  ctx.fillStyle = 'rgba(8,4,24,0.82)';
  ctx.fillRect(WIDTH / 2 - 260, 330, 520, 40 + lines.length * 36);
  ctx.strokeStyle = '#00f0ff';
  ctx.lineWidth = 2;
  ctx.strokeRect(WIDTH / 2 - 260, 330, 520, 40 + lines.length * 36);
  ctx.textAlign = 'left';
  ctx.font = "700 20px Arial, sans-serif";
  lines.forEach(([label, value], i) => {
    const y = 366 + i * 36;
    ctx.fillStyle = '#8f86b8';
    ctx.fillText(label, WIDTH / 2 - 230, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = '#ffffff';
    ctx.fillText(value, WIDTH / 2 + 230, y);
    ctx.textAlign = 'left';
  });
}

function formatTime(seconds) {
  const m = Math.floor(seconds / 60);
  const s = seconds - m * 60;
  return `${m}:${s.toFixed(1).padStart(4, '0')}`;
}

function renderFinish(ctx, world) {
  dim(ctx, 0.45);
  bigTitle(ctx, 'FINISH!', 210, '#7cff6b', 96);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = "700 22px Arial, sans-serif";
  ctx.fillText('YOU BEAT THE FREEWAY — THE GANTRY IS YOURS', WIDTH / 2, 262);
  statsPanel(ctx, world, [
    ['TOTAL TIME', formatTime(world.raceTime)],
    ['FINAL SCORE', String(Math.floor(world.score))],
    ['TOP SPEED', `${kmh(world.topSpeed)} km/h`],
    ['NEAR MISSES', String(world.nearMisses)],
    ['BEST LAP', world.bestLap === null ? '—' : formatTime(world.bestLap)],
  ]);
  ctx.fillStyle = '#ffd319';
  ctx.font = "900 26px 'Arial Black', sans-serif";
  ctx.fillText('PRESS ENTER TO RACE AGAIN', WIDTH / 2, 640);
}

function renderOver(ctx, world) {
  dim(ctx, 0.55);
  bigTitle(ctx, 'GAME OVER', 210, '#ff2b3c', 88);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = "700 22px Arial, sans-serif";
  ctx.fillText(world.timeLeft <= 0 ? 'THE CLOCK GOT YOU' : 'THE FREEWAY GOT YOU', WIDTH / 2, 262);
  statsPanel(ctx, world, [
    ['LAPS COMPLETED', `${world.lap > LAPS ? LAPS : world.lap - 1}/${LAPS}`],
    ['FINAL SCORE', String(Math.floor(world.score))],
    ['DISTANCE', `${Math.floor(world.position / 1000)} km`],
    ['TOP SPEED', `${kmh(world.topSpeed)} km/h`],
    ['NEAR MISSES', String(world.nearMisses)],
  ]);
  ctx.fillStyle = '#ffd319';
  ctx.font = "900 26px 'Arial Black', sans-serif";
  ctx.fillText('PRESS ENTER TO RETRY', WIDTH / 2, 640);
}

function renderPause(ctx) {
  dim(ctx, 0.5);
  bigTitle(ctx, 'PAUSED', 300, '#00f0ff', 84);
  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = "700 22px Arial, sans-serif";
  ctx.fillText('PRESS P TO KEEP RACING', WIDTH / 2, 360);
}

// ---- the frame -------------------------------------------------------------

function renderRoad(ctx, world) {
  const track = world.track;
  const position = world.position;
  const baseSegment = segmentAt(track, position);
  const basePercent = (position % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerSegment = segmentAt(track, position + PLAYER_Z);
  const playerPercent = ((position + PLAYER_Z) % SEGMENT_LENGTH) / SEGMENT_LENGTH;
  const playerY = interpolate(playerSegment.p1.world.y, playerSegment.p2.world.y, playerPercent);
  const playerX = world.player.x;

  ctx.fillStyle = '#0a0618';
  ctx.fillRect(0, HORIZON_Y, WIDTH, HEIGHT - HORIZON_Y);

  let maxy = HEIGHT;
  let x = 0;
  let dx = -baseSegment.curve * basePercent;
  for (let n = 0; n < DRAW_DISTANCE; n += 1) {
    const segment = track.segments[(baseSegment.index + n) % track.segments.length];
    segment.looped = segment.index < baseSegment.index;
    segment.fog = exponentialFog(n / DRAW_DISTANCE, 5);
    segment.clip = maxy;
    const cameraZ = position - (segment.looped ? track.trackLength : 0);
    project(segment.p1, playerX * ROAD_WIDTH - x, playerY + CAMERA_HEIGHT, cameraZ);
    project(segment.p2, playerX * ROAD_WIDTH - x - dx, playerY + CAMERA_HEIGHT, cameraZ);
    x += dx;
    dx += segment.curve;
    if (segment.p1.camera.z <= CAMERA_DEPTH || segment.p2.screen.y >= segment.p1.screen.y || segment.p2.screen.y >= maxy) continue;
    renderSegment(ctx, segment, segment.p1.screen.x, segment.p1.screen.y, segment.p1.screen.w, segment.p2.screen.x, segment.p2.screen.y, segment.p2.screen.w, segment.fog);
    maxy = segment.p1.screen.y;
  }
  // Sprites and traffic, far to near, clipped by the road's edge.
  for (let n = DRAW_DISTANCE - 1; n >= 0; n -= 1) {
    const segment = track.segments[(baseSegment.index + n) % track.segments.length];
    for (const sprite of segment.sprites) {
      const worldW = sprite.kind === 'billboard' ? 1500 : sprite.kind === 'gantry' ? ROAD_WIDTH : 90;
      const worldH = sprite.kind === 'billboard' ? 700 : sprite.kind === 'gantry' ? ROAD_WIDTH * 0.32 : 950;
      const worldX = sprite.kind === 'gantry' ? 0 : sprite.side * ROAD_WIDTH * (sprite.kind === 'billboard' ? 1.9 : 1.28);
      renderSprite(ctx, segment, { ...sprite, worldW, worldH, worldX }, segment.clip);
    }
    for (const car of segment.cars) renderTrafficCar(ctx, segment, car, segment.clip);
  }
}

function renderSpeedLines(ctx, world, now) {
  const player = world.player;
  if (player.speed < 6800) return;
  const count = player.boosting ? 26 : 12;
  ctx.save();
  ctx.strokeStyle = 'rgba(255,255,255,0.35)';
  ctx.lineWidth = 2;
  for (let i = 0; i < count; i += 1) {
    const seed = Math.sin(now * 47 + i * 12.9898) * 43758.5453;
    const frac = seed - Math.floor(seed);
    const side = i % 2 === 0 ? 0 : 1;
    const x = side === 0 ? frac * 130 : WIDTH - frac * 130;
    const y = ((frac * 977 + now * 900 * (player.speed / 12000)) % HEIGHT) | 0;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + (side === 0 ? -14 : 14), y + 46);
    ctx.stroke();
  }
  ctx.restore();
}

function renderParticles(ctx, world) {
  for (const p of world.particles) {
    const alpha = Math.max(0, 1 - p.age / p.life);
    if (p.kind === 'spark') {
      ctx.fillStyle = `rgba(255,${180 + Math.floor(alpha * 60)},60,${alpha})`;
      ctx.fillRect(p.x - 2, p.y - 2, 4, 4);
    } else {
      ctx.fillStyle = `rgba(160,160,180,${alpha * 0.5})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 10 + p.age * 30, 0, Math.PI * 2);
      ctx.fill();
    }
  }
}

/** One whole frame: sky, road, cars, HUD and the screen on top. */
export function renderGame(ctx, world, now) {
  ctx.save();
  if (world.shake > 0) {
    ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
  }
  renderSky(ctx, world, now);
  renderRoad(ctx, world);
  renderSpeedLines(ctx, world, now);
  // The player's car, centre-bottom, leaning into the steering.
  const player = world.player;
  const bounce = Math.sin(now * 31) * (player.speed / MAX_SPEED) * 2.2;
  const carW = 250;
  const carH = 150;
  drawCarShape(ctx, WIDTH / 2, HEIGHT - 26, carW, carH, { color: '#ffd319', roof: '#7a4d00' }, {
    brake: player.braking,
    boosting: player.boosting,
    tilt: player.steer * 0.05,
    bounce,
    ghost: player.invulnerable > 0 && Math.floor(now * 12) % 2 === 0,
  });
  renderParticles(ctx, world);
  ctx.restore();
  // Vignette: the night closes in at the edges.
  const vignette = ctx.createRadialGradient(WIDTH / 2, HEIGHT / 2, HEIGHT * 0.42, WIDTH / 2, HEIGHT / 2, HEIGHT * 0.95);
  vignette.addColorStop(0, 'rgba(5,3,15,0)');
  vignette.addColorStop(1, 'rgba(5,3,15,0.5)');
  ctx.fillStyle = vignette;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  if (world.flash > 0) {
    ctx.fillStyle = `rgba(255,60,60,${world.flash.toFixed(3)})`;
    ctx.fillRect(0, 0, WIDTH, HEIGHT);
  }
  if (world.screen !== SCREEN_TITLE) renderHud(ctx, world, now);
  if (world.screen === SCREEN_TITLE) renderTitle(ctx, world, now);
  else if (world.screen === SCREEN_COUNTDOWN) renderCountdown(ctx, world);
  else if (world.screen === SCREEN_FINISH) renderFinish(ctx, world);
  else if (world.screen === SCREEN_OVER) renderOver(ctx, world);
  else if (world.screen === SCREEN_PAUSE) renderPause(ctx);
}
