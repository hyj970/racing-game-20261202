// Sunset Circuit GP: game controller. Owns the race state machine (title ->
// countdown -> racing -> finished), keyboard and mouse input, the player car,
// three AI rivals, lap timing and the per-frame update/render loop.
import {
  CIRCUIT,
  CIRCUIT_LENGTH,
  START_SAMPLE,
  WORLD_WIDTH,
  WORLD_HEIGHT,
} from './track.js';
import {
  createCar,
  stepCarPhysics,
  createRivalDriver,
  stepRivalDriver,
  updateLapProgress,
  racePositions,
} from './car.js';
import { createRenderer } from './renderer.js';
import { createSoundEngine } from './audio.js';

export const TOTAL_LAPS = 3;
export const GAME_TITLE = 'Sunset Circuit GP';

const RIVALS = [
  { name: 'Ember', color: '#e63946', cruise: 470, offset: -46 },
  { name: 'Azure', color: '#4361ee', cruise: 445, offset: 46 },
  { name: 'Mint', color: '#2ec4b6', cruise: 420, offset: -92 },
];

function gridSlot(sampleIndex, lateralOffset) {
  const idx = ((sampleIndex % CIRCUIT_LENGTH) + CIRCUIT_LENGTH) % CIRCUIT_LENGTH;
  const s = CIRCUIT[idx];
  const nx = Math.cos(s.angle + Math.PI / 2);
  const ny = Math.sin(s.angle + Math.PI / 2);
  return {
    x: s.x + nx * lateralOffset,
    y: s.y + ny * lateralOffset,
    angle: s.angle,
  };
}

