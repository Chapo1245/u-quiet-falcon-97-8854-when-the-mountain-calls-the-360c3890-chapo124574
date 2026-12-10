/* encounter.js — VARIANT B "STANCE".
 * One job: resolve what happens when the adventurer meets a beast.
 *
 * The ordinary encounter is a choice of stance, and the stance you pick
 * shapes the whole fight that follows. When the adventurer bumps a beast,
 * the game stops and offers four real choices, each with a different,
 * visible cost and outcome:
 *   1 BOLD       — hit +2, but take +1. Kills fast, hurts.
 *   2 WARY       — deal 1 less, take 1 less; twice wary and the beast
 *                  loses interest and pads off. Slow, safe, ends the fight.
 *   3 LURE       — spend 1 ration; the beast follows the food away and
 *                  the path opens. Costs a scarce ration, costs no health.
 *   4 GIVE GROUND— step back one tile, no damage, the beast keeps the path.
 * The stance you pick is remembered and shown in the vitals panel, so the
 * next bump with the same beast keeps the same trade-off. Standing on a
 * bridge or a ridge (a = or ^ tile beside you) steadies your footing:
 * +1 to your hit while bold. The great beast cannot be lured — it must
 * be fought down, and it ignores wary patience (it never loses interest).
 */

function encounterChoices(state, beast) {
  const gear = state.gear;
  const isGreat = !!beast.quest;
  const onHighGround = tileAt(state.pass, state.player.x, state.player.y - 1) === '^'
    || tileAt(state.pass, state.player.x, state.player.y + 1) === '^'
    || tileAt(state.pass, state.player.x, state.player.y) === '=';
  return [
    {
      key: '1', label: 'BOLD — strike hard', detail: 'Hit 4-5' + (onHighGround ? ' (+1 high ground)' : '') + ', take +1 back. Fast, costly.',
      usable: true,
    },
    {
      key: '2', label: 'WARY — weather it', detail: isGreat ? 'Deal 1 less, take 1 less. It will not lose interest.' : 'Deal 1 less, take 1 less. Twice wary and it pads off.',
      usable: true,
    },
    {
      key: '3', label: 'LURE — spend a ration', detail: isGreat ? 'Too proud — it ignores the food.' : 'Spend 1 ration. It follows the food away.',
      usable: !isGreat && (gear.rations || 0) > 0,
      cost: 'rations',
    },
    {
      key: '4', label: 'GIVE GROUND — step back', detail: 'No damage, no gain. The beast keeps the path.',
      usable: true,
    },
  ];
}

function openEncounter(state, beast) {
  state.mode = 'choice';
  state.choiceBeast = beast;
  state.choices = encounterChoices(state, beast);
  state.choiceTitle = 'STANCE';
  logMsg(state, 'A ' + beast.name + ' squares up! Choose your stance:');
}

function resolveEncounterChoice(state, key) {
  const beast = state.choiceBeast;
  if (!beast || beast.hp <= 0) {
    state.mode = 'play';
    state.choiceBeast = null;
    return;
  }
  const choice = state.choices.find((c) => c.key === key);
  if (!choice || !choice.usable) {
    logMsg(state, 'You cannot do that — nothing to spend.');
    return;
  }
  const rng = state.rng;
  const onHighGround = tileAt(state.pass, state.player.x, state.player.y - 1) === '^'
    || tileAt(state.pass, state.player.x, state.player.y + 1) === '^';
  if (key === '1') {
    state.stance = 'bold';
    const hit = rngInt(rng, 2, 3) + 2 + (onHighGround ? 1 : 0);
    beast.hp -= hit;
    logMsg(state, 'Bold! You strike the ' + beast.name + ' for ' + hit + '.');
    if (beast.hp <= 0) {
      beast.hp = 0;
      state.beastsDriven++;
      logMsg(state, 'The ' + beast.name + ' falls. The path is yours.');
      if (beast.quest) questBeastDown(state, beast);
    } else {
      hurtPlayer(state, beast.dmg + 1, beast.name);
    }
  } else if (key === '2') {
    state.stance = 'wary';
    const hit = Math.max(1, rngInt(rng, 2, 3) - 1);
    beast.hp -= hit;
    logMsg(state, 'Wary. You strike the ' + beast.name + ' for ' + hit + '.');
    if (beast.hp <= 0) {
      beast.hp = 0;
      state.beastsDriven++;
      logMsg(state, 'The ' + beast.name + ' falls. The path is yours.');
      if (beast.quest) questBeastDown(state, beast);
    } else {
      beast.waryRounds = (beast.waryRounds || 0) + 1;
      hurtPlayer(state, Math.max(0, beast.dmg - 1), beast.name);
      if (!beast.quest && beast.waryRounds >= 2) {
        beast.fled = true;
        state.beastsDriven++;
        logMsg(state, 'It loses interest and pads off into the rocks.');
      }
    }
  } else if (key === '3') {
    state.gear.rations--;
    beast.fled = true;
    state.beastsDriven++;
    logMsg(state, 'It pads off after the ration. The path is clear.');
  } else if (key === '4') {
    const dx = Math.sign(state.player.x - beast.x);
    const dy = Math.sign(state.player.y - beast.y);
    const nx = state.player.x + dx;
    const ny = state.player.y + dy;
    if (isWalkable(state.pass, nx, ny) && !beastAt(state.pass, nx, ny)) {
      state.player.x = nx;
      state.player.y = ny;
    }
    logMsg(state, 'You give ground. The ' + beast.name + ' keeps the path.');
  }
  state.mode = 'play';
  state.choiceBeast = null;
  state.turns++;
  beastsTakeTurn(state, key === '1' || key === '2' ? beast : null);
}

function questBeastDown(state, beast) {
  state.questDone = true;
  logMsg(state, 'QUEST DONE — ' + state.pass.quest.done);
  changePass(state.pass);
  logMsg(state, 'THE PASS HAS CHANGED behind you. Find a new way home.');
}

/* A plain bump attack (used by the demo): fights with the held stance. */
function fightBeast(state, beast) {
  const rng = state.rng;
  const bold = state.stance === 'bold';
  const wary = state.stance === 'wary';
  const hit = Math.max(1, rngInt(rng, 2, 3) + (bold ? 2 : 0) - (wary ? 1 : 0));
  beast.hp -= hit;
  logMsg(state, 'You strike the ' + beast.name + ' for ' + hit + '.');
  if (beast.hp <= 0) {
    beast.hp = 0;
    state.beastsDriven++;
    logMsg(state, 'The ' + beast.name + ' falls.');
    if (beast.quest) questBeastDown(state, beast);
  } else {
    hurtPlayer(state, Math.max(0, beast.dmg + (bold ? 1 : 0) - (wary ? 1 : 0)), beast.name);
  }
  state.turns++;
  beastsTakeTurn(state, beast);
}
