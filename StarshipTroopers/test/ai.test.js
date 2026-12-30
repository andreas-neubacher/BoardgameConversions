const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/engine.js');
const AI = require('../src/ai.js');

function playSetup(state) {
  for (const action of AI.setup(E.playerView(state, 'humanoid'))) {
    if (action.type === 'place') E.setupPlace(state, action.id, action.q, action.r);
    if (action.type === 'shelter') E.shelter(state, action.id, true);
  }
  E.finishSetup(state);
}

function playSegment(state) {
  const side = state.side;
  for (const order of AI.drops(E.playerView(state, side))) {
    E.dropMiGroup(state, order.start, order.direction, order.squad);
  }
  const ids = E.playerView(state, side).units.filter(u => u.side === side && E.MOBILE.includes(u.type)).map(u => u.id);
  for (const id of ids) {
    const path = AI.movement(E.playerView(state, side), id);
    for (const hex of path) E.move(state, id, hex.q, hex.r);
  }
  E.finishMovement(state);
  if (state.side !== side) return;
  if (state.phase === 'ranged') E.finishRanged(state);
  for (const group of AI.attacks(E.playerView(state, side))) E.attack(state, group.attackers, group.defenders, 3);
  E.finishCombat(state);
}

test('computer choices use only the sanitized view of concealed enemy types', () => {
  const state = E.newGame('pve', 'humanoid');
  playSetup(state);
  const alien = state.units.find(u => u.type === 'warrior');
  const other = state.units.find(u => u.type === 'power');
  const scout = state.units.find(u => u.type === 'scout');
  const before = E.playerView(state, 'terran');
  const orders = AI.drops(before);
  assert.equal(orders.length, 1);
  [alien.type, other.type] = [other.type, alien.type];
  assert.deepEqual(E.playerView(state, 'terran'), before);
  assert.deepEqual(AI.drops(E.playerView(state, 'terran')), orders);
  const [order] = orders;
  E.dropMiGroup(state, order.start, order.direction, order.squad);
  state.turn = 2;
  scout.moved = false;
  const path = AI.movement(E.playerView(state, 'terran'), scout.id);
  [alien.type, other.type] = [other.type, alien.type];
  assert.deepEqual(AI.movement(E.playerView(state, 'terran'), scout.id), path);
});

test('computer deploys all remaining squads after a partial drop', () => {
  const state = E.newGame('pve', 'humanoid', 'three');
  playSetup(state);
  const orders = AI.drops(E.playerView(state, 'terran'));
  assert.equal(orders.length, 6);
  const [first] = orders;
  E.dropMiGroup(state, first.start, first.direction, first.squad);
  const remaining = AI.drops(E.playerView(state, 'terran'));
  assert.equal(remaining.length, 5);
  for (const order of remaining) E.dropMiGroup(state, order.start, order.direction, order.squad);
  assert.deepEqual(AI.drops(E.playerView(state, 'terran')), []);
  E.finishMovement(state);
  assert.equal(state.side, 'humanoid');
});

for (const humanSide of ['terran', 'humanoid']) {
  test(`both sides can complete a legal game when the human side is ${humanSide}`, () => {
    const state = E.newGame('pve', humanSide);
    playSetup(state);
    let segments = 0;
    while (state.phase !== 'finished' && segments < 24) {
      playSegment(state);
      segments++;
    }
    assert.equal(state.phase, 'finished');
    assert.equal(segments, 24);
    assert.ok(['terran', 'humanoid'].includes(state.winner));
  });
}
