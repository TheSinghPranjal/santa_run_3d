// Every balancing value lives here. Nothing in the gameplay code is hard-coded:
// change a number, rebuild (npm run build) and the game follows.
export const PROTOCOL_VERSION = 1;

export const PLAYER = {
  lives: 3,
  maxLives: 5,
  halfWidth: 0.34,
  halfLength: 0.42,
  height: 1.75,
  steerSpeed: 7.4,        // m/s sideways at full input
  steerAccel: 34,         // how fast sideways speed builds
  steerFriction: 9.5,     // how fast it dies when input stops
  airControl: 0.72,
  dragGain: 2.1,          // finger travel (screen widths) -> steering target
  gravity: 25,
  jumpVelocity: 8.7,
  jumpBuffer: 0.14,
  coyoteTime: 0.09,
  landingTime: 0.22,
  hitInvulnerable: 1.9,
  reviveInvulnerable: 3.0,
  slipTime: 0.9,
};

export const DRIFT = {
  steerBoost: 1.5,        // drifting really does turn harder
  accelBoost: 1.45,
  speedScale: 0.94,
  fullMeter: 2.2,         // seconds for the x3 multiplier
  maxMultiplier: 3,
  releaseBoost: 2.6,      // m/s kick after a good drift
  minForBoost: 0.8,
};

export const SPEED = {
  start: 12,
  max: 31,
  // distance (m) -> cruising speed (m/s); interpolated with a smooth curve
  curve: [[0, 12], [500, 13.4], [1000, 15], [2000, 18], [3500, 21.5], [5000, 24.5], [8000, 27.5], [14000, 31]],
  approach: 0.6,          // 1/s — never jumps
  hitScale: 0.5,          // speed right after a crash
  rocket: 13,             // extra m/s while boosting
};

export const DIFFICULTY = {
  // distance -> 0..1 challenge level
  curve: [[0, 0], [250, 0.08], [500, 0.16], [1000, 0.3], [2000, 0.48], [3500, 0.68], [5000, 0.84], [9000, 1]],
  safeStart: 55,          // metres with no obstacles
  reactionEasy: 1.75,     // seconds between obstacle rows
  reactionHard: 0.98,
  movingFrom: 0.14,       // first moving obstacles
  movingChance: 0.34,
  doubleRowFrom: 0.22,
  fullWidthFrom: 0.1,     // rows that must be jumped
  giftEvery: [38, 75],
  powerEvery: [210, 340],
};

export const POWERS = {
  magnet: { label: 'Gift Magnet', duration: 8, perLevel: 1.6, radius: 9, radiusPerLevel: 1.2, color: '#ff4f6d' },
  shield: { label: 'Snow Shield', duration: 14, perLevel: 2.5, hits: 1, hitsEvery: 2, color: '#7fdcff' },
  rocket: { label: 'Rocket Boost', duration: 4.2, perLevel: 0.6, color: '#ff9a3c' },
  superJump: { label: 'Super Jump', duration: 9, perLevel: 1.5, jump: 1.42, color: '#8dff7a' },
  wings: { label: 'Santa Wings', duration: 6, perLevel: 0.9, height: 3.1, color: '#ffe9a8' },
  doubleCoins: { label: 'Double Coins', duration: 11, perLevel: 1.8, factor: 2, color: '#ffd23f' },
};
export const POWER_IDS = Object.keys(POWERS);
export const POWER_COOLDOWN = 0.6;

export const GIFTS = {
  red: { value: 10, weight: 58, color: '#d8232f', ribbon: '#fff3d6' },
  blue: { value: 20, weight: 27, color: '#2f74d8', ribbon: '#eaf6ff' },
  golden: { value: 50, weight: 12, color: '#f0b52c', ribbon: '#c8161d' },
  glowing: { value: 120, weight: 3, color: '#b98cff', ribbon: '#fff6b8' },
};
export const COMBO = { window: 1.6, step: 8, max: 5 };

export const CAMERA = {
  distance: 6.7,
  height: 3.15,
  lookAhead: 9.5,
  lookHeight: 0.75,
  fov: 64,
  boostFov: 82,
  stiffness: 7.5,         // spring follow
  lateralFollow: 0.86,
  jumpFollow: 0.34,
  sensitivity: 1,
  introTime: 3.1,         // the opening pull-down
  introHeight: 25,
  introDistance: 19,
};

export const WORLD = {
  chunkLength: 96,
  activeChunks: 5,        // 1 behind/under + 4 ahead
  rows: 48,
  trackHalf: 5,
  narrowHalf: 3.7,
  rebaseEvery: 960,       // floating origin: keeps numbers small forever
};