export function startGame(canvas, options = {}) {
  const renderer = createRenderer(canvas);
  const sound = createSoundEngine();
  const seed = options.seed ?? 7;

  let phase = 'title'; // title | countdown | racing | paused | finished
  let countdownValue = '3';
  let countdownTimer = 0;
  let countdownStep = 0;
  let raceTime = 0;
  let lapStartTime = 0;
  let bestLap = null;
  let lapTimes = [];
  let totalTime = null;
  let finishPosition = null;
  let lastSkidSound = 0;
  let particles = [];
  let autodrive = options.autodrive === true;

  const player = createCar({
    ...gridSlot(START_SAMPLE, 40),
    color: '#ffd60a',
    name: 'You',
    isPlayer: true,
  });
  const rivals = RIVALS.map((r, i) => {
    const slot = gridSlot(START_SAMPLE - 2 - i * 2, r.offset);
    return createCar({ ...slot, color: r.color, name: r.name });
  });
  const drivers = rivals.map((car, i) =>
    createRivalDriver(car, RIVALS[i].cruise, seed + i * 1.7),
  );
  const allCars = [player, ...rivals];

  // Spread rivals slightly behind the player on the grid.
  function resetRace() {
    const p = gridSlot(START_SAMPLE, 40);
    Object.assign(player, {
      x: p.x, y: p.y, angle: p.angle, vx: 0, vy: 0, speed: 0,
      lap: 1, sampleIndex: 0, prevSampleIndex: 0, checkpointsHit: 0,
      finished: false, finishTime: null, offTrack: false, drifting: false,
    });
    rivals.forEach((car, i) => {
      const slot = gridSlot(START_SAMPLE - 2 - i * 2, RIVALS[i].offset);
      Object.assign(car, {
        x: slot.x, y: slot.y, angle: slot.angle, vx: 0, vy: 0, speed: 0,
        lap: 1, sampleIndex: 0, prevSampleIndex: 0, checkpointsHit: 0,
        finished: false, finishTime: null, offTrack: false, drifting: false,
      });
    });
    raceTime = 0;
    lapStartTime = 0;
    bestLap = null;
    lapTimes = [];
    totalTime = null;
    finishPosition = null;
    particles = [];
  }

  const keys = new Set();
  const keyMap = {
    ArrowUp: 'up', KeyW: 'up',
    ArrowDown: 'down', KeyS: 'down',
    ArrowLeft: 'left', KeyA: 'left',
    ArrowRight: 'right', KeyD: 'right',
  };

  function readPlayerInput() {
    if (autodrive) return autodriveInput();
    return {
      throttle: keys.has('up') ? 1 : 0,
      brake: keys.has('down') ? 1 : 0,
      steer: (keys.has('left') ? -1 : 0) + (keys.has('right') ? 1 : 0),
    };
  }

  // Autodrive: the player car follows the racing line like a rival. Used by
  // ?autodrive=1 for automated play-testing only.
  function autodriveInput() {
    const lookAhead = 16 + Math.floor(player.speed / 40);
    const target = CIRCUIT[(player.sampleIndex + lookAhead) % CIRCUIT_LENGTH];
    const desired = Math.atan2(target.y - player.y, target.x - player.x);
    let diff = desired - player.angle;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    const ahead = CIRCUIT[(player.sampleIndex + 42) % CIRCUIT_LENGTH];
    let turn = ahead.angle - CIRCUIT[player.sampleIndex].angle;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    const targetSpeed = Math.abs(turn) > 0.55 ? 300 : Math.abs(turn) > 0.3 ? 420 : 540;
    return {
      throttle: player.speed < targetSpeed ? 1 : 0,
      brake: player.speed > targetSpeed + 60 ? 1 : 0,
      steer: Math.max(-1, Math.min(1, diff * 2.4)),
    };
  }

  function onLap(car, lap) {
    if (!car.isPlayer) return;
    const lapTime = raceTime - lapStartTime;
    lapStartTime = raceTime;
    lapTimes = [...lapTimes, lapTime];
    if (bestLap === null || lapTime < bestLap) bestLap = lapTime;
    sound.lapChime();
  }

  function onFinish(car) {
    if (!car.isPlayer) return;
    car.finishTime = raceTime;
    totalTime = raceTime;
    finishPosition = racePositions(allCars).indexOf(player) + 1;
    phase = 'finished';
    sound.finishFanfare();
    sound.updateEngine(0, 1, false);
  }

  function beginCountdown() {
    resetRace();
    phase = 'countdown';
    countdownStep = 0;
    countdownTimer = 0;
    countdownValue = '3';
    sound.unlock();
    sound.countdownBeep(false);
  }

  function startRace() {
    phase = 'racing';
    raceTime = 0;
    lapStartTime = 0;
    sound.countdownBeep(true);
  }

  function togglePause() {
    if (phase === 'racing') phase = 'paused';
    else if (phase === 'paused') phase = 'racing';
  }

  function onKeyDown(event) {
    const action = keyMap[event.code];
    if (action) {
      keys.add(action);
      event.preventDefault();
      return;
    }
    if (event.code === 'Enter') {
      if (phase === 'title' || phase === 'finished') beginCountdown();
    } else if (event.code === 'KeyR') {
      if (phase !== 'title') beginCountdown();
    } else if (event.code === 'KeyP') {
      togglePause();
    } else if (event.code === 'KeyM') {
      sound.toggleMuted();
    }
  }

  function onKeyUp(event) {
    const action = keyMap[event.code];
    if (action) keys.delete(action);
  }

  window.addEventListener('keydown', onKeyDown);
  window.addEventListener('keyup', onKeyUp);
  canvas.addEventListener('mousedown', () => {
    sound.unlock();
    if (phase === 'title' || phase === 'finished') beginCountdown();
  });

  function spawnParticles(car, dt) {
    if (car.drifting) {
      const backX = car.x - Math.cos(car.angle) * 20;
      const backY = car.y - Math.sin(car.angle) * 20;
      particles.push({
        x: backX + (Math.random() - 0.5) * 14,
        y: backY + (Math.random() - 0.5) * 14,
        size: 5 + Math.random() * 7,
        life: 0.7,
        color: 'rgba(220,220,220,0.8)',
      });
      if (raceTime - lastSkidSound > 0.6) {
        lastSkidSound = raceTime;
        sound.skid();
      }
      renderer.addSkidMark(backX, backY, car.angle);
    }
    if (car.offTrack && car.speed > 120) {
      particles.push({
        x: car.x + (Math.random() - 0.5) * 30,
        y: car.y + (Math.random() - 0.5) * 30,
        size: 4 + Math.random() * 5,
        life: 0.5,
        color: 'rgba(160,120,70,0.8)',
      });
    }
  }

  function update(dt) {
    if (phase === 'countdown') {
      countdownTimer += dt;
      const step = Math.floor(countdownTimer);
      if (step !== countdownStep) {
        countdownStep = step;
        if (step === 1) {
          countdownValue = '2';
          sound.countdownBeep(false);
        } else if (step === 2) {
          countdownValue = '1';
          sound.countdownBeep(false);
        } else if (step >= 3) {
          countdownValue = 'GO!';
          startRace();
        }
      }
      return;
    }
    if (phase !== 'racing') return;

    raceTime += dt;
    const input = readPlayerInput();
    stepCarPhysics(player, input, dt);
    for (const driver of drivers) stepRivalDriver(driver, dt, raceTime);

    // Simple circle collision: push overlapping cars apart.
    for (let i = 0; i < allCars.length; i += 1) {
      for (let j = i + 1; j < allCars.length; j += 1) {
        const a = allCars[i];
        const b = allCars[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const dist = Math.hypot(dx, dy);
        const min = 44;
        if (dist > 0.01 && dist < min) {
          const push = (min - dist) / 2;
          const nx = dx / dist;
          const ny = dy / dist;
          a.x -= nx * push;
          a.y -= ny * push;
          b.x += nx * push;
          b.y += ny * push;
        }
      }
    }

    for (const car of allCars) {
      updateLapProgress(car, TOTAL_LAPS, onLap, onFinish);
      spawnParticles(car, dt);
    }
    // Rivals keep racing after the player finishes, so the final position is real.
    for (const car of rivals) {
      if (!car.finished && car.lap > TOTAL_LAPS) car.finished = true;
    }

    for (let i = particles.length - 1; i >= 0; i -= 1) {
      particles[i].life -= dt * 1.4;
      if (particles[i].life <= 0) particles.splice(i, 1);
    }
    sound.updateEngine(player.speed, 560, true);
  }

  let lastTime = performance.now();
  let rafId = 0;
  function frame(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    update(dt);
    const position = racePositions(allCars).indexOf(player) + 1;
    renderer.render({
      player,
      cars: allCars,
      particles,
      camera: { x: player.x, y: player.y },
      phase,
      countdown: countdownValue,
      raceTime,
      bestLap,
      lapTimes,
      totalLaps: TOTAL_LAPS,
      totalTime,
      position,
    });
    rafId = requestAnimationFrame(frame);
  }
  rafId = requestAnimationFrame(frame);

  // Test hooks: used by the automated play-test and by ?shot= staging.
  // They never affect normal play.
  const api = {
    get phase() { return phase; },
    get lap() { return player.lap; },
    get speedKmh() { return Math.round(player.speed * 0.32); },
    get speed() { return player.speed; },
    get position() { return racePositions(allCars).indexOf(player) + 1; },
    get raceTime() { return raceTime; },
    get bestLap() { return bestLap; },
    get lapTimes() { return lapTimes; },
    get totalTime() { return totalTime; },
    get offTrack() { return player.offTrack; },
    get playerX() { return player.x; },
    get playerY() { return player.y; },
    get playerSample() { return player.sampleIndex; },
    get totalLaps() { return TOTAL_LAPS; },
    get title() { return GAME_TITLE; },
    beginCountdown,
    startRace,
    setAutodrive(value) { autodrive = value; },
    // Teleport the player to a fraction of the loop on a given lap (tests only).
    teleportTo(fraction, lap) {
      const idx = Math.floor(CIRCUIT_LENGTH * fraction) % CIRCUIT_LENGTH;
      const s = CIRCUIT[idx];
      player.x = s.x;
      player.y = s.y;
      player.angle = s.angle;
      player.vx = Math.cos(s.angle) * 300;
      player.vy = Math.sin(s.angle) * 300;
      player.sampleIndex = idx;
      player.prevSampleIndex = idx;
      player.lap = lap;
      player.checkpointsHit = lap === TOTAL_LAPS ? 3 : 0;
      if (lap > 1) {
        // Seed plausible lap history so staged mid-race / finish scenes show
        // realistic clocks instead of a fresh 0:00 timer.
        player.checkpointsHit = 3;
        const completedLaps = [21.634, 20.912];
        lapTimes = completedLaps.slice(0, lap - 1);
        bestLap = Math.min(...lapTimes);
        raceTime = (lap - 1) * 21.4 + fraction * 9;
        lapStartTime = raceTime - 19.8;
      }
    },
    // Park the first rival just behind the player on the track (staging only,
    // so a "battle" screenshot shows two cars together).
    stageRivalAlongside() {
      const rival = rivals[0];
      const idx = (player.sampleIndex - 26 + CIRCUIT_LENGTH) % CIRCUIT_LENGTH;
      const s = CIRCUIT[idx];
      rival.x = s.x;
      rival.y = s.y;
      rival.angle = s.angle;
      rival.vx = Math.cos(s.angle) * 300;
      rival.vy = Math.sin(s.angle) * 300;
      rival.sampleIndex = idx;
      rival.prevSampleIndex = idx;
      rival.lap = player.lap;
      rival.checkpointsHit = player.checkpointsHit;
    },
    destroy() {
      cancelAnimationFrame(rafId);
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    },
  };
  return api;
}
