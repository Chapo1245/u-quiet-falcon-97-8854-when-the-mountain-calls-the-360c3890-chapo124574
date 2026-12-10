/* game.js — the run: state, turns, quests, death and the demo player.
 * One job: hold the game state and advance it one keyboard turn at a time.
 */

function logMsg(state, msg) {
  state.log.push(msg);
  if (state.log.length > 40) state.log.shift();
}

function newGame(seed) {
  const pass = generatePass(seed);
  const state = {
    seed: seed,
    rng: makeRng(hashSeed('mountain-' + seed)),
    pass: pass,
    player: { x: pass.startPos.x, y: pass.startPos.y },
    hp: 20,
    maxHp: 20,
    stamina: 10,
    maxStamina: 10,
    gear: { rope: 0, lantern: 0, crampons: 0, torch: 0, rations: 0, pickaxe: 0 },
    gearFound: [],
    mode: 'title',
    log: [],
    turns: 0,
    regionsVisited: {},
    questDone: false,
    clueKnown: false,
    beastsDriven: 0,
    choiceBeast: null,
    choices: [],
    choiceTitle: 'STANDOFF',
    stance: null,
    deathCause: null,
    banner: null,
  };
  state.regionsVisited[0] = true;
  logMsg(state, 'The mountain calls. Nine regions stand between you and the way home.');
  logMsg(state, 'Find the signpost (?) — it knows the true clue.');
  return state;
}

function hurtPlayer(state, dmg, cause) {
  if (state.mode === 'dead') return;
  state.hp -= dmg;
  if (state.hp <= 0) {
    state.hp = 0;
    state.mode = 'dead';
    state.deathCause = cause || 'the mountain';
    logMsg(state, 'You fall. The mountain keeps you.');
  }
}

function tileWalkableFor(state, x, y) {
  if (!isWalkable(state.pass, x, y)) return false;
  if (tileAt(state.pass, x, y) === '-' && !state.gear.rope) return false;
  return true;
}

function regionName(r) {
  return ['Pine Gate', 'Old Road', 'River Bend', 'Goat Trail', 'Crossroads', 'Wolf Wood', 'Shrine Steps', 'Snowfield', 'The Summit'][r] || 'Unknown';
}

function playerRegion(state) {
  const r = regionAt(state.player.x, state.player.y);
  return r < 0 ? 4 : r;
}

function pickupAt(state, x, y) {
  const tile = tileAt(state.pass, x, y);
  if (tile === 'o') {
    const cache = state.pass.caches.find((c) => c.x === x && c.y === y && !c.taken);
    if (cache) {
      cache.taken = true;
      setTile(state.pass, x, y, '.');
      const n = cache.kind === 'torch' ? 2 : cache.kind === 'rations' ? 2 : 1;
      state.gear[cache.kind] += n;
      state.gearFound.push(GEAR_LABEL[cache.kind]);
      logMsg(state, 'Found ' + GEAR_LABEL[cache.kind] + (n > 1 ? ' x' + n : '') + ' — ' + GEAR_BLURB[cache.kind]);
    }
  } else if (tile === '?') {
    if (!state.clueKnown) {
      state.clueKnown = true;
      logMsg(state, 'The signpost reads: "' + state.pass.quest.clue + '"');
    }
  } else if (tile === '♦') {
    setTile(state.pass, x, y, '.');
    state.questDone = true;
    logMsg(state, 'QUEST DONE — ' + state.pass.quest.done);
    changePass(state.pass);
    logMsg(state, 'THE PASS HAS CHANGED behind you. Find a new way home.');
  } else if (tile === '!') {
    if (!state.gear.lantern) {
      logMsg(state, 'The shrine stands in the dark — you need a Lantern to break the curse.');
    } else {
      setTile(state.pass, x, y, '.');
      state.questDone = true;
      logMsg(state, 'QUEST DONE — ' + state.pass.quest.done);
      changePass(state.pass);
      logMsg(state, 'THE PASS HAS CHANGED behind you. Find a new way home.');
    }
  } else if (tile === '>') {
    if (state.questDone) {
      state.mode = 'won';
      logMsg(state, 'You come down the mountain, the call answered.');
    } else {
      logMsg(state, 'The way home. Finish the quest first — the mountain is still calling.');
    }
  }
}

