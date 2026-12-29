export const GameState = { LOADING: 'loading', SHOWCASE: 'showcase', RUNNING: 'running', PAUSED: 'paused', DOWN: 'down', OVER: 'over' };
/** Counters for one run. Everything shown to the player comes from here. */
export const newRun = seed => ({ seed, distance: 0, coins: 0, gifts: 0, giftCoins: 0, score: 0, lives: 3, revives: 0, jumps: 0, driftTime: 0, bestDrift: 0, nearMisses: 0, crashes: 0, smashed: 0, powersUsed: 0, topSpeed: 0, bestCombo: 1, time: 0, giftKinds: { red: 0, blue: 0, golden: 0, glowing: 0 } });
