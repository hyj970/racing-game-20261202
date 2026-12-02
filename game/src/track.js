// Sunset Circuit: the closed-loop track. A Catmull-Rom spline through hand-placed
// control points defines the racing line; sampled densely so the car, the lap logic,
// the AI rivals and the minimap all share one source of truth.
export const TRACK_HALF_WIDTH = 78;
export const WORLD_WIDTH = 2600;
export const WORLD_HEIGHT = 1700;

// Control points of the circuit, clockwise. Chosen for a memorable shape: a long
// main straight, a tight hairpin at the north-east, a sweeping S through the south.
const CONTROL_POINTS = [
  { x: 500, y: 340 },
  { x: 950, y: 250 },
  { x: 1500, y: 270 },
  { x: 1980, y: 380 },
  { x: 2200, y: 650 },
  { x: 2120, y: 1010 },
  { x: 1780, y: 1240 },
  { x: 1420, y: 1150 },
  { x: 1180, y: 1380 },
  { x: 820, y: 1450 },
  { x: 480, y: 1280 },
  { x: 330, y: 980 },
  { x: 300, y: 640 },
];

function catmullRom(p0, p1, p2, p3, t) {
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x:
      0.5 *
      (2 * p1.x +
        (-p0.x + p2.x) * t +
        (2 * p0.x - 5 * p1.x + 4 * p2.x - p3.x) * t2 +
        (-p0.x + 3 * p1.x - 3 * p2.x + p3.x) * t3),
    y:
      0.5 *
      (2 * p1.y +
        (-p0.y + p2.y) * t +
        (2 * p0.y - 5 * p1.y + 4 * p2.y - p3.y) * t2 +
        (-p0.y + 3 * p1.y - 3 * p2.y + p3.y) * t3),
  };
}

// Dense samples along the whole loop, plus a heading (tangent angle) per sample.
function sampleCircuit(points, stepsPerSegment) {
  const samples = [];
  const n = points.length;
  for (let i = 0; i < n; i += 1) {
    const p0 = points[(i - 1 + n) % n];
    const p1 = points[i];
    const p2 = points[(i + 1) % n];
    const p3 = points[(i + 2) % n];
    for (let s = 0; s < stepsPerSegment; s += 1) {
      samples.push(catmullRom(p0, p1, p2, p3, s / stepsPerSegment));
    }
  }
  for (let i = 0; i < samples.length; i += 1) {
    const a = samples[i];
    const b = samples[(i + 1) % samples.length];
    a.angle = Math.atan2(b.y - a.y, b.x - a.x);
  }
  return samples;
}

export const CIRCUIT = sampleCircuit(CONTROL_POINTS, 48);
export const CIRCUIT_LENGTH = CIRCUIT.length;

// Start line sits on the main straight, at sample 0.
export const START_SAMPLE = 0;

// Checkpoints at quarter marks of the loop: a lap only counts once the driver
// has passed all three in order, so cutting across the infield never scores.
export const CHECKPOINTS = [
  Math.floor(CIRCUIT_LENGTH * 0.25),
  Math.floor(CIRCUIT_LENGTH * 0.5),
  Math.floor(CIRCUIT_LENGTH * 0.75),
];

// Trackside scenery, placed once and drawn every frame. All positions are
// hand-picked to sit clear of the asphalt.
export const SCENERY = {
  trees: [
    { x: 700, y: 520, r: 26 }, { x: 850, y: 620, r: 20 }, { x: 1100, y: 480, r: 24 },
    { x: 1300, y: 560, r: 18 }, { x: 1650, y: 620, r: 26 }, { x: 1850, y: 820, r: 22 },
    { x: 1600, y: 950, r: 20 }, { x: 1250, y: 980, r: 24 }, { x: 950, y: 1050, r: 18 },
    { x: 700, y: 900, r: 26 }, { x: 600, y: 1150, r: 20 }, { x: 1000, y: 1250, r: 22 },
    { x: 1450, y: 1450, r: 26 }, { x: 1900, y: 1350, r: 20 }, { x: 2050, y: 520, r: 24 },
    { x: 420, y: 820, r: 22 }, { x: 2300, y: 900, r: 26 }, { x: 950, y: 1600, r: 20 },
    { x: 1750, y: 300, r: 18 }, { x: 1250, y: 180, r: 24 }, { x: 550, y: 180, r: 20 },
  ],
  tyreStacks: [
    { x: 1985, y: 560 }, { x: 2140, y: 880 }, { x: 1500, y: 1060 },
    { x: 1000, y: 1420 }, { x: 420, y: 1120 }, { x: 430, y: 520 },
  ],
  grandstand: { x: 480, y: 180, w: 420, h: 70 },
  lake: { x: 1080, y: 800, rx: 150, ry: 90 },
};

// Nearest sample index to (x, y), searching a window around a previous index
// so the lookup stays cheap while the car moves along the loop.
export function nearestSampleIndex(x, y, hintIndex) {
  const window = 60;
  let best = hintIndex;
  let bestDist = Infinity;
  for (let d = -window; d <= window; d += 1) {
    const i = (hintIndex + d + CIRCUIT_LENGTH) % CIRCUIT_LENGTH;
    const s = CIRCUIT[i];
    const dx = s.x - x;
    const dy = s.y - y;
    const dist = dx * dx + dy * dy;
    if (dist < bestDist) {
      bestDist = dist;
      best = i;
    }
  }
  return { index: best, distance: Math.sqrt(bestDist) };
}

// Distance from a point to the centreline, and whether it is on the asphalt.
export function trackDistance(x, y, hintIndex) {
  return nearestSampleIndex(x, y, hintIndex).distance;
}

export function isOnTrack(x, y, hintIndex) {
  return trackDistance(x, y, hintIndex) <= TRACK_HALF_WIDTH;
}

// Total lap length in world units, for the progress bar and distance displays.
export function circuitLengthUnits() {
  let total = 0;
  for (let i = 0; i < CIRCUIT.length; i += 1) {
    const a = CIRCUIT[i];
    const b = CIRCUIT[(i + 1) % CIRCUIT.length];
    total += Math.hypot(b.x - a.x, b.y - a.y);
  }
  return total;
}
