// Sunset Circuit renderer: draws the whole scene on one canvas — grass and
// scenery, the asphalt loop with curbs and the chequered start line, the cars
// with drift smoke and skid marks, and a bold HUD that stays readable when the
// screenshot is shrunk to a thumbnail.
import {
  CIRCUIT,
  CIRCUIT_LENGTH,
  TRACK_HALF_WIDTH,
  WORLD_WIDTH,
  WORLD_HEIGHT,
  SCENERY,
} from './track.js';
import { CAR_LENGTH, CAR_WIDTH } from './car.js';

const VIEW_W = 1280;
const VIEW_H = 720;

export function createRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  canvas.width = VIEW_W;
  canvas.height = VIEW_H;

  // Pre-render the static world (grass, track, scenery) once to an offscreen
  // canvas: the track never changes, so each frame only blits a window of it.
  const worldCanvas = document.createElement('canvas');
  worldCanvas.width = WORLD_WIDTH;
  worldCanvas.height = WORLD_HEIGHT;
  paintWorld(worldCanvas.getContext('2d'));

  const skidMarks = []; // {x, y, angle, life}

  function paintWorld(w) {
    // Grass base with a soft mow pattern.
    w.fillStyle = '#4d9b3a';
    w.fillRect(0, 0, WORLD_WIDTH, WORLD_HEIGHT);
    w.fillStyle = '#478f35';
    for (let y = 0; y < WORLD_HEIGHT; y += 120) {
      for (let x = (y / 120) % 2 === 0 ? 0 : 140; x < WORLD_WIDTH; x += 280) {
        w.fillRect(x, y, 140, 120);
      }
    }
    // Infield lake.
    w.fillStyle = '#3f8fbf';
    w.beginPath();
    w.ellipse(SCENERY.lake.x, SCENERY.lake.y, SCENERY.lake.rx, SCENERY.lake.ry, 0, 0, Math.PI * 2);
    w.fill();
    w.fillStyle = '#5fb2e0';
    w.beginPath();
    w.ellipse(SCENERY.lake.x - 20, SCENERY.lake.y - 12, SCENERY.lake.rx - 34, SCENERY.lake.ry - 26, 0, 0, Math.PI * 2);
    w.fill();

    // Asphalt: one thick dark stroke along the centreline.
    traceCircuit(w);
    w.strokeStyle = '#33373f';
    w.lineWidth = TRACK_HALF_WIDTH * 2;
    w.lineJoin = 'round';
    w.lineCap = 'round';
    w.stroke();
    // Lighter inner asphalt.
    w.strokeStyle = '#3d424d';
    w.lineWidth = TRACK_HALF_WIDTH * 2 - 26;
    w.stroke();
    // Centre dashes.
    w.strokeStyle = '#f5d76e';
    w.lineWidth = 5;
    w.setLineDash([34, 44]);
    w.stroke();
    w.setLineDash([]);
    // Edge lines.
    w.strokeStyle = '#f2f2f2';
    w.lineWidth = 4;
    w.beginPath();
    for (let i = 0; i <= CIRCUIT_LENGTH; i += 1) {
      const s = CIRCUIT[i % CIRCUIT_LENGTH];
      const nx = Math.cos(s.angle + Math.PI / 2);
      const ny = Math.sin(s.angle + Math.PI / 2);
      const px = s.x + nx * (TRACK_HALF_WIDTH - 8);
      const py = s.y + ny * (TRACK_HALF_WIDTH - 8);
      if (i === 0) w.moveTo(px, py);
      else w.lineTo(px, py);
    }
    w.closePath();
    w.stroke();
    w.beginPath();
    for (let i = 0; i <= CIRCUIT_LENGTH; i += 1) {
      const s = CIRCUIT[i % CIRCUIT_LENGTH];
      const nx = Math.cos(s.angle + Math.PI / 2);
      const ny = Math.sin(s.angle + Math.PI / 2);
      const px = s.x - nx * (TRACK_HALF_WIDTH - 8);
      const py = s.y - ny * (TRACK_HALF_WIDTH - 8);
      if (i === 0) w.moveTo(px, py);
      else w.lineTo(px, py);
    }
    w.closePath();
    w.stroke();

    // Red/white curbs on the outside of the two tightest corners.
    paintCurbs(w, 300, 380, 26);
    paintCurbs(w, 760, 850, 26);

    // Chequered start/finish line across the track at sample 0.
    paintStartLine(w);

    // Grandstand beside the main straight.
    const g = SCENERY.grandstand;
    w.fillStyle = '#8d99ae';
    w.fillRect(g.x, g.y, g.w, g.h);
    w.fillStyle = '#e63946';
    w.fillRect(g.x, g.y, g.w, 14);
    w.fillStyle = '#f1faee';
    for (let i = 0; i < 8; i += 1) w.fillRect(g.x + 14 + i * 50, g.y + 26, 26, 34);

    // Tyre stacks.
    for (const t of SCENERY.tyreStacks) {
      w.fillStyle = '#22252b';
      w.beginPath();
      w.arc(t.x, t.y, 20, 0, Math.PI * 2);
      w.fill();
      w.fillStyle = '#3a3f47';
      w.beginPath();
      w.arc(t.x, t.y, 12, 0, Math.PI * 2);
      w.fill();
    }
    // Trees.
    for (const t of SCENERY.trees) {
      w.fillStyle = '#2f7a2a';
      w.beginPath();
      w.arc(t.x, t.y, t.r, 0, Math.PI * 2);
      w.fill();
      w.fillStyle = '#3f9a35';
      w.beginPath();
      w.arc(t.x - t.r * 0.25, t.y - t.r * 0.25, t.r * 0.62, 0, Math.PI * 2);
      w.fill();
    }
  }

  function traceCircuit(w) {
    w.beginPath();
    for (let i = 0; i <= CIRCUIT_LENGTH; i += 1) {
      const s = CIRCUIT[i % CIRCUIT_LENGTH];
      if (i === 0) w.moveTo(s.x, s.y);
      else w.lineTo(s.x, s.y);
    }
    w.closePath();
  }

  function paintCurbs(w, from, to, count) {
    for (let i = 0; i < count; i += 1) {
      const idx = from + Math.floor(((to - from) * i) / count);
      const s = CIRCUIT[idx % CIRCUIT_LENGTH];
      const nx = Math.cos(s.angle + Math.PI / 2);
      const ny = Math.sin(s.angle + Math.PI / 2);
      w.fillStyle = i % 2 === 0 ? '#e63946' : '#f8f9fa';
      w.beginPath();
      w.arc(s.x + nx * (TRACK_HALF_WIDTH + 4), s.y + ny * (TRACK_HALF_WIDTH + 4), 9, 0, Math.PI * 2);
      w.fill();
    }
  }

  function paintStartLine(w) {
    const s = CIRCUIT[0];
    const nx = Math.cos(s.angle + Math.PI / 2);
    const ny = Math.sin(s.angle + Math.PI / 2);
    const square = 13;
    for (let row = -1; row <= 1; row += 1) {
      for (let col = 0; col < 12; col += 1) {
        const across = -TRACK_HALF_WIDTH + 6 + col * square;
        const along = row * square;
        w.fillStyle = (row + col) % 2 === 0 ? '#111111' : '#ffffff';
        const px = s.x + nx * across + Math.cos(s.angle) * along;
        const py = s.y + ny * across + Math.sin(s.angle) * along;
        w.save();
        w.translate(px, py);
        w.rotate(s.angle);
        w.fillRect(-square / 2, -square / 2, square, square);
        w.restore();
      }
    }
  }

  function drawCar(car) {
    ctx.save();
    ctx.translate(car.x, car.y);
    ctx.rotate(car.angle);
    // Shadow.
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath();
    ctx.ellipse(2, 4, CAR_LENGTH / 2 + 2, CAR_WIDTH / 2 + 3, 0, 0, Math.PI * 2);
    ctx.fill();
    // Body.
    ctx.fillStyle = car.color;
    roundRect(-CAR_LENGTH / 2, -CAR_WIDTH / 2, CAR_LENGTH, CAR_WIDTH, 7);
    ctx.fill();
    // Nose stripe and cockpit.
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.fillRect(CAR_LENGTH / 2 - 12, -CAR_WIDTH / 2 + 3, 9, CAR_WIDTH - 6);
    ctx.fillStyle = '#1b263b';
    roundRect(-6, -8, 16, 16, 4);
    ctx.fill();
    // Rear wing.
    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(-CAR_LENGTH / 2 - 2, -CAR_WIDTH / 2 - 2, 5, CAR_WIDTH + 4);
    // Wheels.
    ctx.fillStyle = '#14161a';
    ctx.fillRect(-14, -CAR_WIDTH / 2 - 3, 10, 5);
    ctx.fillRect(-14, CAR_WIDTH / 2 - 2, 10, 5);
    ctx.fillRect(8, -CAR_WIDTH / 2 - 3, 10, 5);
    ctx.fillRect(8, CAR_WIDTH / 2 - 2, 10, 5);
    ctx.restore();

    // Player marker: a bright arrow above the car so it is obvious at a glance.
    if (car.isPlayer) {
      ctx.save();
      ctx.translate(car.x, car.y);
      ctx.fillStyle = '#ffd60a';
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, -CAR_WIDTH / 2 - 26);
      ctx.lineTo(-9, -CAR_WIDTH / 2 - 12);
      ctx.lineTo(9, -CAR_WIDTH / 2 - 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }
  }

  function roundRect(x, y, w, h, r) {
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.arcTo(x + w, y, x + w, y + h, r);
    ctx.arcTo(x + w, y + h, x, y + h, r);
    ctx.arcTo(x, y + h, x, y, r);
    ctx.arcTo(x, y, x + w, y, r);
    ctx.closePath();
  }

  function drawMinimap(player, cars) {
    const mw = 210;
    const mh = 138;
    const mx = VIEW_W - mw - 16;
    const my = VIEW_H - mh - 16;
    const scaleX = mw / WORLD_WIDTH;
    const scaleY = mh / WORLD_HEIGHT;
    ctx.save();
    ctx.fillStyle = 'rgba(10,14,20,0.78)';
    roundRect(mx - 8, my - 8, mw + 16, mh + 16, 10);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    for (let i = 0; i <= CIRCUIT_LENGTH; i += 6) {
      const s = CIRCUIT[i % CIRCUIT_LENGTH];
      const px = mx + s.x * scaleX;
      const py = my + s.y * scaleY;
      if (i === 0) ctx.moveTo(px, py);
      else ctx.lineTo(px, py);
    }
    ctx.closePath();
    ctx.strokeStyle = '#e9ecef';
    ctx.lineWidth = 5;
    ctx.stroke();
    // Start line tick.
    const s0 = CIRCUIT[0];
    ctx.fillStyle = '#ffd60a';
    ctx.fillRect(mx + s0.x * scaleX - 3, my + s0.y * scaleY - 3, 6, 6);
    // Cars as dots.
    for (const car of cars) {
      ctx.fillStyle = car.isPlayer ? '#ffd60a' : car.color;
      ctx.beginPath();
      ctx.arc(mx + car.x * scaleX, my + car.y * scaleY, car.isPlayer ? 5 : 4, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = '#111';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 13px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('MAP', mx - 2, my - 14);
    ctx.restore();
  }

  function drawHud(state) {
    const { player, cars, raceTime, bestLap, totalLaps, position, lapTimes } = state;
    ctx.save();
    ctx.textBaseline = 'alphabetic';

    // Top-left: LAP panel.
    hudPanel(16, 16, 250, 92);
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('LAP', 32, 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px Arial, sans-serif';
    ctx.fillText(`${Math.min(player.lap, totalLaps)} / ${totalLaps}`, 32, 92);
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(positionLabel(position), 250, 44);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillText(player.offTrack ? 'OFF TRACK!' : 'ON TRACK', 250, 70);

    // Top-right: SPEED panel.
    hudPanel(VIEW_W - 266, 16, 250, 92);
    const kmh = Math.round(player.speed * 0.32);
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 20px Arial, sans-serif';
    ctx.textAlign = 'left';
    ctx.fillText('SPEED', VIEW_W - 250, 44);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 46px Arial, sans-serif';
    ctx.textAlign = 'right';
    ctx.fillText(String(kmh), VIEW_W - 66, 92);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = 'bold 18px Arial, sans-serif';
    ctx.fillText('km/h', VIEW_W - 32, 92);

    // Top-centre: race clock + best lap.
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    roundRect(VIEW_W / 2 - 150, 16, 300, 64, 10);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillText(formatTime(raceTime), VIEW_W / 2, 48);
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 15px Arial, sans-serif';
    ctx.fillText(bestLap ? `BEST LAP ${formatTime(bestLap)}` : 'BEST LAP —', VIEW_W / 2, 70);

    // Bottom-left: progress bar + last lap.
    const barW = 300;
    const barX = 16;
    const barY = VIEW_H - 40;
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    roundRect(barX - 8, barY - 26, barW + 16, 46, 10);
    ctx.fill();
    ctx.fillStyle = '#334155';
    roundRect(barX, barY - 8, barW, 10, 5);
    ctx.fill();
    const progress = Math.min(1, ((player.lap - 1) * CIRCUIT_LENGTH + player.sampleIndex) / (totalLaps * CIRCUIT_LENGTH));
    ctx.fillStyle = '#ffd60a';
    roundRect(barX, barY - 8, Math.max(10, barW * progress), 10, 5);
    ctx.fill();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 14px Arial, sans-serif';
    ctx.textAlign = 'left';
    const lastLap = lapTimes.length > 0 ? lapTimes[lapTimes.length - 1] : null;
    ctx.fillText(lastLap ? `LAST LAP ${formatTime(lastLap)}` : 'RACE PROGRESS', barX, barY + 16);

    drawMinimap(player, cars);
    ctx.restore();
  }

  function hudPanel(x, y, w, h) {
    ctx.fillStyle = 'rgba(10,14,20,0.72)';
    roundRect(x, y, w, h, 10);
    ctx.fill();
  }

  function positionLabel(position) {
    return position === 1 ? '1st' : position === 2 ? '2nd' : position === 3 ? '3rd' : `${position}th`;
  }

  function formatTime(seconds) {
    if (seconds == null || !Number.isFinite(seconds)) return '--:--.---';
    const m = Math.floor(seconds / 60);
    const s = seconds - m * 60;
    return `${String(m).padStart(2, '0')}:${s.toFixed(3).padStart(6, '0')}`;
  }

  function drawTitle() {
    ctx.save();
    ctx.fillStyle = 'rgba(8,10,16,0.55)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 84px Arial, sans-serif';
    ctx.fillText('SUNSET CIRCUIT', VIEW_W / 2, 220);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 40px Arial, sans-serif';
    ctx.fillText('G R A N D   P R I X', VIEW_W / 2, 280);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '24px Arial, sans-serif';
    ctx.fillText('3 laps around Sunset Circuit — beat the pack, mind the grass.', VIEW_W / 2, 340);
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 30px Arial, sans-serif';
    ctx.fillText('Press ENTER to race', VIEW_W / 2, 430);
    ctx.fillStyle = '#cbd5e1';
    ctx.font = '20px Arial, sans-serif';
    ctx.fillText('Arrows / WASD drive  •  M mute  •  R restart', VIEW_W / 2, 480);
    ctx.fillText('First to the chequered line after 3 laps wins.', VIEW_W / 2, 512);
    ctx.restore();
  }

  function drawCountdown(count) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.fillStyle = count === 'GO!' ? '#4ade80' : '#ffd60a';
    ctx.font = 'bold 150px Arial, sans-serif';
    ctx.strokeStyle = 'rgba(0,0,0,0.6)';
    ctx.lineWidth = 10;
    ctx.strokeText(count, VIEW_W / 2, VIEW_H / 2 + 50);
    ctx.fillText(count, VIEW_W / 2, VIEW_H / 2 + 50);
    ctx.restore();
  }

  function drawFinish(state) {
    const { player, totalTime, bestLap, position, totalLaps } = state;
    ctx.save();
    ctx.fillStyle = 'rgba(8,10,16,0.72)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 72px Arial, sans-serif';
    ctx.fillText(position === 1 ? 'YOU WIN!' : 'RACE COMPLETE!', VIEW_W / 2, 190);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 34px Arial, sans-serif';
    ctx.fillText(`You finished ${positionLabel(position)} of 4  •  ${totalLaps} laps`, VIEW_W / 2, 260);
    ctx.font = 'bold 44px Arial, sans-serif';
    ctx.fillText(`TOTAL TIME  ${formatTime(totalTime)}`, VIEW_W / 2, 340);
    ctx.fillStyle = '#ffd60a';
    ctx.font = 'bold 28px Arial, sans-serif';
    ctx.fillText(`BEST LAP  ${formatTime(bestLap)}`, VIEW_W / 2, 396);
    ctx.fillStyle = '#e2e8f0';
    ctx.font = '24px Arial, sans-serif';
    ctx.fillText('Press R to race again', VIEW_W / 2, 470);
    ctx.restore();
  }

  function drawPaused() {
    ctx.save();
    ctx.fillStyle = 'rgba(8,10,16,0.6)';
    ctx.fillRect(0, 0, VIEW_W, VIEW_H);
    ctx.textAlign = 'center';
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 64px Arial, sans-serif';
    ctx.fillText('PAUSED', VIEW_W / 2, VIEW_H / 2);
    ctx.font = '24px Arial, sans-serif';
    ctx.fillText('Press P to resume', VIEW_W / 2, VIEW_H / 2 + 48);
    ctx.restore();
  }

  return {
    VIEW_W,
    VIEW_H,
    addSkidMark(x, y, angle) {
      skidMarks.push({ x, y, angle, life: 1 });
      if (skidMarks.length > 400) skidMarks.splice(0, skidMarks.length - 400);
    },
    render(state) {
      const { player, cars, particles, camera, phase, countdown, raceTime } = state;
      // Camera follows the player, clamped to the world.
      const camX = Math.max(0, Math.min(WORLD_WIDTH - VIEW_W, camera.x - VIEW_W / 2));
      const camY = Math.max(0, Math.min(WORLD_HEIGHT - VIEW_H, camera.y - VIEW_H / 2));
      ctx.save();
      ctx.clearRect(0, 0, VIEW_W, VIEW_H);
      ctx.translate(-camX, -camY);
      ctx.drawImage(worldCanvas, 0, 0);
      // Skid marks fade slowly.
      ctx.strokeStyle = 'rgba(20,20,24,0.55)';
      ctx.lineWidth = 5;
      for (let i = skidMarks.length - 1; i >= 0; i -= 1) {
        const m = skidMarks[i];
        m.life -= 0.0006;
        if (m.life <= 0) {
          skidMarks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = Math.min(1, m.life);
        ctx.beginPath();
        ctx.moveTo(m.x - Math.cos(m.angle) * 8, m.y - Math.sin(m.angle) * 8);
        ctx.lineTo(m.x + Math.cos(m.angle) * 8, m.y + Math.sin(m.angle) * 8);
        ctx.stroke();
      }
      ctx.globalAlpha = 1;
      // Cars, rivals first so the player draws on top.
      for (const car of cars) {
        if (!car.isPlayer) drawCar(car);
      }
      drawCar(player);
      // Drift smoke / dust particles.
      for (const p of particles) {
        ctx.globalAlpha = Math.max(0, p.life);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.restore();

      if (phase === 'title') drawTitle();
      if (phase === 'countdown' || phase === 'racing' || phase === 'finished' || phase === 'paused') {
        drawHud(state);
      }
      if (phase === 'countdown') drawCountdown(countdown);
      if (phase === 'finished') drawFinish(state);
      if (phase === 'paused') drawPaused();
    },
    formatTime,
  };
}
