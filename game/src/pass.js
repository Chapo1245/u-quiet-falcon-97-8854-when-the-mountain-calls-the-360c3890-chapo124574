/* pass.js — the seeded mountain pass: nine connected regions.
 * One job: build the map, place the quest, the clue, the gear and the beasts.
 *
 * Layout: 3x3 regions. Each region is a room; neighbours join by corridors.
 * Tile legend:  # rock   . trail   , grass   T pine   ~ river   = bridge
 *               * ice    ^ peak    + gate    > way home   ! shrine   ? signpost
 *               o cache  X rockfall   @ you   g/w/s/B beasts   ♦ relic
 */

const MAP_W = 56;
const MAP_H = 38;

const ROOM_W = 15;
const ROOM_H = 9;

function roomRect(region) {
  const row = Math.floor(region / 3);
  const col = region % 3;
  return { x: 2 + col * 18, y: 2 + row * 12, w: ROOM_W, h: ROOM_H };
}

function regionAt(x, y) {
  for (let r = 0; r < 9; r++) {
    const rc = roomRect(r);
    if (x >= rc.x && x < rc.x + rc.w && y >= rc.y && y < rc.y + rc.h) return r;
  }
  return -1;
}

function makeTiles() {
  const tiles = [];
  for (let y = 0; y < MAP_H; y++) {
    tiles.push(new Array(MAP_W).fill('#'));
  }
  return tiles;
}

function carveRoom(tiles, rc) {
  for (let y = rc.y; y < rc.y + rc.h; y++) {
    for (let x = rc.x; x < rc.x + rc.w; x++) tiles[y][x] = '.';
  }
}

function carveH(tiles, x0, x1, y) {
  for (let x = Math.min(x0, x1); x <= Math.max(x0, x1); x++) {
    if (x > 0 && x < MAP_W - 1) tiles[y][x] = '.';
  }
}

function carveV(tiles, y0, y1, x) {
  for (let y = Math.min(y0, y1); y <= Math.max(y0, y1); y++) {
    if (y > 0 && y < MAP_H - 1) tiles[y][x] = '.';
  }
}

const GEAR_KINDS = ['rope', 'lantern', 'crampons', 'torch', 'rations', 'pickaxe'];
const GEAR_LABEL = {
  rope: 'Rope',
  lantern: 'Lantern',
  crampons: 'Crampons',
  torch: 'Torch',
  rations: 'Rations',
  pickaxe: 'Pickaxe',
};
const GEAR_BLURB = {
  rope: 'Cross the rope-bridge gap.',
  lantern: 'See inside the Dark Hollow.',
  crampons: 'Walk ice without slipping.',
  torch: 'Drive a beast off with flame.',
  rations: 'Lure a beast away from the path.',
  pickaxe: 'Clear a rockfall.',
};

const QUESTS = {
  relic: {
    name: 'Recover the Relic',
    targetTile: '♦',
    targetRegion: 8,
    clue: 'The relic sleeps where the river bends — REGION 9, the summit.',
    done: 'Relic recovered.',
  },
  curse: {
    name: 'Break the Curse',
    targetTile: '!',
    targetRegion: 6,
    clue: 'The curse coils round the shrine in REGION 7 — bring a lantern.',
    done: 'Curse broken.',
  },
  beast: {
    name: 'Drive Out the Beast',
    targetTile: 'B',
    targetRegion: 8,
    clue: 'The great beast dens in REGION 9 — it fears no flame while strong.',
    done: 'Beast driven out.',
  },
};