function tryMove(state, dx, dy) {
  if (state.mode !== 'play') return;
  const nx = state.player.x + dx;
  const ny = state.player.y + dy;
  const beast = beastAt(state.pass, nx, ny);
  if (beast) {
    openEncounter(state, beast);
    return;
  }
  const tile = tileAt(state.pass, nx, ny);
  if (tile === 'X') {
    if (state.gear.pickaxe) {
      setTile(state.pass, nx, ny, '.');
      logMsg(state, 'You clear the rockfall with your pickaxe.');
      state.turns++;
      beastsTakeTurn(state);
    } else {
      logMsg(state, 'Rockfall blocks the way — you need a Pickaxe, or another road.');
    }
    return;
  }
  if (tile === '-' && !state.gear.rope) {
    logMsg(state, 'A rope-bridge gap. You need a Rope to cross.');
    return;
  }
  if (!tileWalkableFor(state, nx, ny)) return;
  state.player.x = nx;
  state.player.y = ny;
  const r = regionAt(nx, ny);
  if (r >= 0) state.regionsVisited[r] = true;
  if (tile === '*') {
    if (!state.gear.crampons) {
      state.stamina -= 2;
      logMsg(state, 'You slip on the ice. (-2 stamina)');
      if (state.stamina <= 0) {
        state.stamina = 0;
        hurtPlayer(state, 1, 'a fall on the ice');
      }
    }
  }
  if (state.stamina < state.maxStamina) state.stamina += 1;
  pickupAt(state, nx, ny);
  if (state.mode === 'play') {
    state.turns++;
    beastsTakeTurn(state);
  }
}

function beastsTakeTurn(state, skipBeast) {
  if (state.mode !== 'play') return;
  for (const beast of state.pass.beasts) {
    if (beast === skipBeast) continue;
    if (beast.hp <= 0 || beast.fled) continue;
    const dx = state.player.x - beast.x;
    const dy = state.player.y - beast.y;
    const dist = Math.abs(dx) + Math.abs(dy);
    if (dist === 1) {
      hurtPlayer(state, beast.dmg, 'a ' + beast.name);
      logMsg(state, 'The ' + beast.name + ' hits you for ' + beast.dmg + '.');
      if (state.mode !== 'play') return;
      continue;
    }
    let mx = 0;
    let my = 0;
    if (dist <= 6) {
      if (Math.abs(dx) > Math.abs(dy)) mx = Math.sign(dx);
      else my = Math.sign(dy);
    } else if (rngChance(state.rng, 0.3)) {
      const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
      const d = rngPick(state.rng, dirs);
      mx = d[0];
      my = d[1];
    }
    if (mx !== 0 || my !== 0) {
      const bx = beast.x + mx;
      const by = beast.y + my;
      if (isWalkable(state.pass, bx, by) && !beastAt(state.pass, bx, by) && !(bx === state.player.x && by === state.player.y)) {
        beast.x = bx;
        beast.y = by;
      }
    }
  }
}

const MOVE_KEYS = {
  ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0],
  w: [0, -1], s: [0, 1], a: [-1, 0], d: [1, 0],
  W: [0, -1], S: [0, 1], A: [-1, 0], D: [1, 0],
  k: [0, -1], j: [0, 1], h: [-1, 0], l: [1, 0],
};

function pressKey(state, key) {
  if (state.mode === 'title') {
    if (key === 'Enter' || key === ' ') {
      state.mode = 'play';
      logMsg(state, 'You step onto the pass. Region 1 — ' + regionName(0) + '.');
    }
    return;
  }
  if (state.mode === 'dead' || state.mode === 'won') {
    if (key === 'r' || key === 'R') {
      const fresh = newGame(state.seed);
      copyStateInto(state, fresh);
    }
    return;
  }
  if (state.mode === 'choice') {
    if (['1', '2', '3', '4'].includes(key)) resolveEncounterChoice(state, key);
    return;
  }
  if (MOVE_KEYS[key]) {
    const d = MOVE_KEYS[key];
    tryMove(state, d[0], d[1]);
    return;
  }
  if (key === 'e' || key === 'E') {
    state.stamina = Math.min(state.maxStamina, state.stamina + 2);
    logMsg(state, 'You catch your breath. (+2 stamina)');
    state.turns++;
    beastsTakeTurn(state);
  }
}

function copyStateInto(state, fresh) {
  for (const k of Object.keys(fresh)) state[k] = fresh[k];
}

/* ---------- pathfinding + the demo player ---------- */

