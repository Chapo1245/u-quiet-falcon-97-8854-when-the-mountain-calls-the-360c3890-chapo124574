/* render.js — everything the player sees, drawn on one canvas.
 * One job: turn the game state into a readable screen at a glance.
 * Layout (1280x800): map left, quest panel right, log + credits below.
 */

const CELL = 16;
const MAP_X = 8;
const MAP_Y = 8;
const PANEL_X = 912;
const PANEL_W = 360;

const TILE_COLORS = {
  '#': '#232c40', '.': '#aab4c4', ',': '#6f9a5e', T: '#3f8f4f',
  '~': '#4a90b8', '=': '#c9a86a', '-': '#c9a86a', '*': '#dfe8f2',
  '^': '#7d8598', '>': '#e8b93c', '!': '#e8b93c', '?': '#e8b93c',
  o: '#e8b93c', X: '#8a5a3b', '♦': '#ffd94a',
};
const BEAST_COLORS = { g: '#d8a05a', w: '#c9c9c9', s: '#b48ce8', B: '#ff5a5a', G: '#e08a3a', W: '#e8e8e8', S: '#d0a0ff' };

function wrapText(text, maxChars) {
  const words = String(text).split(' ');
  const lines = [];
  let cur = '';
  for (const w of words) {
    if ((cur + ' ' + w).trim().length > maxChars && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = (cur + ' ' + w).trim();
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

function drawBar(ctx, x, y, w, h, frac, color) {
  ctx.fillStyle = '#1a2233';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = color;
  ctx.fillRect(x, y, Math.max(0, Math.min(1, frac)) * w, h);
  ctx.strokeStyle = '#4a5568';
  ctx.strokeRect(x + 0.5, y + 0.5, w, h);
}

function darkRegion(state) {
  const r = playerRegion(state);
  return state.pass.regionBiome[r] === 'dark' && !state.gear.lantern;
}

function drawMap(ctx, state) {
  const pass = state.pass;
  ctx.font = '16px "DejaVu Sans Mono", monospace';
  ctx.textBaseline = 'middle';
  const dim = darkRegion(state);
  for (let y = 0; y < MAP_H; y++) {
    for (let x = 0; x < MAP_W; x++) {
      const ch = pass.tiles[y][x];
      const inDark = dim && state.pass.regionBiome[regionAt(x, y)] === 'dark';
      ctx.fillStyle = inDark ? '#232838' : (TILE_COLORS[ch] || '#9aa3b2');
      ctx.fillText(ch, MAP_X + x * CELL + 8, MAP_Y + y * CELL + 8);
    }
  }
  // Beasts.
  for (const b of pass.beasts) {
    if (b.hp <= 0 || b.fled) continue;
    const inDark = dim && state.pass.regionBiome[regionAt(b.x, b.y)] === 'dark';
    if (inDark) continue;
    ctx.fillStyle = BEAST_COLORS[b.kind] || '#ff5a5a';
    ctx.font = 'bold 16px "DejaVu Sans Mono", monospace';
    ctx.fillText(b.kind, MAP_X + b.x * CELL + 8, MAP_Y + b.y * CELL + 8);
    ctx.font = '16px "DejaVu Sans Mono", monospace';
  }
  // The adventurer.
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 16px "DejaVu Sans Mono", monospace';
  ctx.fillText('@', MAP_X + state.player.x * CELL + 8, MAP_Y + state.player.y * CELL + 8);
  ctx.font = '16px "DejaVu Sans Mono", monospace';
  // Storm speckles over the changed pass.
  if (pass.storm) {
    ctx.fillStyle = 'rgba(223,232,242,0.5)';
    for (let i = 0; i < 40; i++) {
      const sx = MAP_X + ((i * 97 + state.turns * 13) % (MAP_W * CELL));
      const sy = MAP_Y + ((i * 57 + state.turns * 7) % (MAP_H * CELL));
      ctx.fillText('·', sx, sy);
    }
  }
  // Changed-pass banner across the top of the map.
  if (pass.changed && state.mode === 'play') {
    ctx.fillStyle = 'rgba(232,185,60,0.92)';
    ctx.fillRect(MAP_X, MAP_Y, MAP_W * CELL, 24);
    ctx.fillStyle = '#14100a';
    ctx.font = 'bold 13px "DejaVu Sans Mono", monospace';
    ctx.textAlign = 'center';
    ctx.fillText('THE PASS HAS CHANGED — the way back is not the way you came', MAP_X + (MAP_W * CELL) / 2, MAP_Y + 12);
    ctx.textAlign = 'left';
    ctx.font = '16px "DejaVu Sans Mono", monospace';
  }
}

function drawPanel(ctx, state) {
  const x = PANEL_X;
  let y = 16;
  ctx.textBaseline = 'top';
  function header(text) {
    ctx.fillStyle = '#e8b93c';
    ctx.font = 'bold 13px "DejaVu Sans Mono", monospace';
    ctx.fillText(text, x, y);
    y += 18;
    ctx.font = '13px "DejaVu Sans Mono", monospace';
    ctx.fillStyle = '#c9d1e0';
  }
  function line(text, color) {
    ctx.fillStyle = color || '#c9d1e0';
    const lines = wrapText(text, 42);
    for (const ln of lines) {
      ctx.fillText(ln, x, y);
      y += 17;
    }
  }
  header('SEED ' + state.seed);
  const r = playerRegion(state);
  line('REGION ' + (r + 1) + ' / 9 — ' + regionName(r));
  y += 6;
  header('QUEST — ' + state.pass.quest.name.toUpperCase());
  line(state.questDone ? 'DONE — return to the way home (>)' : 'Not done yet.', state.questDone ? '#7dd87d' : '#c9d1e0');
  y += 6;
  header('CLUE');
  line(state.clueKnown ? state.pass.quest.clue : 'Find the signpost (?) — it knows the true clue.', state.clueKnown ? '#ffd94a' : '#8a93a6');
  y += 6;
  header('GEAR');
  for (const kind of GEAR_KINDS) {
    const n = state.gear[kind];
    line(GEAR_LABEL[kind] + (n > 0 ? ' x' + n : ' —'), n > 0 ? '#ffd94a' : '#5a6376');
  }
  y += 6;
  header('VITALS');
  ctx.fillStyle = '#c9d1e0';
  ctx.fillText('HP ' + state.hp + '/' + state.maxHp, x, y);
  y += 17;
  drawBar(ctx, x, y, 200, 12, state.hp / state.maxHp, '#c0392b');
  y += 20;
  ctx.fillStyle = '#c9d1e0';
  ctx.fillText('Stamina ' + state.stamina + '/' + state.maxStamina, x, y);
  y += 17;
  drawBar(ctx, x, y, 200, 12, state.stamina / state.maxStamina, '#3a7ca5');
  y += 24;
  line('Stance: ' + (state.stance ? state.stance.toUpperCase() : 'none yet'), state.stance ? '#ffd94a' : '#8a93a6');
  line('Turns ' + state.turns + '   Beasts driven off ' + state.beastsDriven);
  line('Regions seen ' + Object.keys(state.regionsVisited).length + ' / 9');
  ctx.textBaseline = 'middle';
}

function drawBottom(ctx, state) {
  const y0 = 624;
  ctx.fillStyle = '#0e1424';
  ctx.fillRect(8, y0, 1264, 168);
  ctx.strokeStyle = '#2a3348';
  ctx.strokeRect(8.5, y0 + 0.5, 1264, 168);
  ctx.font = '13px "DejaVu Sans Mono", monospace';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#8a93a6';
  let y = y0 + 10;
  const recent = state.log.slice(-5);
  for (const msg of recent) {
    ctx.fillStyle = '#c9d1e0';
    const lines = wrapText(msg, 150);
    for (const ln of lines) {
      ctx.fillText(ln, 20, y);
      y += 16;
    }
  }
  ctx.fillStyle = '#8a93a6';
  ctx.fillText('Move: arrows / WASD / hjkl    E: catch breath    R: climb again    1-4: choose in a standoff', 20, 756);
  ctx.fillStyle = '#5a6376';
  ctx.fillText('WHEN THE MOUNTAIN CALLS — an original ASCII roguelike · all art drawn in ASCII in-game · no external assets', 20, 776);
  ctx.textBaseline = 'middle';
}

function drawChoice(ctx, state) {
  const beast = state.choiceBeast;
  if (!beast) return;
  const px = 150;
  const py = 150;
  const pw = 640;
  const ph = 330;
  ctx.fillStyle = 'rgba(10,14,26,0.94)';
  ctx.fillRect(px, py, pw, ph);
  ctx.strokeStyle = '#e8b93c';
  ctx.lineWidth = 2;
  ctx.strokeRect(px + 1, py + 1, pw - 2, ph - 2);
  ctx.lineWidth = 1;
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#e8b93c';
  ctx.font = 'bold 18px "DejaVu Sans Mono", monospace';
  ctx.fillText((state.choiceTitle || 'STANDOFF') + ' — a ' + beast.name + ' blocks the path!', px + 24, py + 18);
  ctx.font = '14px "DejaVu Sans Mono", monospace';
  ctx.fillStyle = '#c9d1e0';
  ctx.fillText('Beast HP ' + beast.hp + '/' + beast.maxHp + (beast.stirred ? '   (stirred — hits harder)' : ''), px + 24, py + 52);
  drawBar(ctx, px + 24, py + 74, 300, 12, beast.hp / beast.maxHp, '#c0392b');
  let y = py + 108;
  for (const c of state.choices) {
    ctx.font = 'bold 15px "DejaVu Sans Mono", monospace';
    if (c.usable) {
      ctx.fillStyle = '#ffd94a';
      ctx.fillText('[' + c.key + '] ' + c.label, px + 24, y);
    } else {
      ctx.fillStyle = '#5a6376';
      ctx.fillText('[x] ' + c.label + '  (not now)', px + 24, y);
    }
    y += 22;
    ctx.font = '13px "DejaVu Sans Mono", monospace';
    ctx.fillStyle = c.usable ? '#c9d1e0' : '#5a6376';
    for (const ln of wrapText(c.detail, 72)) {
      ctx.fillText('     ' + ln, px + 24, y);
      y += 16;
    }
    y += 8;
  }
  ctx.fillStyle = '#8a93a6';
  ctx.font = '13px "DejaVu Sans Mono", monospace';
  ctx.fillText('Press 1-4. Your stance holds until you pick another.', px + 24, py + ph - 26);
  ctx.textBaseline = 'middle';
}

function drawTitle(ctx, state) {
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, 1280, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = '#e8b93c';
  ctx.font = 'bold 52px "DejaVu Sans Mono", monospace';
  ctx.fillText('WHEN THE MOUNTAIN CALLS', 640, 150);
  ctx.fillStyle = '#c9d1e0';
  ctx.font = '20px "DejaVu Sans Mono", monospace';
  ctx.fillText('An ASCII roguelike — one adventurer, nine regions, one quest', 640, 230);
  ctx.fillStyle = '#ffd94a';
  ctx.font = 'bold 18px "DejaVu Sans Mono", monospace';
  ctx.fillText('9 regions  ·  3 quests  ·  6 gear  ·  4 beasts  ·  1 pass that changes', 640, 300);
  ctx.fillStyle = '#8a93a6';
  ctx.font = '16px "DejaVu Sans Mono", monospace';
  ctx.fillText('Seed ' + state.seed + '  —  Quest: ' + state.pass.quest.name, 640, 360);
  ctx.fillText('Move: arrows / WASD / hjkl    E: catch breath    1-4: choose in a standoff', 640, 410);
  ctx.fillStyle = '#ffb347';
  ctx.font = 'bold 22px "DejaVu Sans Mono", monospace';
  ctx.fillText('Press ENTER to climb', 640, 480);
  ctx.fillStyle = '#5a6376';
  ctx.font = '14px "DejaVu Sans Mono", monospace';
  ctx.fillText('An original ASCII roguelike · all art drawn in ASCII in-game · no external assets', 640, 560);
  ctx.fillText('Recover the relic, break the curse, or drive out the beast — then come home.', 640, 590);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
}

function drawEnd(ctx, state) {
  const won = state.mode === 'won';
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, 1280, 800);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'top';
  ctx.fillStyle = won ? '#7dd87d' : '#ff5a5a';
  ctx.font = 'bold 44px "DejaVu Sans Mono", monospace';
  ctx.fillText(won ? 'YOU ANSWERED THE CALL' : 'THE MOUNTAIN KEEPS YOU', 640, 130);
  ctx.fillStyle = '#c9d1e0';
  ctx.font = '18px "DejaVu Sans Mono", monospace';
  if (!won) ctx.fillText('Slain by ' + (state.deathCause || 'the mountain') + '.', 640, 210);
  else ctx.fillText('The quest is done, and you came home.', 640, 210);
  ctx.fillStyle = '#e8b93c';
  ctx.font = 'bold 18px "DejaVu Sans Mono", monospace';
  ctx.fillText('— RUN REPORT —', 640, 270);
  ctx.fillStyle = '#c9d1e0';
  ctx.font = '16px "DejaVu Sans Mono", monospace';
  const lines = [
    'Seed ' + state.seed,
    'Quest: ' + state.pass.quest.name + ' — ' + (state.questDone ? 'DONE' : 'not finished'),
    'Turns ' + state.turns + '   ·   Regions seen ' + Object.keys(state.regionsVisited).length + ' / 9',
    'Gear found: ' + (state.gearFound.length ? state.gearFound.join(', ') : 'none'),
    'Beasts driven off: ' + state.beastsDriven,
    'The pass ' + (state.pass.changed ? 'CHANGED behind you' : 'never changed'),
  ];
  let y = 310;
  for (const ln of lines) {
    ctx.fillText(ln, 640, y);
    y += 32;
  }
  ctx.fillStyle = '#8a93a6';
  ctx.font = '15px "DejaVu Sans Mono", monospace';
  ctx.fillText('Press R to climb again — a new seed, a new mountain.', 640, y + 30);
  ctx.fillStyle = '#5a6376';
  ctx.font = '14px "DejaVu Sans Mono", monospace';
  ctx.fillText('WHEN THE MOUNTAIN CALLS — an original ASCII roguelike · all art drawn in ASCII in-game', 640, 700);
  ctx.textAlign = 'left';
  ctx.textBaseline = 'middle';
}

function drawGame(canvas, state) {
  const ctx = canvas.getContext('2d');
  ctx.fillStyle = '#0b1020';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.textAlign = 'left';
  if (state.mode === 'title') {
    drawTitle(ctx, state);
    return;
  }
  if (state.mode === 'dead' || state.mode === 'won') {
    drawEnd(ctx, state);
    return;
  }
  drawMap(ctx, state);
  drawPanel(ctx, state);
  drawBottom(ctx, state);
  if (state.mode === 'choice') drawChoice(ctx, state);
}