// the box around Santa that gets live shadows (metres, seen from the sun). Ground
// further away uses shadows baked into the terrain when its chunk is built.
export const SHADOW = { left: -23, right: 23, top: 30, bottom: -22, ahead: 40 };
// metres at which scenery drops to a simpler model, then to a flat impostor
export const LOD = { tree: [34, 85], plant: [26], rock: [30], prop: [24, 75], obstacle: 42, coin: 24, grassFar: 72, fernFar: 115, plantFar: 170, smallFar: 130 };

// quality tiers — the engine drops a tier by itself when frames run slow
export const QUALITY = {
  low: { dpr: 1, msaa: 0, shadow: 1024, staticShadows: false, detail: 0.7, impostor: 128, bloomFrom: 4, reflect: 0, ao: false, rays: false, bloom: true, grass: 0.22, trees: 0.6, particles: 260, far: 320 },
  medium: { dpr: 1.35, msaa: 2, shadow: 1536, staticShadows: true, detail: 1, impostor: 256, bloomFrom: 4, reflect: 0.3, reflectEvery: 2, ao: false, rays: true, bloom: true, grass: 0.55, trees: 0.85, particles: 560, far: 420 },
  high: { dpr: 1.8, msaa: 4, shadow: 2048, staticShadows: true, detail: 1.6, impostor: 256, bloomFrom: 2, reflect: 0.45, reflectEvery: 1, ao: true, rays: true, bloom: true, grass: 1, trees: 1, particles: 1000, far: 460 },
};

const TROPIC_GROUND = { path: ['#f4e2c4', '#cfae86'], edge: ['#d9b27a', '#a87a48'], cover: ['#6aa338', '#2f6a28'], rock: ['#8b7a68', '#4d4138'], bed: '#e3c79c', pathKind: 'sand' };
const SNOW_GROUND = { path: ['#f3f8ff', '#cfe0f5'], edge: ['#f7fbff', '#dbe8f8'], cover: ['#eef5ff', '#c4d6ee'], rock: ['#7d8796', '#454d5c'], bed: '#7fb0cf', pathKind: 'snow' };

export const WORLDS = {
  tropical: {
    label: 'Lantern Bay', biome: 'tropical',
    sun: { az: 0.15, el: 0.21, color: '#ffc27a', power: 5.4 }, shadowTint: '#5b52a8',
    sky: { zenith: '#3a82cc', mid: '#5fb0d2', horizon: '#ffd09a', glow: '#ff9348', cloud: '#ffdcb4', stars: 0 },
    ambient: { sky: '#9cc4f5', ground: '#8f7a62', power: 1.75 },
    fog: { density: 0.0030, height: 0.05, color: '#e3bfa6' }, exposure: 0.74,
    ground: TROPIC_GROUND, water: { shallow: '#3fd3c2', deep: '#07617a', foam: '#fff6e6', frozen: 0 }, ocean: ['#1c8fa3', '#0b4a6e'],
    air: 'pollen', lantern: '#ff9d3c', bloom: 0.58,
  },
  snow: {
    label: 'Frostpine Peak', biome: 'snow',
    sun: { az: 0.18, el: 0.22, color: '#ffc27e', power: 5.2 }, shadowTint: '#4a68b8',
    sky: { zenith: '#4a88d8', mid: '#86b8ea', horizon: '#ffdcb8', glow: '#ffa860', cloud: '#fff0e2', stars: 0 },
    ambient: { sky: '#b5d2ff', ground: '#93a6c8', power: 0.95 },
    fog: { density: 0.0034, height: 0.05, color: '#d9d3e2' }, exposure: 0.62,
    ground: SNOW_GROUND, water: { shallow: '#a9e0f2', deep: '#2f7fa8', foam: '#ffffff', frozen: 1 }, ocean: ['#dfe9f6', '#a9c0de'],
    air: 'snow', lantern: '#ffae4a', bloom: 0.55,
  },
  lagoon: {
    label: 'Moonlit Lagoon', biome: 'tropical',
    sun: { az: 0.14, el: 0.30, color: '#9fc0ff', power: 2.5 }, shadowTint: '#2a3a86',
    sky: { zenith: '#0a1236', mid: '#1d2f66', horizon: '#5a5f9c', glow: '#8fa8ff', cloud: '#4a5688', stars: 1 },
    ambient: { sky: '#6d86d8', ground: '#3a3f6a', power: 0.95 },
    fog: { density: 0.0055, height: 0.05, color: '#3a4684' }, exposure: 1.32,
    ground: TROPIC_GROUND, water: { shallow: '#35d6d0', deep: '#0a2f6a', foam: '#d9ecff', frozen: 0 }, ocean: ['#24407e', '#0b1740'],
    air: 'fireflies', lantern: '#ff9a3a', bloom: 0.95,
  },
  aurora: {
    label: 'Aurora Ridge', biome: 'snow',
    sun: { az: -0.16, el: 0.30, color: '#a8d4ff', power: 2.3 }, shadowTint: '#2f3f9a',
    sky: { zenith: '#070d2c', mid: '#142a5a', horizon: '#3d6a94', glow: '#7ab8ff', cloud: '#33507e', stars: 1, aurora: 1 },
    ambient: { sky: '#6f9ae0', ground: '#4d6aa6', power: 0.9 },
    fog: { density: 0.0056, height: 0.045, color: '#355a8a' }, exposure: 1.16,
    ground: SNOW_GROUND, water: { shallow: '#7fe3f0', deep: '#174a86', foam: '#eaf8ff', frozen: 1 }, ocean: ['#5272a8', '#223a6c'],
    air: 'snow', lantern: '#ffa23c', bloom: 0.9,
  },
};