function generatePass(seed) {
  const rng = makeRng(seed);
  const tiles = makeTiles();

  // Rooms + corridors.
  for (let r = 0; r < 9; r++) carveRoom(tiles, roomRect(r));
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 2; col++) {
      const a = roomRect(row * 3 + col);
      const b = roomRect(row * 3 + col + 1);
      carveH(tiles, a.x + a.w - 1, b.x, a.y + 4);
    }
  }
  for (let col = 0; col < 3; col++) {
    for (let row = 0; row < 2; row++) {
      const a = roomRect(row * 3 + col);
      const b = roomRect((row + 1) * 3 + col);
      carveV(tiles, a.y + a.h - 1, b.y, a.x + 7);
    }
  }

  // Biomes, one per region (region 8 is always the summit, region 4 the crossroads).
  const biomes = rngShuffle(rng, ['meadow', 'pinewood', 'river', 'snowfield', 'cliffs', 'dark', 'meadow', 'pinewood']);
  const regionBiome = [];
  for (let r = 0; r < 9; r++) {
    if (r === 8) regionBiome[r] = 'summit';
    else if (r === 4) regionBiome[r] = 'crossroads';
    else regionBiome[r] = biomes[r < 4 ? r : r - 1] || 'meadow';
  }
  for (let r = 0; r < 9; r++) {
    const rc = roomRect(r);
    const biome = regionBiome[r];
    for (let y = rc.y + 1; y < rc.y + rc.h - 1; y++) {
      for (let x = rc.x + 1; x < rc.x + rc.w - 1; x++) {
        if (tiles[y][x] !== '.') continue;
        if (biome === 'meadow' && rngChance(rng, 0.16)) tiles[y][x] = ',';
        if (biome === 'pinewood' && rngChance(rng, 0.22)) tiles[y][x] = 'T';
        if (biome === 'snowfield' && rngChance(rng, 0.30)) tiles[y][x] = '*';
        if (biome === 'cliffs' && rngChance(rng, 0.14)) tiles[y][x] = '^';
      }
    }
    if (biome === 'river') {
      const by = rc.y + 4;
      for (let x = rc.x; x < rc.x + rc.w; x++) tiles[by][x] = '~';
      const bx = rc.x + rngInt(rng, 3, rc.w - 4);
      tiles[by][bx] = '=';
      tiles[by][bx + 1] = '=';
    }
  }

  // Quest: exactly one per seed.
  const questKey = rngPick(rng, ['relic', 'curse', 'beast']);
  const quest = QUESTS[questKey];
  const targetRoom = roomRect(quest.targetRegion);
  let targetPos;
  if (questKey === 'relic') {
    targetPos = { x: targetRoom.x + targetRoom.w - 2, y: targetRoom.y + 1 };
    tiles[targetPos.y][targetPos.x] = '♦';
  } else if (questKey === 'curse') {
    targetPos = { x: targetRoom.x + 7, y: targetRoom.y + 4 };
    tiles[targetPos.y][targetPos.x] = '!';
  } else {
    targetPos = { x: targetRoom.x + 7, y: targetRoom.y + 4 };
    // The great beast itself is the target; it is placed with the beasts.
  }

  // Signpost (the true clue) in region 2, near the entrance road.
  const signRoom = roomRect(1);
  const signPos = { x: signRoom.x + 2, y: signRoom.y + 4 };
  tiles[signPos.y][signPos.x] = '?';

  // Way home: the exit, in region 1 near the start.
  const startRoom = roomRect(0);
  const startPos = { x: startRoom.x + 7, y: startRoom.y + 4 };
  const exitPos = { x: startRoom.x + 1, y: startRoom.y + 1 };
  tiles[exitPos.y][exitPos.x] = '>';

  // Gear caches: one of each kind, spread over regions 0..5.
  const gearOrder = rngShuffle(rng, GEAR_KINDS.slice());
  const caches = [];
  const cacheRegions = rngShuffle(rng, [0, 1, 2, 3, 4, 5]);
  for (let i = 0; i < 6; i++) {
    const rc = roomRect(cacheRegions[i]);
    let gx = rc.x + rngInt(rng, 1, rc.w - 2);
    let gy = rc.y + rngInt(rng, 1, rc.h - 2);
    let tries = 0;
    while (tiles[gy][gx] !== '.' && tries < 20) {
      gx = rc.x + rngInt(rng, 1, rc.w - 2);
      gy = rc.y + rngInt(rng, 1, rc.h - 2);
      tries++;
    }
    if (tiles[gy][gx] === '.') {
      tiles[gy][gx] = 'o';
      caches.push({ kind: gearOrder[i], x: gx, y: gy, taken: false });
    }
  }

  // Beasts: ordinary encounters in regions 1..8, plus the great beast.
  const beasts = [];
  const beastKinds = [
    { ch: 'g', name: 'mountain goat', hp: 3, dmg: 1 },
    { ch: 'w', name: 'grey wolf', hp: 4, dmg: 2 },
    { ch: 's', name: 'snow wraith', hp: 5, dmg: 2 },
  ];
  const beastRegions = [1, 2, 3, 4, 5, 6, 7, 8, 2];
  for (let i = 0; i < beastRegions.length; i++) {
    const r = beastRegions[i];
    const rc = roomRect(r);
    const kind = regionBiome[r] === 'snowfield' ? beastKinds[2]
      : rngPick(rng, [beastKinds[0], beastKinds[1]]);
    let bx = rc.x + rngInt(rng, 1, rc.w - 2);
    let by = rc.y + rngInt(rng, 1, rc.h - 2);
    let tries = 0;
    while (tiles[by][bx] !== '.' && tries < 20) {
      bx = rc.x + rngInt(rng, 1, rc.w - 2);
      by = rc.y + rngInt(rng, 1, rc.h - 2);
      tries++;
    }
    if (tiles[by][bx] === '.') {
      beasts.push({ kind: kind.ch, name: kind.name, hp: kind.hp, maxHp: kind.hp, dmg: kind.dmg, x: bx, y: by, stirred: false, fled: false });
    }
  }
  if (questKey === 'beast') {
    beasts.push({ kind: 'B', name: 'the great beast', hp: 12, maxHp: 12, dmg: 3, x: targetPos.x, y: targetPos.y, stirred: false, fled: false, quest: true });
  }

  return {
    seed,
    tiles,
    regionBiome,
    questKey,
    quest,
    targetPos,
    signPos,
    startPos,
    exitPos,
    caches,
    beasts,
    storm: false,
    changed: false,
    lastCorridor: null,
  };
}