function findPath(state, from, to) {
  // BFS over walkable tiles; returns a list of [dx,dy] steps, or null.
  const key = (x, y) => x + ',' + y;
  const prev = new Map();
  const queue = [[from.x, from.y]];
  prev.set(key(from.x, from.y), null);
  while (queue.length) {
    let [cx, cy] = queue.shift();
    if (cx === to.x && cy === to.y) {
      const steps = [];
      let cur = key(cx, cy);
      while (prev.get(cur)) {
        const p = prev.get(cur);
        steps.unshift([cx - p[0], cy - p[1]]);
        cx = p[0];
        cy = p[1];
        cur = key(cx, cy);
      }
      return steps;
    }
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const ny = cy + dy;
      if (prev.has(key(nx, ny))) continue;
      if (!tileWalkableFor(state, nx, ny)) continue;
      if (beastAt(state.pass, nx, ny)) continue;
      prev.set(key(nx, ny), [cx, cy]);
      queue.push([nx, ny]);
    }
  }
  return null;
}

function nearestBeast(state) {
  let best = null;
  let bestD = 1e9;
  for (const b of state.pass.beasts) {
    if (b.hp <= 0 || b.fled) continue;
    const d = Math.abs(b.x - state.player.x) + Math.abs(b.y - state.player.y);
    if (d < bestD) {
      bestD = d;
      best = b;
    }
  }
  return best;
}

function sleep(ms) {
  return new Promise((res) => setTimeout(res, ms));
}

/* Pick the first usable choice in a standoff (used by the demo player). */
function pressSmartChoice(state) {
  if (state.mode !== 'choice') return;
  const c = state.choices.find((ch) => ch.usable);
  if (c) pressKey(state, c.key);
}

async function walkPath(state, steps) {
  for (const [dx, dy] of steps) {
    if (state.mode !== 'play') return false;
    tryMove(state, dx, dy);
    await sleep(30);
  }
  return state.mode === 'play';
}

async function walkTo(state, target) {
  // Beasts wander onto the road; if one blocks us, fight it and re-route.
  for (let attempt = 0; attempt < 6; attempt++) {
    if (state.mode !== 'play') return false;
    if (state.player.x === target.x && state.player.y === target.y) return true;
    const path = findPath(state, state.player, target);
    if (!path) return false;
    const arrived = await walkPath(state, path);
    if (arrived && state.player.x === target.x && state.player.y === target.y) return true;
    if (state.mode === 'choice') {
      pressSmartChoice(state);
      await sleep(60);
      continue;
    }
    if (arrived) return state.player.x === target.x && state.player.y === target.y;
  }
  return state.player.x === target.x && state.player.y === target.y;
}

async function lanternCachePos(state) {
  const c = state.pass.caches.find((cc) => cc.kind === 'lantern' && !cc.taken);
  return c ? { x: c.x, y: c.y } : null;
}

async function walkToStopOnChoice(state, target) {
  // Walk toward a target, but STOP the moment a standoff opens (for the
  // encounter demo: the open prompt IS the screenshot).
  for (let attempt = 0; attempt < 6; attempt++) {
    if (state.mode === 'choice') return 'choice';
    if (state.mode !== 'play') return 'blocked';
    if (state.player.x === target.x && state.player.y === target.y) return 'arrived';
    const path = findPath(state, state.player, target);
    if (!path) return 'blocked';
    for (const [dx, dy] of path) {
      if (state.mode === 'choice') return 'choice';
      if (state.mode !== 'play') return 'blocked';
      tryMove(state, dx, dy);
      await sleep(30);
    }
    if (state.player.x === target.x && state.player.y === target.y) return 'arrived';
  }
  return 'blocked';
}

async function bumpNearestBeast(state) {
  // Walk up to the nearest beast and bump it, leaving the prompt open.
  for (let attempt = 0; attempt < 5; attempt++) {
    if (state.mode === 'choice') return true;
    if (state.mode !== 'play') return false;
    const beast = nearestBeast(state);
    if (!beast) return false;
    let tried = false;
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const spot = { x: beast.x + dx, y: beast.y + dy };
      if (!tileWalkableFor(state, spot.x, spot.y) || beastAt(state.pass, spot.x, spot.y)) continue;
      tried = true;
      const r = await walkToStopOnChoice(state, spot);
      if (r === 'choice') return true;
      if (r === 'arrived') {
        const bdx = Math.sign(beast.x - state.player.x);
        const bdy = Math.sign(beast.y - state.player.y);
        if (bdx === 0 && bdy === 0) break;
        tryMove(state, bdx, bdy);
        if (state.mode === 'choice') return true;
      }
      break;
    }
    if (!tried) return false;
    await sleep(40);
  }
  return state.mode === 'choice';
}