export const OUTFITS = {
  //          coat       fur        leather    gold       pants      boots      glove      hat        scarf      extra
  classic: { p: ['#c9151c', '#f8f4ec', '#17120f', '#f2b632', '#a81217', '#1b1513', '#1d6a3a', '#c9151c', '#1f7a43', '#8a5a34'], acc: [] },
  cool: { p: ['#16336b', '#eef3f8', '#0e0e12', '#e8edf2', '#1b2233', '#f0f0f0', '#ff5a36', '#16336b', '#ff5a36', '#8a5a34'], acc: ['glasses'] },
  elf: { p: ['#1c8a3e', '#fff4d8', '#5a3216', '#f2b632', '#c8161d', '#7a3d18', '#c8161d', '#1c8a3e', '#c8161d', '#8a5a34'], acc: ['ears'] },
  snow: { p: ['#dcebfa', '#ffffff', '#5b7fa8', '#cfe8ff', '#a9c8e8', '#6f93bd', '#7fb4e0', '#cfe3f8', '#4a9ad8', '#8a5a34'], acc: [], rough: 0.45 },
  golden: { p: ['#d99a1c', '#fff6df', '#4a2410', '#ffe17a', '#b8790f', '#5a2f12', '#8f1018', '#d99a1c', '#8f1018', '#8a5a34'], acc: ['crown'], rough: 0.3, metal: 0.55 },
  reindeer: { p: ['#8a5530', '#ecd9b8', '#2c1c14', '#f2b632', '#6d4022', '#2c1c14', '#5d3820', '#8a5530', '#c8161d', '#a97a4a'], acc: ['antlers'] },
};
export const BOARDS = {
  classic: { deck: '#c8161d', deck2: '#fff3dd', edge: '#e8b86a', wheel: '#fff3dd', glow: '#ff5a3c', glowPower: 0, art: 'stripes' },
  express: { deck: '#14643a', deck2: '#c8161d', edge: '#f2c04a', wheel: '#c8161d', glow: '#ffd23f', glowPower: 0.25, art: 'candy' },
  ice: { deck: '#7fd4f5', deck2: '#f4fcff', edge: '#d9f4ff', wheel: '#bfeaff', glow: '#6fe0ff', glowPower: 0.9, art: 'ice' },
  golden: { deck: '#e0a21e', deck2: '#fff0b0', edge: '#ffe28a', wheel: '#ffdf70', glow: '#ffcf4a', glowPower: 0.7, art: 'star', metal: 0.75 },
  neon: { deck: '#1a1030', deck2: '#ff3ea5', edge: '#38f2ff', wheel: '#ff3ea5', glow: '#ff3ea5', glowPower: 1.8, art: 'grid' },
  aurora: { deck: '#0f2a4a', deck2: '#49ffb0', edge: '#a98cff', wheel: '#49ffb0', glow: '#49ffc0', glowPower: 1.5, art: 'aurora' },
};
export const TRAILS = {
  snow: { a: '#ffffff', b: '#cfe9ff', glow: 0.35, spark: 0 },
  rainbow: { a: '#ff4f6d', b: '#4fc3ff', glow: 1.0, spark: 0.25, rainbow: 1 },
  goldSpark: { a: '#ffe27a', b: '#ff9a2c', glow: 1.3, spark: 1 },
  star: { a: '#c9a6ff', b: '#7ff0ff', glow: 1.3, spark: 0.8, star: 1 },
};