function tileAt(pass, x, y) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return '#';
  return pass.tiles[y][x];
}

function setTile(pass, x, y, ch) {
  if (x < 0 || y < 0 || x >= MAP_W || y >= MAP_H) return;
  pass.tiles[y][x] = ch;
}

const BLOCKED = { '#': true, '^': true, '~': true, X: true };
function isWalkable(pass, x, y) {
  return !BLOCKED[tileAt(pass, x, y)];
}

function beastAt(pass, x, y) {
  for (const b of pass.beasts) {
    if (!b.fled && b.hp > 0 && b.x === x && b.y === y) return b;
  }
  return null;
}

/* The pass changes once the quest is done: a rockfall blocks the old road,
 * a hidden trail opens, a storm rolls in, and the beasts grow bolder. */
function changePass(pass) {
  if (pass.changed) return;
  pass.changed = true;
  pass.storm = true;
  // Block the corridor between region 4 (crossroads) and region 1.
  const a = roomRect(1);
  const b = roomRect(4);
  const bx = a.x + 7;
  for (let y = a.y + a.h - 1; y <= b.y; y++) setTile(pass, bx, y, 'X');
  // Open a hidden trail from region 7 up to region 4 (a bent corridor).
  const r7 = roomRect(6);
  const r4 = roomRect(4);
  const hy = r7.y + 4;
  carveH(pass.tiles, r7.x + 7, r4.x + 2, hy);
  carveV(pass.tiles, hy, r4.y + r4.h - 1, r4.x + 2);
  // Stir the beasts: +1 damage, louder on the map.
  for (const beast of pass.beasts) {
    if (beast.hp > 0 && !beast.fled) {
      beast.stirred = true;
      beast.dmg += 1;
      beast.kind = beast.kind.toUpperCase();
    }
  }
}