async function walkAdjacentToBeast(state, beast) {
  // Beasts wander, so re-aim at their current tile each attempt.
  for (let attempt = 0; attempt < 4; attempt++) {
    if (state.mode !== 'play' || beast.hp <= 0 || beast.fled) return false;
    const spots = [];
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const sx = beast.x + dx;
      const sy = beast.y + dy;
      if (tileWalkableFor(state, sx, sy) && !beastAt(state.pass, sx, sy)) spots.push({ x: sx, y: sy });
    }
    let bumped = false;
    for (const spot of spots) {
      if (await walkTo(state, spot)) {
        const dx = Math.sign(beast.x - state.player.x);
        const dy = Math.sign(beast.y - state.player.y);
        if (dx === 0 && dy === 0) continue;
        tryMove(state, dx, dy);
        bumped = true;
        break;
      }
    }
    if (state.mode === 'choice') return true;
    if (!bumped) return false;
    await sleep(40);
  }
  return state.mode === 'choice';
}

async function walkNextToBeast(state, beast) {
  // Walk to a tile next to the beast WITHOUT bumping it (for the end demo).
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
    const spot = { x: beast.x + dx, y: beast.y + dy };
    if (tileWalkableFor(state, spot.x, spot.y) && !beastAt(state.pass, spot.x, spot.y)) {
      if (await walkTo(state, spot)) return true;
    }
  }
  return false;
}

async function runDemo(state, name) {
  // Plays the game itself, through the same tryMove/resolve functions the
  // keyboard uses, so every screenshot is a real game state.
  pressKey(state, 'Enter');
  await sleep(120);
  if (name === 'cover') {
    await walkTo(state, state.pass.signPos);
    const mid = roomRect(1);
    await walkTo(state, { x: mid.x + 7, y: mid.y + 4 });
  } else if (name === 'encounter') {
    await walkTo(state, state.pass.signPos);
    await bumpNearestBeast(state);
  } else if (name === 'return') {
    await walkTo(state, state.pass.signPos);
    // The curse needs a lantern first; fetch it before the shrine.
    if (state.pass.questKey === 'curse' && !state.gear.lantern) {
      const lc = await lanternCachePos(state);
      if (lc) await walkTo(state, lc);
    }
    // Complete the quest: walk to the target and step on it (relic/shrine).
    // For a beast quest the demo fights instead.
    if (state.pass.questKey === 'beast') {
      const boss = state.pass.beasts.find((b) => b.quest);
      while (boss && boss.hp > 0 && state.mode === 'play') {
        if (!(await walkAdjacentToBeast(state, boss))) break;
        if (state.mode === 'choice') {
          pressSmartChoice(state);
          await sleep(60);
        }
      }
    } else {
      await walkTo(state, state.pass.targetPos);
    }
    // Walk part of the way home through the changed pass.
    const mid = roomRect(4);
    await walkTo(state, { x: mid.x + 7, y: mid.y + 4 });
  } else if (name === 'end') {
    await walkTo(state, state.pass.signPos);
    if (state.pass.questKey === 'curse' && !state.gear.lantern) {
      const lc = await lanternCachePos(state);
      if (lc) await walkTo(state, lc);
    }
    if (state.pass.questKey !== 'beast') await walkTo(state, state.pass.targetPos);
    else {
      const boss = state.pass.beasts.find((b) => b.quest);
      while (boss && boss.hp > 0 && state.mode === 'play') {
        if (!(await walkAdjacentToBeast(state, boss))) break;
        if (state.mode === 'choice') {
          pressSmartChoice(state);
          await sleep(60);
        }
      }
    }
    // Now stand beside a beast and let it do its worst until the run ends.
    let guard = 0;
    while (state.mode === 'play' && guard < 12) {
      guard++;
      const beast = nearestBeast(state);
      if (!beast) break;
      if (!(await walkNextToBeast(state, beast))) break;
      let rests = 0;
      while (state.mode === 'play' && rests < 30) {
        rests++;
        pressKey(state, 'e');
        await sleep(40);
      }
    }
  }
  window.__demoDone = true;
}
