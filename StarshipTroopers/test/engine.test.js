const test = require('node:test');
const assert = require('node:assert/strict');
const E = require('../src/engine.js');

function game() { return E.newGame('hotseat', 'terran'); }
function get(state, type, index = 0) { return state.units.filter(u => u.type === type)[index]; }
function position(unit, q, r) { unit.q = q; unit.r = r; }
function emptyCombat(side = 'terran') {
  const state = game();
  state.side = side;
  state.phase = 'combat';
  return state;
}

test('Arachnid complexes preserve the verified seven-cell Brain geometry', () => {
  const setup = E.createArachnidSetup();
  const circular = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 }, 'circular', 2);
  assert.equal(circular.cells.length, 7);
  assert.equal(circular.cells.filter(cell => cell.role === 'combatBrain').length, 5);
  assert.equal(circular.cells.filter(cell => cell.role === 'masterBrain').length, 1);
  assert.equal(circular.cells.filter(cell => cell.role === 'queen').length, 1);
  assert.ok(circular.cells.every(cell => E.distance(cell, circular.cells[0]) <= 1));
  const roles = ['queen', 'combatBrain', 'masterBrain', 'combatBrain', 'combatBrain', 'combatBrain', 'combatBrain'];
  const linear = E.complexCells('beta', { q: 4, r: 4 }, 'linear', 0, roles);
  assert.deepEqual(linear.map(cell => cell.role), [
    'queen', 'combatBrain', 'masterBrain', 'combatBrain', 'combatBrain', 'combatBrain', 'combatBrain',
  ]);
  assert.ok(linear.slice(1).every((cell, index) => E.distance(linear[index], cell) === 1));
  assert.throws(() => E.placeArachnidComplex(setup, 'overlap', { q: 10, r: 10 }), /overlap/);
  assert.throws(() => E.complexCells('bad', { q: 4, r: 4 }, 'linear', 0, Array(7).fill('combatBrain')),
    /one Queen, one Master Brain and five Combat Brains/);
});

test('Arachnid tunnel ownership enforces a ten-hex primary segment', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  assert.equal(E.combatBrainOwner(setup, brain.id), 'alpha');
  assert.throws(() => E.addPrimaryTunnel(setup, brain.id, { q: brain.q + 9, r: brain.r }), /ten hexes/);
  const tunnel = E.addPrimaryTunnel(setup, brain.id, { q: brain.q + 10, r: brain.r });
  assert.equal(tunnel.path.length - 1, 10);
  assert.throws(() => E.addPrimaryTunnel(setup, brain.id, { q: brain.q - 10, r: brain.r }), /exactly one/);
});

test('secondary tunnels support independent three- and five-hex subsets and reject excess', () => {
  for (const lengths of [[3], [5], [3, 3], [3, 5, 3]]) {
    const setup = E.createArachnidSetup();
    const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
    const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
    E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
    let x = 13;
    for (const length of lengths) {
      E.addSecondaryTunnel(setup, brain.id, { q: x, r: 11 }, { q: x, r: 11 - (length - 1) });
      x += 2;
    }
    assert.deepEqual(
      setup.tunnels.filter(tunnel => tunnel.kind === 'secondary').map(tunnel => tunnel.length).sort(),
      [...lengths].sort()
    );
  }

  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  E.addSecondaryTunnel(setup, brain.id, { q: 12, r: 11 }, { q: 12, r: 9 });
  E.addSecondaryTunnel(setup, brain.id, { q: 14, r: 11 }, { q: 14, r: 9 });
  assert.throws(
    () => E.addSecondaryTunnel(setup, brain.id, { q: 16, r: 11 }, { q: 16, r: 9 }),
    /up to two/
  );
});

test('secondary tunnels intersect the system anywhere but never enter the parent Brain', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const interior = E.addSecondaryTunnel(setup, brain.id, { q: 14, r: 9 }, { q: 14, r: 13 });
  assert.equal(interior.path.length, 5);
  assert.ok(interior.path.some(hex => hex.q === 14 && hex.r === 11));
  assert.throws(
    () => E.addSecondaryTunnel(setup, brain.id, { q: 10, r: 11 }, { q: 10, r: 15 }),
    /parent Combat Brain/
  );
  assert.throws(
    () => E.addSecondaryTunnel(setup, brain.id, { q: 10, r: 9 }, { q: 10, r: 13 }),
    /parent Combat Brain/
  );
  assert.throws(
    () => E.addSecondaryTunnel(setup, brain.id, { q: 15, r: 14 }, { q: 17, r: 10 }),
    /straight hex row/
  );
});

test('different Combat Brains cannot intersect tunnel systems', () => {
  const setup = E.createArachnidSetup();
  const vertical = E.placeArachnidComplex(setup, 'vertical', { q: 20, r: 4 });
  const horizontal = E.placeArachnidComplex(setup, 'horizontal', { q: 9, r: 15 }, 'circular', 2);
  const verticalBrain = vertical.cells.find(cell => cell.q === 20 && cell.r === 5);
  const horizontalBrain = horizontal.cells.find(cell => cell.q === 10 && cell.r === 15);
  E.addPrimaryTunnel(setup, verticalBrain.id, { q: 20, r: 15 });
  assert.throws(
    () => E.addPrimaryTunnel(setup, horizontalBrain.id, { q: 20, r: 15 }),
    /intersect/
  );
});

test('provisional Arachnid setup is larger, private, and never playable yet', () => {
  const setup = E.createArachnidSetup();
  assert.equal(setup.playable, false);
  assert.ok(setup.map.width > E.WIDTH);
  assert.ok(setup.map.height > E.HEIGHT);
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 8, r: 8 });
  const brain = complex.cells.find(cell => cell.q === 8 && cell.r === 9);
  E.addPrimaryTunnel(setup, brain.id, { q: 8, r: 19 });
  const terran = E.arachnidPlayerView(setup, 'terran', {
    cellHexes: [{ q: brain.q, r: brain.r }],
    tunnelHexes: [{ q: 8, r: 13 }],
  });
  assert.deepEqual(terran.cells, [{ q: brain.q, r: brain.r }]);
  assert.deepEqual(terran.tunnelHexes, [{ q: 8, r: 13 }]);
  assert.equal(terran.cells[0].id, undefined);
  assert.equal(terran.cells[0].role, undefined);
  assert.equal(terran.provisional, true);
  const blind = E.arachnidPlayerView(setup, 'terran');
  assert.deepEqual(blind.cells, []);
  assert.deepEqual(blind.tunnelHexes, []);
  assert.deepEqual(E.arachnidPlayerView(setup, 'arachnid'), setup);
});

test('Terran disclosure does not reveal alternate linear layouts or whole tunnels', () => {
  const make = arrangement => {
    const setup = E.createArachnidSetup();
    E.placeArachnidComplex(setup, 'alpha', { q: 8, r: 8 }, 'linear', 0, arrangement);
    return setup;
  };
  const first = make([
    'queen', 'combatBrain', 'combatBrain', 'combatBrain', 'combatBrain', 'masterBrain', 'combatBrain',
  ]);
  const second = make([
    'combatBrain', 'masterBrain', 'combatBrain', 'queen', 'combatBrain', 'combatBrain', 'combatBrain',
  ]);
  const authorization = { cellHexes: [{ q: 10, r: 8 }] };
  const view = E.arachnidPlayerView(first, 'terran', authorization);
  assert.deepEqual(view, E.arachnidPlayerView(second, 'terran', authorization));
  assert.deepEqual(view.cells, [{ q: 10, r: 8 }]);
});

test('Terran disclosure deduplicates overlapping segments and sorts construction-independent coordinates', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  E.addSecondaryTunnel(setup, brain.id, { q: 14, r: 9 }, { q: 14, r: 13 });
  E.addSecondaryTunnel(setup, brain.id, { q: 14, r: 13 }, { q: 16, r: 11 });
  const authorization = {
    tunnelHexes: [{ q: 14, r: 13 }, { q: 14, r: 11 }, { q: 20, r: 11 }],
  };
  const first = E.arachnidPlayerView(setup, 'terran', authorization);
  const reversed = E.arachnidPlayerView(setup, 'terran', {
    tunnelHexes: [...authorization.tunnelHexes].reverse(),
  });
  const reorderedSetup = E.createArachnidSetup();
  const reorderedComplex = E.placeArachnidComplex(reorderedSetup, 'alpha', { q: 10, r: 10 });
  const reorderedBrain = reorderedComplex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(reorderedSetup, reorderedBrain.id, { q: 20, r: 11 });
  E.addSecondaryTunnel(reorderedSetup, reorderedBrain.id, { q: 16, r: 11 }, { q: 14, r: 13 });
  E.addSecondaryTunnel(reorderedSetup, reorderedBrain.id, { q: 14, r: 13 }, { q: 14, r: 9 });
  const reordered = E.arachnidPlayerView(reorderedSetup, 'terran', authorization);
  assert.deepEqual(first, reversed);
  assert.deepEqual(first, reordered);
  assert.deepEqual(first.tunnelHexes, [
    { q: 14, r: 11 }, { q: 14, r: 13 }, { q: 20, r: 11 },
  ]);
});

test('an Engineer starts on its tunnel and moves through only its connected intact system', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brains = complex.cells.filter(cell => cell.role === 'combatBrain');
  const primaryBrain = brains.find(cell => cell.q === 10 && cell.r === 11);
  const otherBrain = brains.find(cell => cell.q === 9 && cell.r === 10);
  E.addPrimaryTunnel(setup, primaryBrain.id, { q: 20, r: 11 });
  E.addPrimaryTunnel(setup, otherBrain.id, { q: 9, r: 0 });
  E.addSecondaryTunnel(setup, primaryBrain.id, { q: 14, r: 9 }, { q: 14, r: 13 });
  assert.throws(
    () => E.setupArachnidEngineer(setup, 'bad-engineer', primaryBrain.id, primaryBrain),
    /intact connected tunnel hex/
  );
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', primaryBrain.id, { q: 14, r: 13 });
  assert.deepEqual({ q: engineer.q, r: engineer.r }, { q: 14, r: 13 });
  assert.throws(
    () => E.setupArachnidEngineer(setup, 'engineer-2', primaryBrain.id, { q: 15, r: 11 }),
    /at most one Engineer/
  );
  E.moveArachnidEngineer(setup, engineer.id, { q: 14, r: 13 });
  assert.deepEqual({ q: engineer.q, r: engineer.r }, { q: 14, r: 13 });
  assert.throws(
    () => E.moveArachnidEngineer(setup, engineer.id, { q: 20, r: 10 }),
    /connected intact parent/
  );
  setup.tunnels.find(tunnel => tunnel.ownerBrainId === primaryBrain.id && tunnel.kind === 'secondary').intact = false;
  assert.throws(
    () => E.moveArachnidEngineer(setup, engineer.id, { q: 14, r: 12 }),
    /connected intact parent/
  );
});

test('an Engineer can use its intact disconnected fragment but cannot cross a destroyed connector', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const secondary = E.addSecondaryTunnel(setup, brain.id, { q: 14, r: 9 }, { q: 14, r: 13 });
  secondary.path = [{ q: 14, r: 13 }, { q: 14, r: 12 }, { q: 14, r: 11 }, { q: 14, r: 10 }, { q: 14, r: 9 }];
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 14, r: 13 });
  setup.tunnels.find(tunnel => tunnel.kind === 'primary').intact = false;
  assert.deepEqual(E.reachableArachnidTunnelHexes(setup, brain.id), []);
  assert.doesNotThrow(() => E.moveArachnidEngineer(setup, engineer.id, { q: 14, r: 9 }));
  assert.throws(() => E.moveArachnidEngineer(setup, engineer.id, { q: 15, r: 11 }), /connected intact parent/);
});

test('Arachnid population uses explicit per-Brain force pools and remains private', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brains = complex.cells.filter(cell => cell.role === 'combatBrain');
  const first = E.addArachnidPopulation(setup, brains[0].id, {
    warrior: 5, worker: 5, heavyWeapon: 1,
  });
  const second = E.addArachnidPopulation(setup, brains[1].id, {
    warrior: 3, worker: 2, heavyWeapon: 0,
  });
  assert.equal(first.length, 11);
  assert.equal(second.length, 5);
  assert.ok(first.every(unit => unit.brainId === brains[0].id && unit.location === 'brain'));
  assert.equal(new Set([...first, ...second].map(unit => unit.id)).size, 16);
  assert.equal(E.arachnidPlayerView(setup, 'terran').population, undefined);
  assert.equal(E.arachnidPlayerView(setup, 'arachnid').population.length, 16);
});

test('tunnel destruction kills only tunnel occupants, not Brain or surface population', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const [warrior, worker, heavy] = E.addArachnidPopulation(setup, brain.id, {
    warrior: 1, worker: 1, heavyWeapon: 1,
  });
  Object.assign(setup.population.find(unit => unit.id === warrior.id), {
    location: 'tunnel', underground: true, q: 14, r: 11,
  });
  Object.assign(setup.population.find(unit => unit.id === worker.id), {
    location: 'surface', underground: false, q: 14, r: 11,
  });
  E.destroyArachnidTunnelHex(setup, { q: 14, r: 11 });
  assert.equal(setup.population.find(unit => unit.id === warrior.id).alive, false);
  assert.equal(setup.population.find(unit => unit.id === worker.id).alive, true);
  assert.equal(setup.population.find(unit => unit.id === heavy.id).alive, true);
  assert.equal(setup.population.find(unit => unit.id === heavy.id).location, 'brain');
});

test('population IDs are unique with Engineers in either creation order', () => {
  for (const engineerFirst of [true, false]) {
    const setup = E.createArachnidSetup();
    const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
    const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
    E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
    if (engineerFirst) E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
    const population = E.addArachnidPopulation(setup, brain.id, { warrior: 1, worker: 1, heavyWeapon: 1 });
    if (!engineerFirst) E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
    const ids = [...population.map(unit => unit.id), ...setup.engineers.map(unit => unit.id)];
    assert.equal(new Set(ids).size, ids.length);
    assert.equal(setup.engineers[0].id, 'engineer-1');
  }
  const engineerFirstSetup = E.createArachnidSetup();
  const engineerFirstComplex = E.placeArachnidComplex(engineerFirstSetup, 'alpha', { q: 10, r: 10 });
  const engineerFirstBrain = engineerFirstComplex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(engineerFirstSetup, engineerFirstBrain.id, { q: 20, r: 11 });
  const collidingId = `${engineerFirstBrain.id}:warrior:1`;
  E.setupArachnidEngineer(engineerFirstSetup, collidingId, engineerFirstBrain.id, { q: 13, r: 11 });
  assert.throws(
    () => E.addArachnidPopulation(engineerFirstSetup, engineerFirstBrain.id, { warrior: 1 }),
    /identifiers must be unique/
  );
  assert.equal(engineerFirstSetup.population.length, 0);
  const laterCollision = `${engineerFirstBrain.id}:warrior:2`;
  const laterSetup = E.createArachnidSetup();
  const laterComplex = E.placeArachnidComplex(laterSetup, 'alpha', { q: 10, r: 10 });
  const laterBrain = laterComplex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(laterSetup, laterBrain.id, { q: 20, r: 11 });
  E.setupArachnidEngineer(laterSetup, laterCollision, laterBrain.id, { q: 13, r: 11 });
  assert.throws(
    () => E.addArachnidPopulation(laterSetup, laterBrain.id, { warrior: 2 }),
    /identifiers must be unique/
  );
  assert.equal(laterSetup.population.length, 0);
  const populationFirstSetup = E.createArachnidSetup();
  const populationFirstComplex = E.placeArachnidComplex(populationFirstSetup, 'alpha', { q: 10, r: 10 });
  const populationFirstBrain = populationFirstComplex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(populationFirstSetup, populationFirstBrain.id, { q: 20, r: 11 });
  E.addArachnidPopulation(populationFirstSetup, populationFirstBrain.id, { warrior: 1 });
  assert.throws(
    () => E.setupArachnidEngineer(
      populationFirstSetup, `${populationFirstBrain.id}:warrior:1`,
      populationFirstBrain.id, { q: 13, r: 11 }
    ),
    /unique Arachnid unit/
  );
});

test('Combat Brain destruction kills only its population regardless of stored location', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brains = complex.cells.filter(cell => cell.role === 'combatBrain');
  E.addArachnidPopulation(setup, brains[0].id, { warrior: 1, worker: 1, heavyWeapon: 1 });
  E.addArachnidPopulation(setup, brains[1].id, { warrior: 1, worker: 1, heavyWeapon: 1 });
  setup.population.find(unit => unit.brainId === brains[0].id && unit.type === 'warrior')
    .location = 'surface';
  setup.population.find(unit => unit.brainId === brains[0].id && unit.type === 'worker')
    .location = 'tunnel';
  const result = E.resolveCombatBrainDestruction(setup, brains[0].id);
  assert.equal(result.firstResolution, true);
  assert.equal(result.destroyedPopulation.length, 3);
  assert.ok(setup.population.filter(unit => unit.brainId === brains[0].id).every(unit => !unit.alive));
  assert.ok(setup.population.filter(unit => unit.brainId === brains[1].id).every(unit => unit.alive));
});

test('Combat Brain destruction does not affect Queen, Master or Engineer and is idempotent', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
  E.addArachnidPopulation(setup, brain.id, { warrior: 2, worker: 1, heavyWeapon: 1 });
  const first = E.resolveCombatBrainDestruction(setup, brain.id);
  const second = E.resolveCombatBrainDestruction(setup, brain.id);
  assert.equal(first.firstResolution, true);
  assert.equal(second.firstResolution, false);
  assert.deepEqual(second.destroyedPopulation, []);
  assert.equal(setup.engineers[0].alive, true);
  assert.equal(complex.cells.find(cell => cell.role === 'queen').destroyed, undefined);
  assert.equal(complex.cells.find(cell => cell.role === 'masterBrain').destroyed, undefined);
  assert.throws(
    () => E.setupArachnidEngineer(setup, 'engineer-2', brain.id, { q: 13, r: 11 }),
    /destroyed Combat Brain/
  );
});

test('Combat Brain destruction reports only newly killed population and preserves hidden Terran view', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.role === 'combatBrain');
  E.addArachnidPopulation(setup, brain.id, { warrior: 2, worker: 1, heavyWeapon: 1 });
  setup.population[0].alive = false;
  const before = E.arachnidPlayerView(setup, 'terran');
  const first = E.resolveCombatBrainDestruction(setup, brain.id);
  const repeated = E.resolveCombatBrainDestruction(setup, brain.id);
  assert.equal(first.destroyedPopulation.includes(setup.population[0].id), false);
  assert.equal(first.destroyedPopulation.length, 3);
  assert.deepEqual(repeated.destroyedPopulation, []);
  assert.deepEqual(E.arachnidPlayerView(setup, 'terran'), before);
});

test('Combat Brain destruction validates target and prevents later population resurrection', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.role === 'combatBrain');
  assert.throws(
    () => E.resolveCombatBrainDestruction(setup, complex.cells.find(cell => cell.role === 'queen').id),
    /Only a Combat Brain/
  );
  assert.throws(() => E.resolveCombatBrainDestruction(setup, 'missing'), /does not exist/);
  E.resolveCombatBrainDestruction(setup, brain.id);
  assert.throws(
    () => E.addArachnidPopulation(setup, brain.id, { warrior: 1 }),
    /Destroyed Combat Brains/
  );
});

test('activated HNG kills only underground Warrior, Worker and Engineer in a normal tunnel hex', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 14, r: 11 });
  const surfacedEngineer = {
    id: 'surface-engineer-fixture', side: 'arachnid', brainId: brain.id,
    q: 14, r: 11, alive: true, underground: false,
  };
  setup.engineers.push(surfacedEngineer);
  const [warrior, worker, heavy] = E.addArachnidPopulation(setup, brain.id, {
    warrior: 1, worker: 1, heavyWeapon: 1,
  });
  Object.assign(setup.population.find(unit => unit.id === warrior.id), { location: 'tunnel', q: 14, r: 11 });
  Object.assign(setup.population.find(unit => unit.id === worker.id), { location: 'tunnel', q: 15, r: 11 });
  Object.assign(setup.population.find(unit => unit.id === heavy.id), { location: 'tunnel', q: 14, r: 11 });
  const result = E.resolveActivatedHng(setup, { q: 14, r: 11 });
  assert.deepEqual(new Set(result.killed), new Set([engineer.id, warrior.id]));
  assert.equal(result.brainDestroyed, null);
  assert.equal(setup.population.find(unit => unit.id === worker.id).alive, true);
  assert.equal(setup.population.find(unit => unit.id === heavy.id).alive, true);
  assert.equal(surfacedEngineer.alive, true);
});

test('activated HNG at the primary adjacency destroys the Brain and all owned units', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
  E.addArachnidPopulation(setup, brain.id, { warrior: 2, worker: 2, heavyWeapon: 1 });
  setup.population[0].location = 'surface';
  setup.population[1].location = 'tunnel';
  const other = complex.cells.filter(cell => cell.role === 'combatBrain').find(item => item.id !== brain.id);
  E.addArachnidPopulation(setup, other.id, { warrior: 1 });
  const primary = E.resolveActivatedHng(setup, { q: 11, r: 11 });
  assert.equal(primary.brainDestroyed, brain.id);
  assert.ok(setup.population.filter(unit => unit.brainId === brain.id).every(unit => !unit.alive));
  assert.ok(setup.population.filter(unit => unit.brainId === other.id).every(unit => unit.alive));
  assert.equal(engineer.alive, false);
});

test('HNG resolution is idempotent, public as a marker, and otherwise preserves hidden view invariance', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const alternate = E.createArachnidSetup();
  const alternateComplex = E.placeArachnidComplex(alternate, 'other', { q: 14, r: 21 });
  const alternateBrain = alternateComplex.cells.find(cell => cell.q === 14 && cell.r === 20);
  E.addPrimaryTunnel(alternate, alternateBrain.id, { q: 14, r: 10 });
  const before = E.arachnidPlayerView(setup, 'terran');
  const first = E.resolveActivatedHng(setup, { q: 14, r: 11 });
  const second = E.resolveActivatedHng(setup, { q: 14, r: 11 });
  E.resolveActivatedHng(alternate, { q: 14, r: 11 });
  assert.equal(first.firstActivation, true);
  assert.equal(second.firstActivation, false);
  assert.deepEqual(second.killed, []);
  const after = E.arachnidPlayerView(setup, 'terran');
  assert.deepEqual(after.hng, [{ q: 14, r: 11 }]);
  assert.deepEqual({ ...after, hng: before.hng }, { ...before, hng: before.hng });
  assert.deepEqual(after, E.arachnidPlayerView(alternate, 'terran'));
  E.destroyArachnidTunnelHex(setup, { q: 15, r: 11 });
  assert.throws(() => E.resolveActivatedHng(setup, { q: 15, r: 11 }), /valid intact tunnel hex/);
  assert.throws(() => E.resolveActivatedHng(setup, { q: 0, r: 0 }), /valid intact tunnel hex/);
});

test('an inactive primary segment cannot trigger HNG Brain destruction', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  const primary = E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  E.addArachnidPopulation(setup, brain.id, { warrior: 1, worker: 1, heavyWeapon: 1 });
  primary.intact = false;
  assert.throws(() => E.resolveActivatedHng(setup, { q: 11, r: 11 }), /valid intact tunnel/);
  assert.ok(setup.population.every(unit => unit.alive));
});

test('per-hex primary damage isolates the far fragment without invalidating the near fragment', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const near = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 12, r: 11 });
  E.destroyArachnidTunnelHex(setup, { q: 15, r: 11 });
  assert.equal(E.isArachnidTunnelHexIsolated(setup, brain.id, { q: 16, r: 11 }), true);
  assert.equal(E.isArachnidTunnelHexIsolated(setup, brain.id, { q: 14, r: 11 }), false);
  assert.doesNotThrow(() => E.moveArachnidEngineer(setup, near.id, { q: 14, r: 11 }));
  assert.throws(
    () => E.moveArachnidEngineer(setup, near.id, { q: 16, r: 11 }),
    /connected intact/
  );
});

test('destroying a shared intersection removes it from every same-system segment', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  E.addSecondaryTunnel(setup, brain.id, { q: 14, r: 9 }, { q: 14, r: 13 });
  const result = E.destroyArachnidTunnelHex(setup, { q: 14, r: 11 });
  assert.equal(result.segmentCount, 2);
  assert.equal(E.isArachnidTunnelHexDestroyed(setup, { q: 14, r: 11 }), true);
  assert.equal(E.isArachnidTunnelHexIsolated(setup, brain.id, { q: 14, r: 12 }), true);
  assert.equal(E.isArachnidTunnelHexIsolated(setup, brain.id, { q: 16, r: 11 }), true);
  assert.equal(E.isArachnidTunnelHexIsolated(setup, brain.id, { q: 13, r: 11 }), false);
});

test('Engineer, breach and Terran visibility respect destroyed tunnel hexes without guessing casualties', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 17, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  E.createArachnidBreach(setup, engineer.id, true);
  E.destroyArachnidTunnelHex(setup, { q: 17, r: 11 });
  assert.equal(engineer.alive, false);
  assert.deepEqual(setup.breaches, []);
  const view = E.arachnidPlayerView(setup, 'terran', {
    tunnelHexes: [{ q: 17, r: 11 }, { q: 16, r: 11 }],
  });
  assert.deepEqual(view.tunnelHexes, [{ q: 16, r: 11 }, { q: 17, r: 11 }]);
  assert.deepEqual(view.breaches, []);
});

test('Terran tunnel disclosure is invariant to unseen destruction and remains authorization-based', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const authorization = { tunnelHexes: [{ q: 14, r: 11 }, { q: 17, r: 11 }] };
  const before = E.arachnidPlayerView(setup, 'terran', authorization);
  E.destroyArachnidTunnelHex(setup, { q: 17, r: 11 });
  const after = E.arachnidPlayerView(setup, 'terran', authorization);
  assert.deepEqual(after, before);
});

test('isolation rejects destroyed, absent and foreign-system tunnel inputs', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brains = complex.cells.filter(cell => cell.role === 'combatBrain');
  const first = brains.find(cell => cell.q === 10 && cell.r === 11);
  const second = brains.find(cell => cell.q === 9 && cell.r === 10);
  E.addPrimaryTunnel(setup, first.id, { q: 20, r: 11 });
  E.addPrimaryTunnel(setup, second.id, { q: 9, r: 0 });
  E.destroyArachnidTunnelHex(setup, { q: 17, r: 11 });
  assert.throws(
    () => E.isArachnidTunnelHexIsolated(setup, first.id, { q: 17, r: 11 }),
    /destroyed, not intact/
  );
  assert.throws(
    () => E.isArachnidTunnelHexIsolated(setup, first.id, { q: 9, r: 5 }),
    /does not belong/
  );
  assert.throws(
    () => E.isArachnidTunnelHexIsolated(setup, first.id, { q: 22, r: 22 }),
    /does not belong/
  );
});

test('Ground Listening reports only nearest intact tunnel distance 0 through 4', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  assert.deepEqual(E.groundListeningDistance(setup, { q: 14, r: 11 }), { detected: true, distance: 0 });
  assert.deepEqual(E.groundListeningDistance(setup, { q: 14, r: 15 }), { detected: true, distance: 4 });
  assert.deepEqual(E.groundListeningDistance(setup, { q: 14, r: 16 }), { detected: false });
  assert.throws(() => E.groundListeningDistance(setup, { q: -1, r: 0 }), /valid on-map origin/);
});

test('Ground Listening returns a scalar minimum across multiple networks without leaking geometry', () => {
  const setup = E.createArachnidSetup();
  const firstComplex = E.placeArachnidComplex(setup, 'first', { q: 5, r: 5 });
  const secondComplex = E.placeArachnidComplex(setup, 'second', { q: 22, r: 15 });
  const firstBrain = firstComplex.cells.find(cell => cell.q === 5 && cell.r === 6);
  const secondBrain = secondComplex.cells.find(cell => cell.q === 22 && cell.r === 16);
  E.addPrimaryTunnel(setup, firstBrain.id, { q: 15, r: 6 });
  E.addPrimaryTunnel(setup, secondBrain.id, { q: 22, r: 26 });
  const result = E.groundListeningDistance(setup, { q: 12, r: 7 });
  assert.deepEqual(result, { detected: true, distance: 1 });
  assert.deepEqual(Object.keys(result).sort(), ['detected', 'distance']);
  assert.equal(result.q, undefined);
  assert.equal(result.network, undefined);
  assert.equal(result.count, undefined);
});

test('Ground Listening ignores destroyed tunnel hexes but uses the nearest intact fragment', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  assert.deepEqual(E.groundListeningDistance(setup, { q: 15, r: 11 }), { detected: true, distance: 0 });
  E.destroyArachnidTunnelHex(setup, { q: 15, r: 11 });
  assert.deepEqual(E.groundListeningDistance(setup, { q: 15, r: 11 }), { detected: true, distance: 1 });
  for (const q of [11, 12, 13, 14, 16, 17, 18, 19]) {
    E.destroyArachnidTunnelHex(setup, { q, r: 11 });
  }
  assert.deepEqual(E.groundListeningDistance(setup, { q: 15, r: 11 }), { detected: false });
});

test('Ground Listening activation requires authorization and a functional on-map MI carrying a device', () => {
  const setup = E.createArachnidSetup();
  const unit = {
    id: 'mi-1', side: 'terran', type: 'scout', alive: true, stunned: false, damage: null,
    hasListeningDevice: true, q: 5, r: 5,
  };
  const authorization = { unitId: unit.id, turn: 1, allowed: true };
  assert.throws(() => E.activateGroundListeningDevice(setup, unit, 1, null), /explicit unit and turn authorization/);
  const result = E.activateGroundListeningDevice(setup, unit, 1, authorization);
  assert.deepEqual(result, { detected: false, deviceId: result.deviceId, turn: 1 });
  assert.throws(
    () => E.activateGroundListeningDevice(setup, unit, 1, authorization),
    /only once per unit per turn/
  );
  for (const invalid of [
    { ...unit, id: 'dead', alive: false },
    { ...unit, id: 'worker', type: 'worker' },
    { ...unit, id: 'no-device', hasListeningDevice: false },
    { ...unit, id: 'off-map', q: undefined },
  ]) {
    assert.throws(() => E.activateGroundListeningDevice(
      setup, invalid, 2, { unitId: invalid.id, turn: 2, allowed: true }
    ), /functional on-map Mobile Infantry/);
  }
});

test('V.H.6 construction reports proximity to the changed segment, not a nearer existing tunnel', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
  const observer = {
    id: 'mi-1', side: 'terran', type: 'scout', alive: true, stunned: false, damage: null,
    hasListeningDevice: true, q: 12, r: 10,
  };
  E.activateGroundListeningDevice(
    setup, observer, 1, { unitId: observer.id, turn: 1, allowed: true }
  );
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  E.constructArachnidTunnel(setup, engineer.id, 2, 2);
  const result = E.finishArachnidSpecialFunctionPhase(setup);
  assert.deepEqual(result.listeningReports.map(report => report.distance), [2]);
  assert.equal(result.listeningReports[0].kind, 'construction');
  assert.deepEqual(Object.keys(result.listeningReports[0]).sort(),
    ['detected', 'deviceId', 'distance', 'kind', 'turn']);
});

test('LD construction monitoring ignores existing intersecting coordinates and uses only new hexes', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 19, r: 11 });
  const observer = {
    id: 'mi-1', side: 'terran', type: 'scout', alive: true, stunned: false, damage: null,
    hasListeningDevice: true, q: 20, r: 11,
  };
  E.activateGroundListeningDevice(
    setup, observer, 1, { unitId: observer.id, turn: 1, allowed: true }
  );
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  E.constructArachnidTunnel(setup, engineer.id, 0, 2);
  const [report] = E.finishArachnidSpecialFunctionPhase(setup).listeningReports;
  assert.equal(report.distance, 1);
});

test('LD activation cannot occur during or after its Arachnid special phase and ignores other turns', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
  const baseObserver = {
    side: 'terran', type: 'scout', alive: true, stunned: false, damage: null,
    hasListeningDevice: true, q: 5, r: 5,
  };
  const previous = { ...baseObserver, id: 'previous', q: 13, r: 13 };
  const current = { ...baseObserver, id: 'current', q: 13, r: 13 };
  const future = { ...baseObserver, id: 'future', q: 13, r: 13 };
  const far = { ...baseObserver, id: 'far', q: 0, r: 0 };
  const auth = (unit, turn) => ({ unitId: unit.id, turn, allowed: true });
  E.activateGroundListeningDevice(setup, previous, 1, auth(previous, 1));
  E.activateGroundListeningDevice(setup, future, 3, auth(future, 3));
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  assert.throws(
    () => E.activateGroundListeningDevice(setup, current, 1, auth(current, 1)),
    /during or after/
  );
  E.finishArachnidSpecialFunctionPhase(setup);
  assert.throws(
    () => E.activateGroundListeningDevice(setup, previous, 1, auth(previous, 1)),
    /during or after/
  );
  E.activateGroundListeningDevice(setup, current, 2, auth(current, 2));
  E.activateGroundListeningDevice(setup, far, 2, auth(far, 2));
  E.beginArachnidSpecialFunctionPhase(setup, 2);
  E.constructArachnidTunnel(setup, engineer.id, 1, 2);
  const turnTwo = E.finishArachnidSpecialFunctionPhase(setup);
  assert.deepEqual(turnTwo.listeningReports.map(report => report.deviceId), [
    setup.listeningDevices.find(device => device.unitId === 'current').id,
  ]);
  assert.equal(setup.listeningReports.length, 1);
});

test('phase completion reports are idempotent and do not produce out-of-range observations', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
  const near = {
    id: 'near', side: 'terran', type: 'scout', alive: true, stunned: false, damage: null,
    hasListeningDevice: true, q: 13, r: 13,
  };
  const far = { ...near, id: 'far', q: 0, r: 0 };
  for (const unit of [near, far]) {
    E.activateGroundListeningDevice(
      setup, unit, 1, { unitId: unit.id, turn: 1, allowed: true }
    );
  }
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  E.constructArachnidTunnel(setup, engineer.id, 1, 2);
  const first = E.finishArachnidSpecialFunctionPhase(setup);
  assert.equal(first.listeningReports.length, 1);
  assert.equal(setup.listeningReports.length, 1);
  assert.throws(() => E.finishArachnidSpecialFunctionPhase(setup), /requires the active/);
  assert.equal(setup.listeningReports.length, 1);
});

test('V.H.6 repair reports the repaired hex distance and emits no direction or ownership', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
  E.destroyArachnidTunnelHex(setup, { q: 14, r: 11 });
  const observer = {
    id: 'mi-2', side: 'terran', type: 'command', alive: true, stunned: false, damage: null,
    hasListeningDevice: true, q: 14, r: 14,
  };
  E.activateGroundListeningDevice(
    setup, observer, 2, { unitId: observer.id, turn: 2, allowed: true }
  );
  E.beginArachnidSpecialFunctionPhase(setup, 2);
  E.beginArachnidTunnelRepair(setup, engineer.id, { q: 14, r: 11 });
  const [report] = E.finishArachnidSpecialFunctionPhase(setup).listeningReports;
  assert.deepEqual(report, {
    deviceId: report.deviceId, turn: 2, kind: 'repair', detected: true, distance: 3,
  });
  assert.equal(report.q, undefined);
  assert.equal(report.r, undefined);
  assert.equal(report.brainId, undefined);
});

test('Engineer repair requires active special phase, own adjacent intact position and owned tunnel', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brains = complex.cells.filter(cell => cell.role === 'combatBrain');
  const first = brains.find(cell => cell.q === 10 && cell.r === 11);
  const second = brains.find(cell => cell.q === 9 && cell.r === 10);
  E.addPrimaryTunnel(setup, first.id, { q: 20, r: 11 });
  E.addPrimaryTunnel(setup, second.id, { q: 9, r: 0 });
  const engineer = E.setupArachnidEngineer(setup, 'first-engineer', first.id, { q: 13, r: 11 });
  E.destroyArachnidTunnelHex(setup, { q: 14, r: 11 });
  E.destroyArachnidTunnelHex(setup, { q: 9, r: 5 });
  assert.throws(
    () => E.beginArachnidTunnelRepair(setup, engineer.id, { q: 14, r: 11 }),
    /active Arachnid special/
  );
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  assert.throws(
    () => E.beginArachnidTunnelRepair(setup, engineer.id, { q: 9, r: 5 }),
    /parent tunnel system/
  );
  assert.throws(
    () => E.beginArachnidTunnelRepair(setup, engineer.id, { q: 17, r: 11 }),
    /destroyed tunnel/
  );
  E.beginArachnidTunnelRepair(setup, engineer.id, { q: 14, r: 11 });
});

test('repair completes only at phase end and is usable for same-turn movement', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
  E.destroyArachnidTunnelHex(setup, { q: 14, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 3);
  E.beginArachnidTunnelRepair(setup, engineer.id, { q: 14, r: 11 });
  assert.equal(E.isArachnidTunnelHexDestroyed(setup, { q: 14, r: 11 }), true);
  assert.throws(() => E.moveArachnidEngineer(setup, engineer.id, { q: 15, r: 11 }), /cannot move during/);
  const result = E.finishArachnidSpecialFunctionPhase(setup);
  assert.deepEqual(result.repaired, [{ q: 14, r: 11 }]);
  assert.deepEqual(result.interrupted, []);
  assert.equal(E.isArachnidTunnelHexDestroyed(setup, { q: 14, r: 11 }), false);
  assert.doesNotThrow(() => E.moveArachnidEngineer(setup, engineer.id, { q: 15, r: 11 }));
});

test('different Engineers may each repair once but one Engineer may not duplicate a turn action', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brains = complex.cells.filter(cell => cell.role === 'combatBrain');
  const first = brains.find(cell => cell.q === 10 && cell.r === 11);
  const second = brains.find(cell => cell.q === 9 && cell.r === 10);
  E.addPrimaryTunnel(setup, first.id, { q: 20, r: 11 });
  E.addPrimaryTunnel(setup, second.id, { q: 9, r: 0 });
  const one = E.setupArachnidEngineer(setup, 'one', first.id, { q: 13, r: 11 });
  const two = E.setupArachnidEngineer(setup, 'two', second.id, { q: 9, r: 6 });
  E.destroyArachnidTunnelHex(setup, { q: 14, r: 11 });
  E.destroyArachnidTunnelHex(setup, { q: 16, r: 11 });
  E.destroyArachnidTunnelHex(setup, { q: 9, r: 5 });
  E.beginArachnidSpecialFunctionPhase(setup, 4);
  E.beginArachnidTunnelRepair(setup, one.id, { q: 14, r: 11 });
  E.beginArachnidTunnelRepair(setup, two.id, { q: 9, r: 5 });
  assert.throws(
    () => E.beginArachnidTunnelRepair(setup, one.id, { q: 16, r: 11 }),
    /another special function action/
  );
  assert.deepEqual(E.finishArachnidSpecialFunctionPhase(setup).repaired.sort(
    (a, b) => a.q - b.q || a.r - b.r
  ), [{ q: 9, r: 5 }, { q: 14, r: 11 }]);
});

test('breach and repair are mutually exclusive in either ordering during one special phase', () => {
  for (const firstAction of ['repair', 'breach']) {
    const setup = E.createArachnidSetup();
    const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
    const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
    E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
    const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
    E.destroyArachnidTunnelHex(setup, { q: 14, r: 11 });
    E.beginArachnidSpecialFunctionPhase(setup, 2);
    if (firstAction === 'repair') {
      E.beginArachnidTunnelRepair(setup, engineer.id, { q: 14, r: 11 });
      assert.throws(() => E.createArachnidBreach(setup, engineer.id), /another special function action/);
    } else {
      E.createArachnidBreach(setup, engineer.id);
      assert.throws(
        () => E.beginArachnidTunnelRepair(setup, engineer.id, { q: 14, r: 11 }),
        /another special function action/
      );
    }
  }
});

test('repair requires a real same-system tunnel edge, not mere geometric adjacency', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  E.addSecondaryTunnel(setup, brain.id, { q: 14, r: 9 }, { q: 14, r: 13 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 14, r: 12 });
  E.destroyArachnidTunnelHex(setup, { q: 15, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  assert.throws(
    () => E.beginArachnidTunnelRepair(setup, engineer.id, { q: 15, r: 11 }),
    /actual same-system tunnel edge/
  );
});

test('Arachnid special phase turns cannot repeat or move backwards', () => {
  const setup = E.createArachnidSetup();
  E.beginArachnidSpecialFunctionPhase(setup, 2);
  E.finishArachnidSpecialFunctionPhase(setup);
  assert.throws(() => E.beginArachnidSpecialFunctionPhase(setup, 2), /cannot repeat/);
  assert.throws(() => E.beginArachnidSpecialFunctionPhase(setup, 1), /cannot repeat/);
  assert.doesNotThrow(() => E.beginArachnidSpecialFunctionPhase(setup, 3));
});

test('Engineer movement is blocked throughout the special phase', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  assert.throws(
    () => E.moveArachnidEngineer(setup, engineer.id, { q: 14, r: 11 }),
    /cannot move during/
  );
});

test('repair completion records interruption when Engineer or supporting tunnel edge is destroyed', () => {
  for (const damage of ['engineer', 'start']) {
    const setup = E.createArachnidSetup();
    const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
    const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
    E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
    const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
    E.destroyArachnidTunnelHex(setup, { q: 14, r: 11 });
    E.beginArachnidSpecialFunctionPhase(setup, 1);
    E.beginArachnidTunnelRepair(setup, engineer.id, { q: 14, r: 11 });
    E.destroyArachnidTunnelHex(setup, { q: 13, r: 11 });
    const result = E.finishArachnidSpecialFunctionPhase(setup);
    assert.deepEqual(result.repaired, []);
    assert.deepEqual(result.interrupted, [{ q: 14, r: 11 }]);
    assert.equal(E.isArachnidTunnelHexDestroyed(setup, { q: 14, r: 11 }), true);
    if (damage === 'engineer') assert.equal(engineer.alive, false);
  }
});

test('a different Engineer may breach while another repairs in the same phase', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brains = complex.cells.filter(cell => cell.role === 'combatBrain');
  const first = brains.find(cell => cell.q === 10 && cell.r === 11);
  const second = brains.find(cell => cell.q === 9 && cell.r === 10);
  E.addPrimaryTunnel(setup, first.id, { q: 20, r: 11 });
  E.addPrimaryTunnel(setup, second.id, { q: 9, r: 0 });
  const repairer = E.setupArachnidEngineer(setup, 'repairer', first.id, { q: 13, r: 11 });
  const breacher = E.setupArachnidEngineer(setup, 'breacher', second.id, { q: 9, r: 6 });
  E.destroyArachnidTunnelHex(setup, { q: 14, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  E.beginArachnidTunnelRepair(setup, repairer.id, { q: 14, r: 11 });
  assert.doesNotThrow(() => E.createArachnidBreach(setup, breacher.id));
});

test('pending and completed repairs never leak into Terran views', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
  E.destroyArachnidTunnelHex(setup, { q: 14, r: 11 });
  const blind = E.arachnidPlayerView(setup, 'terran');
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  E.beginArachnidTunnelRepair(setup, engineer.id, { q: 14, r: 11 });
  assert.deepEqual(E.arachnidPlayerView(setup, 'terran'), blind);
  E.finishArachnidSpecialFunctionPhase(setup);
  assert.deepEqual(E.arachnidPlayerView(setup, 'terran'), blind);
});

test('Engineer construction accepts only a straight one- or two-hex new segment', () => {
  for (const length of [1, 2]) {
    const setup = E.createArachnidSetup();
    const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
    const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
    E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
    const engineer = E.setupArachnidEngineer(setup, `engineer-${length}`, brain.id, { q: 13, r: 11 });
    E.beginArachnidSpecialFunctionPhase(setup, 1);
    const tunnel = E.constructArachnidTunnel(setup, engineer.id, 1, length);
    assert.equal(tunnel.length, length);
    assert.equal(tunnel.path.length, length + 1);
  }
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer', brain.id, { q: 13, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  for (const bad of [0, 3]) {
    assert.throws(() => E.constructArachnidTunnel(setup, engineer.id, 1, bad), /one or two/);
  }
  assert.throws(() => E.constructArachnidTunnel(setup, engineer.id, 6, 1), /valid tunnel construction direction/);
});

test('construction rejects existing systems, foreign connections and Brain or Queen cells', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brains = complex.cells.filter(cell => cell.role === 'combatBrain');
  const first = brains.find(cell => cell.q === 10 && cell.r === 11);
  const second = brains.find(cell => cell.q === 9 && cell.r === 10);
  E.addPrimaryTunnel(setup, first.id, { q: 20, r: 11 });
  E.addPrimaryTunnel(setup, second.id, { q: 9, r: 0 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', first.id, { q: 13, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  assert.throws(() => E.constructArachnidTunnel(setup, engineer.id, 0, 1), /at least one new/);
  assert.throws(() => E.constructArachnidTunnel(setup, engineer.id, 3, 2), /complex cell|new tunnel/);
});

test('construction can join its own system but cannot construct only over existing tunnel', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  E.addSecondaryTunnel(setup, brain.id, { q: 14, r: 9 }, { q: 14, r: 13 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  assert.doesNotThrow(() => E.constructArachnidTunnel(setup, engineer.id, 5, 2));
  const next = E.createArachnidSetup();
  const nextComplex = E.placeArachnidComplex(next, 'alpha', { q: 10, r: 10 });
  const nextBrain = nextComplex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(next, nextBrain.id, { q: 20, r: 11 });
  const nextEngineer = E.setupArachnidEngineer(next, 'engineer-1', nextBrain.id, { q: 14, r: 11 });
  E.beginArachnidSpecialFunctionPhase(next, 1);
  assert.throws(() => E.constructArachnidTunnel(next, nextEngineer.id, 0, 1), /at least one new/);
});

test('construction cannot connect to Brain or Queen cells', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 11, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  assert.throws(() => E.constructArachnidTunnel(setup, engineer.id, 3, 1), /Brain or Queen/);
});

test('construction rejects destroyed own-system coordinates until repaired', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
  E.destroyArachnidTunnelHex(setup, { q: 14, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  assert.throws(
    () => E.constructArachnidTunnel(setup, engineer.id, 0, 1),
    /destroyed tunnel hex; repair/
  );
  assert.equal(engineer.specialAction, null);
});

test('construction rejects a genuine foreign-system tunnel collision', () => {
  const setup = E.createArachnidSetup();
  const firstComplex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const secondComplex = E.placeArachnidComplex(setup, 'beta', { q: 24, r: 11 });
  const first = firstComplex.cells.find(cell => cell.q === 10 && cell.r === 11);
  const second = secondComplex.cells.find(cell => cell.q === 23 && cell.r === 12);
  E.addPrimaryTunnel(setup, first.id, { q: 20, r: 11 });
  E.addPrimaryTunnel(setup, second.id, { q: 13, r: 12 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', first.id, { q: 13, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  assert.throws(
    () => E.constructArachnidTunnel(setup, engineer.id, 1, 2),
    /different Combat Brain cells cannot intersect/
  );
});

test('Terran view uses observation snapshots and does not reveal newly constructed authorized coordinates', () => {
  const authorization = { tunnelHexes: [{ q: 13, r: 12 }] };
  const one = E.createArachnidSetup();
  const two = E.createArachnidSetup();
  const oneComplex = E.placeArachnidComplex(one, 'one', { q: 10, r: 10 });
  const twoComplex = E.placeArachnidComplex(two, 'two', { q: 10, r: 10 });
  const oneBrain = oneComplex.cells.find(cell => cell.q === 10 && cell.r === 11);
  const twoBrain = twoComplex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(one, oneBrain.id, { q: 20, r: 11 });
  E.addPrimaryTunnel(two, twoBrain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(two, 'engineer', twoBrain.id, { q: 13, r: 11 });
  E.beginArachnidSpecialFunctionPhase(two, 1);
  E.constructArachnidTunnel(two, engineer.id, 1, 1);
  assert.deepEqual(
    E.arachnidPlayerView(one, 'terran', authorization),
    E.arachnidPlayerView(two, 'terran', authorization)
  );
  assert.deepEqual(E.arachnidPlayerView(two, 'terran', authorization).tunnelHexes, [{ q: 13, r: 12 }]);
});

test('repair and construction conflict in both orderings but breach does not conflict with construction', () => {
  for (const firstAction of ['repair', 'construction', 'breach']) {
    const setup = E.createArachnidSetup();
    const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
    const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
    E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
    const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
    E.destroyArachnidTunnelHex(setup, { q: 14, r: 11 });
    E.beginArachnidSpecialFunctionPhase(setup, 1);
    if (firstAction === 'repair') {
      E.beginArachnidTunnelRepair(setup, engineer.id, { q: 14, r: 11 });
      assert.throws(() => E.constructArachnidTunnel(setup, engineer.id, 1, 1), /another special/);
    } else if (firstAction === 'construction') {
      E.constructArachnidTunnel(setup, engineer.id, 1, 1);
      assert.throws(
        () => E.beginArachnidTunnelRepair(setup, engineer.id, { q: 14, r: 11 }),
        /another special/
      );
    } else {
      E.createArachnidBreach(setup, engineer.id);
      assert.doesNotThrow(() => E.constructArachnidTunnel(setup, engineer.id, 1, 1));
    }
  }
});

test('breach and construction are permitted in both orderings', () => {
  for (const firstAction of ['breach', 'construction']) {
    const setup = E.createArachnidSetup();
    const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
    const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
    E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
    const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
    E.beginArachnidSpecialFunctionPhase(setup, 1);
    if (firstAction === 'breach') {
      E.createArachnidBreach(setup, engineer.id);
      E.constructArachnidTunnel(setup, engineer.id, 1, 1);
    } else {
      E.constructArachnidTunnel(setup, engineer.id, 1, 1);
      E.createArachnidBreach(setup, engineer.id);
    }
    assert.deepEqual(setup.breaches[0], { q: 13, r: 11, revealed: false });
  }
});

test('constructed tunnel is usable after the special phase in the same turn', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 13, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  E.constructArachnidTunnel(setup, engineer.id, 1, 2);
  E.finishArachnidSpecialFunctionPhase(setup);
  assert.doesNotThrow(() => E.moveArachnidEngineer(setup, engineer.id, { q: 13, r: 13 }));
});

test('two Engineers may construct independently while unseen construction remains private', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brains = complex.cells.filter(cell => cell.role === 'combatBrain');
  const first = brains.find(cell => cell.q === 10 && cell.r === 11);
  const second = brains.find(cell => cell.q === 9 && cell.r === 10);
  E.addPrimaryTunnel(setup, first.id, { q: 20, r: 11 });
  E.addPrimaryTunnel(setup, second.id, { q: 9, r: 0 });
  const one = E.setupArachnidEngineer(setup, 'one', first.id, { q: 13, r: 11 });
  const two = E.setupArachnidEngineer(setup, 'two', second.id, { q: 9, r: 6 });
  const before = E.arachnidPlayerView(setup, 'terran');
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  E.constructArachnidTunnel(setup, one.id, 1, 1);
  E.constructArachnidTunnel(setup, two.id, 0, 1);
  assert.deepEqual(E.arachnidPlayerView(setup, 'terran'), before);
  assert.throws(
    () => E.constructArachnidTunnel(setup, one.id, 2, 1),
    /at most one tunnel segment/
  );
});

test('breaches remain hidden until a source-verified reveal trigger and disclose no ownership', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'secret-engineer', brain.id, { q: 15, r: 11 });
  const blind = E.arachnidPlayerView(setup, 'terran');
  assert.deepEqual(blind.breaches, []);
  assert.equal(blind.engineers, undefined);
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  const breach = E.createArachnidBreach(setup, engineer.id);
  assert.deepEqual(breach, { q: 15, r: 11, revealed: false });
  assert.deepEqual(E.arachnidPlayerView(setup, 'terran').breaches, []);
  const terran = { side: 'terran', type: 'scout', alive: true, stunned: false, damage: null, q: 14, r: 11 };
  E.revealArachnidBreach(setup, breach, {
    type: 'terran-passage', unit: terran, from: { q: 14, r: 11 }, to: { q: 15, r: 11 },
  });
  const disclosed = E.arachnidPlayerView(setup, 'terran');
  assert.deepEqual(disclosed.breaches, [{ q: 15, r: 11 }]);
  assert.equal(disclosed.breaches[0].engineerId, undefined);
  assert.equal(disclosed.breaches[0].brainId, undefined);
  assert.deepEqual(disclosed.tunnelHexes, []);
  assert.throws(() => E.createArachnidBreach(setup, engineer.id), /already contains a breach/);
});

test('breach creation may optionally disclose and Terran passage accepts any functional Terran unit', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 12, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  const breach = E.createArachnidBreach(setup, engineer.id, true);
  assert.deepEqual(E.arachnidPlayerView(setup, 'terran').breaches, [{ q: 12, r: 11 }]);
  setup.breaches[0].revealed = false;
  const weapon = {
    side: 'terran', type: 'nuclearLauncher', alive: true, stunned: false, damage: null,
    q: 12, r: 11,
  };
  E.revealArachnidBreach(setup, breach, {
    type: 'terran-passage', unit: weapon, from: { q: 11, r: 11 }, to: { q: 12, r: 11 },
  });
  assert.deepEqual(E.arachnidPlayerView(setup, 'terran').breaches, [{ q: 12, r: 11 }]);
});

test('an Engineer cannot create a breach in its Brain cell', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  assert.throws(
    () => E.setupArachnidEngineer(setup, 'engineer-1', brain.id, brain),
    /intact connected tunnel hex/
  );
});

test('breach reveal validates Arachnid movement and Special Talent distance triggers', () => {
  const setup = E.createArachnidSetup();
  const complex = E.placeArachnidComplex(setup, 'alpha', { q: 10, r: 10 });
  const brain = complex.cells.find(cell => cell.q === 10 && cell.r === 11);
  E.addPrimaryTunnel(setup, brain.id, { q: 20, r: 11 });
  const engineer = E.setupArachnidEngineer(setup, 'engineer-1', brain.id, { q: 12, r: 11 });
  E.beginArachnidSpecialFunctionPhase(setup, 1);
  const breach = E.createArachnidBreach(setup, engineer.id);
  const arachnid = { side: 'arachnid', q: 12, r: 11 };
  E.revealArachnidBreach(setup, breach, {
    type: 'arachnid-passage', unit: arachnid, from: { q: 12, r: 11 }, to: { q: 12, r: 12 },
  });
  assert.deepEqual(E.arachnidPlayerView(setup, 'terran').breaches, [{ q: 12, r: 11 }]);

  setup.breaches[0].revealed = false;
  assert.throws(() => E.revealArachnidBreach(setup, breach, {
    type: 'special-talent', specialTalent: true,
    unit: { side: 'terran', alive: true, stunned: false, damage: null, q: 20, r: 20 },
  }), /within ten/);
  E.revealArachnidBreach(setup, breach, {
    type: 'special-talent', specialTalent: true,
    unit: { side: 'terran', alive: true, stunned: false, damage: null, q: 8, r: 11 },
  });
  assert.deepEqual(E.arachnidPlayerView(setup, 'terran').breaches, [{ q: 12, r: 11 }]);
  setup.breaches[0].revealed = false;
  assert.throws(() => E.revealArachnidBreach(setup, breach, {
    type: 'special-talent', specialTalent: true,
    unit: { side: 'terran', alive: true, stunned: false, damage: null, q: undefined, r: undefined },
  }), /within ten/);
});

test('scenario one and three have dedicated entry and victory configuration', () => {
  const one = E.newGame('hotseat', 'terran', 'one');
  const three = E.newGame('hotseat', 'terran', 'three');
  assert.equal(one.scenario, 'one');
  assert.equal(E.SCENARIOS.one.entry, 'drop');
  assert.equal(E.SCENARIOS.one.turnLimit, 12);
  assert.equal(three.scenario, 'three');
  assert.equal(E.SCENARIOS.three.entry, 'drop');
  assert.equal(E.SCENARIOS.three.turnLimit, 12);
  assert.equal(three.surfaceWarfare, true);
});

test('Scenario Three MI units drop in straight nine-unit groups', () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  state.side = 'terran'; state.phase = 'movement';
  const plan = E.planMiDrop(state, { q: 5, r: 12 }, 0, 'A', Array(9).fill(1));
  assert.equal(plan.valid, true);
  assert.equal(plan.launchLine.length, 9);
  assert.equal(new Set(plan.launchLine.map(hex => `${hex.q},${hex.r}`)).size, 9);
  E.dropMiGroup(state, { q: 5, r: 12 }, 0, 'A', Array(9).fill(1));
  assert.equal(state.units.filter(u => u.squad === 'A' && u.q !== null).length, 9);
});

test('surface warfare units and turn-one drop entry', () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  assert.equal(state.surfaceWarfare, true);
  assert.equal(state.units.filter(u => u.type === 'heavyBeam').length, 1);
  assert.equal(state.units.filter(u => u.type === 'heavyMissile').length, 2);
  assert.equal(state.units.filter(u => u.equipment?.includes('HE')).length, 12);
  assert.equal(state.units.filter(u => u.equipment?.includes('DAP')).length, 12);
  assert.equal(state.units.filter(u => u.equipment?.includes('DAR')).length, 6);
  for (const squad of ['A', 'B', 'C', 'D', 'E', 'F']) {
    assert.equal(state.units.filter(u => u.squad === squad).length, 9);
  }
  state.side = 'terran'; state.phase = 'movement';
  const launcher = state.units.find(u => u.equipment?.includes('HE'));
  assert.throws(() => E.move(state, launcher.id, 6, 3), /initial drop/);
});

test('Scenario One requires a single squad drop and skips attacks until the next segment', () => {
  const state = game();
  state.side = 'terran'; state.phase = 'movement';
  const start = { q: 5, r: 12 };
  assert.throws(() => E.move(state, get(state, 'scout').id, 5, 13), /initial drop/);
  assert.throws(() => E.finishMovement(state), /must enter/);
  assert.throws(() => E.dropMiGroup(state, start, 0, 'B'), /undeployed/);
  E.dropMiGroup(state, start, 0, 'A', Array(9).fill(1));
  const squad = state.units.filter(u => u.side === 'terran');
  assert.ok(squad.every(u => u.q !== null && u.moved));
  assert.throws(() => E.dropMiGroup(state, start, 0, 'A'), /undeployed/);
  E.finishMovement(state);
  assert.equal(state.side, 'humanoid');
  assert.equal(state.phase, 'movement');
  E.finishMovement(state);
  assert.equal(state.phase, 'ranged');
  E.finishRanged(state);
  E.finishCombat(state);
  E.finishMovement(state);
  assert.equal(state.phase, 'ranged');
  assert.equal(squad.filter(u => E.canFire(u, 'terran')).length, 5);
});

test('setup enforces placement and stacking restrictions', () => {
  const state = game();
  assert.throws(() => E.finishSetup(state), /Place every/);
  const fort = get(state, 'fort');
  assert.throws(() => E.setupPlace(state, fort.id, 6, 3), /strongpoint/);
  E.setupPlace(state, fort.id, 5, 5);
  assert.throws(() => E.setupPlace(state, get(state, 'power').id, 5, 5), /Installations/);
  for (let i = 0; i < 6; i++) E.setupPlace(state, get(state, 'warrior', i).id, 4, 4);
  assert.throws(() => E.setupPlace(state, get(state, 'worker').id, 4, 4), /six/);
});

test('movement uses terrain and roads and locks previously moved units', () => {
  const state = game();
  state.side = 'terran'; state.phase = 'movement';
  const first = get(state, 'marauder');
  const second = get(state, 'scout');
  state.turn = 2;
  position(first, 5, 13);
  position(second, 4, 13);
  E.move(state, first.id, 6, 13);
  E.move(state, first.id, 6, 12);
  assert.equal(first.spent, 4);
  E.move(state, second.id, 5, 13);
  assert.throws(() => E.move(state, first.id, 6, 11), /already finished/);
  assert.equal(E.moveCost('worker', { q: 6, r: 8 }, { q: 6, r: 7 }), 1);
  assert.equal(E.moveCost('marauder', { q: 5, r: 3 }, { q: 6, r: 3 }), 6);
});

test('changing strongpoint position participates in the unit movement order', () => {
  const state = game();
  state.side = 'humanoid'; state.phase = 'movement';
  const fort = get(state, 'fort'), first = get(state, 'warrior'), second = get(state, 'warrior', 1);
  for (const u of [fort, first, second]) position(u, 5, 5);
  E.shelter(state, first.id, true);
  E.move(state, second.id, 5, 6);
  assert.throws(() => E.shelter(state, first.id, false), /already finished/);
});

test('the attack table governs the conflicting 4:1 roll and preserves worse damage', () => {
  const state = emptyCombat();
  const attackers = state.units.filter(u => u.type === 'marauder').slice(0, 3);
  const defender = get(state, 'warrior');
  for (const u of [...attackers, defender]) position(u, 5, 5);
  assert.equal(E.attack(state, attackers.map(u => u.id), [defender.id], 3).result, 'D');
  assert.equal(defender.stunned, true);
  assert.equal(defender.alive, true);
  assert.throws(() => E.attack(state, attackers.map(u => u.id), [defender.id], 3), /ineligible/);

  const alien = emptyCombat('humanoid');
  const warriors = alien.units.filter(u => u.type === 'warrior').slice(0, 3);
  const victim = get(alien, 'command');
  for (const u of [...warriors, victim]) position(u, 5, 5);
  victim.damage = 'killed';
  E.attack(alien, warriors.map(u => u.id), [victim.id], 6);
  assert.equal(victim.damage, 'killed');
});

test('protected defenders must be attacked together and use the strongpoint defense', () => {
  const state = emptyCombat();
  const attackers = state.units.filter(u => u.type === 'marauder').slice(0, 3);
  const defenders = state.units.filter(u => u.type === 'warrior').slice(0, 2);
  const fort = get(state, 'fort');
  for (const u of [...attackers, ...defenders, fort]) position(u, 5, 5);
  defenders.forEach(u => { u.sheltered = true; });
  assert.throws(() => E.attack(state, attackers.map(u => u.id), [defenders[0].id], 3), /all protected/);
  const result = E.attack(state, attackers.map(u => u.id), defenders.map(u => u.id), 6);
  assert.equal(result.defense, 9);
  assert.equal(fort.alive, false);
});

test('a protected unit is revealed to the opponent when it attacks', () => {
  const state = emptyCombat('humanoid');
  const attacker = get(state, 'warrior');
  const target = get(state, 'command');
  const fort = get(state, 'fort');
  for (const u of [attacker, target, fort]) position(u, 5, 5);
  attacker.sheltered = true;
  assert.equal(E.playerView(state, 'terran').units.find(u => u.id === attacker.id).hidden, true);
  E.attack(state, [attacker.id], [target.id], 1);
  assert.equal(E.playerView(state, 'terran').units.find(u => u.id === attacker.id).type, 'warrior');
});

test('concealed views contain neither enemy type nor type-bearing identifiers', () => {
  const state = game();
  const secret = get(state, 'power');
  position(secret, 4, 4);
  const hidden = E.playerView(state, 'terran').units.find(u => u.id === secret.id);
  assert.equal(hidden.hidden, true);
  assert.equal(hidden.type, undefined);
  assert.doesNotMatch(hidden.id, /power/);
  assert.equal(E.playerView(state, 'humanoid').units.find(u => u.id === secret.id).type, 'power');
});

test('an installation requires an eligible Terran at both ends of its segment', () => {
  const state = emptyCombat();
  const target = get(state, 'power');
  const trooper = get(state, 'scout');
  position(target, 5, 5); position(trooper, 5, 5);
  E.finishCombat(state);
  assert.equal(target.alive, true);
  state.side = 'terran'; state.phase = 'combat';
  state.turnStart[trooper.id] = { q: 5, r: 5 };
  E.finishCombat(state);
  assert.equal(target.alive, false);
});

test('Scenario Three ends on destruction of the last installation even with surviving enemies', () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  state.phase = 'combat'; state.side = 'terran'; state.turn = 5;
  const target = get(state, 'water'), scout = get(state, 'scout');
  for (const u of state.units.filter(u => E.INSTALLATIONS.includes(u.type))) u.alive = u === target;
  position(target, 5, 5); position(scout, 5, 5);
  position(get(state, 'warrior'), 6, 3);
  state.turnStart[scout.id] = { q: 5, r: 5 };
  for (const u of state.units.filter(u => u.type === 'marauder').slice(0, 24)) u.damage = 'heavy';
  E.finishCombat(state);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winner, 'terran');
});

test('Scenario Three counts each casualty once and stops at the 25th during ranged fire', () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  state.phase = 'ranged'; state.side = 'humanoid';
  for (const u of state.units.filter(u => u.type === 'marauder').slice(0, 24)) u.damage = 'heavy';
  const beam = get(state, 'heavyBeam'), scout = get(state, 'scout');
  position(beam, 5, 5); position(scout, 6, 5);
  get(state, 'marauder').damage = 'wounded';
  assert.equal(E.checkScenarioThreeVictory(state), false);
  E.rangedAttack(state, [beam.id], scout, () => 6);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winner, 'humanoid');
});

test('Scenario Three checks city control only after the last Humanoid segment', () => {
  for (const occupied of [true, false]) {
    const state = E.newGame('hotseat', 'terran', 'three');
    state.phase = 'combat'; state.turn = 11;
    E.finishCombat(state);
    assert.equal(state.turn, 12);
    assert.equal(state.phase, 'movement');
    if (occupied) position(get(state, 'warrior'), 6, 3);
    state.phase = 'combat'; state.side = 'humanoid';
    E.finishCombat(state);
    assert.equal(state.winner, occupied ? 'humanoid' : 'terran');
  }
});

test('end of turn 12 scores objectives, casualties and the tie-break', () => {
  const state = emptyCombat('humanoid');
  state.turn = 12;
  for (const u of state.units.filter(u => E.INSTALLATIONS.includes(u.type))) u.alive = false;
  get(state, 'warrior').alive = false;
  get(state, 'worker').alive = false;
  get(state, 'command').damage = 'killed';
  const score = E.scoring(state);
  assert.deepEqual(score, { terran: 46, humanoid: 12 });
  assert.deepEqual(E.scoreDetails(state), {
    terran: { warriors: 1, workers: -1, installations: 46 },
    humanoid: { heavyDamage: 0, casualties: 12, installations: 0 },
  });
  E.finishCombat(state);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winner, 'terran');
});

test('Scenario One ends early after eliminating the last Warrior through close combat', () => {
  const state = emptyCombat();
  for (const u of state.units) {
    if (u.side === 'humanoid' && u.type !== 'worker' && u.type !== 'fort' && u.type !== 'decoy') u.alive = false;
  }
  const last = get(state, 'warrior');
  last.alive = true;
  const attackers = state.units.filter(u => u.type === 'marauder').slice(0, 3);
  for (const u of [...attackers, last]) position(u, 5, 5);
  E.attack(state, attackers.map(u => u.id), [last.id], 6);
  assert.equal(last.alive, false);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winner, 'terran');
});

test('Scenario One early ending preserves stunned Warriors and Heavy Weapons as threats', () => {
  for (const type of ['warrior', 'heavyBeam', 'heavyMissile']) {
    const state = emptyCombat();
    for (const u of state.units) {
      if (u.side === 'humanoid' && E.INSTALLATIONS.includes(u.type)) u.alive = false;
      if (u.side === 'humanoid' && ['warrior', 'heavyBeam', 'heavyMissile'].includes(u.type) && u.type !== type) u.alive = false;
    }
    get(state, type).stunned = true;
    assert.equal(E.checkScenarioOneEarlyEnd(state), false);
    assert.equal(state.phase, 'combat');
  }
});

test('Scenario One early ending ignores surviving workers and decoys and uses normal scoring', () => {
  const state = emptyCombat();
  for (const u of state.units) {
    if (u.side === 'humanoid' && u.type !== 'worker' && u.type !== 'fort' && u.type !== 'decoy') u.alive = false;
  }
  assert.equal(E.checkScenarioOneEarlyEnd(state), true);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winner, 'terran');
});

test('Scenario One early ending uses normal scoring for Humanoid win', () => {
  const state = emptyCombat();
  for (const u of state.units) {
    if (u.side === 'humanoid' && u.type !== 'worker' && u.type !== 'fort' && u.type !== 'decoy') u.alive = false;
  }
  for (const u of state.units.filter(u => u.type === 'warrior')) u.alive = false;
  for (const u of state.units.filter(u => u.type === 'worker')) u.alive = false;
  get(state, 'command').damage = 'killed';
  for (const u of state.units.filter(u => u.type === 'marauder')) u.damage = 'wounded';
  get(state, 'scout').damage = 'wounded';
  state.units.push({ id: 'synthetic-humanoid-win-casualty', type: 'marauder', side: 'terran', damage: 'wounded', alive: false });
  assert.deepEqual(E.scoring(state), { terran: 52, humanoid: 55 });
  assert.equal(E.checkScenarioOneEarlyEnd(state), true);
  assert.equal(state.winner, 'humanoid');
});

test('Scenario One early ending uses normal scoring for tie', () => {
  const state = emptyCombat();
  for (const u of state.units) {
    if (u.side === 'humanoid' && u.type !== 'worker' && u.type !== 'fort' && u.type !== 'decoy') u.alive = false;
  }
  for (const u of state.units.filter(u => u.type === 'worker')) u.alive = false;
  get(state, 'command').damage = 'killed';
  for (const u of state.units.filter(u => u.type === 'marauder')) u.damage = 'wounded';
  get(state, 'scout').damage = 'wounded';
  state.units.push({ id: 'synthetic-tie-casualty', type: 'marauder', side: 'terran', damage: 'heavy', alive: false });
  assert.deepEqual(E.scoring(state), { terran: 52, humanoid: 52 });
  assert.equal(E.checkScenarioOneEarlyEnd(state), true);
  assert.equal(state.winner, 'humanoid');
});

test('Scenario One early ending requires all installations destroyed', () => {
  const state = emptyCombat();
  for (const u of state.units) {
    if (u.side === 'humanoid' && u.type !== 'worker' && u.type !== 'fort' && u.type !== 'decoy' && u.type !== 'power') u.alive = false;
  }
  assert.equal(E.checkScenarioOneEarlyEnd(state), false);
  for (const u of state.units.filter(u => u.type === 'power')) u.alive = false;
  assert.equal(E.checkScenarioOneEarlyEnd(state), true);
});

test('Scenario One ends only after the last installation is destroyed through segment completion', () => {
  const state = emptyCombat();
  for (const u of state.units) {
    if (u.side === 'humanoid' && u.type !== 'worker' && u.type !== 'fort' && u.type !== 'decoy' && u.type !== 'power') u.alive = false;
  }
  const target = get(state, 'power');
  const scout = get(state, 'scout');
  for (const u of state.units.filter(u => u.type === 'power' && u !== target)) u.alive = false;
  position(target, 5, 5);
  position(scout, 5, 5);
  assert.equal(state.phase, 'combat');
  assert.equal(E.checkScenarioOneEarlyEnd(state), false);
  state.turnStart[scout.id] = { q: 5, r: 5 };
  E.finishCombat(state);
  assert.equal(target.alive, false);
  assert.equal(state.phase, 'finished');
  assert.equal(state.winner, 'terran');
});

test('Scenario One loads an already-satisfied early ending and does not affect Scenario Three', () => {
  const state = emptyCombat();
  for (const u of state.units) {
    if (u.side === 'humanoid' && !['worker', 'fort', 'decoy'].includes(u.type)) u.alive = false;
  }
  assert.equal(E.checkScenarioOneEarlyEnd(state), true);

  const three = E.newGame('hotseat', 'terran', 'three');
  three.phase = 'combat';
  three.side = 'terran';
  for (const u of three.units) {
    if (u.side === 'humanoid' && !['worker', 'fort', 'decoy'].includes(u.type)) u.alive = false;
  }
  assert.equal(E.checkScenarioOneEarlyEnd(three), false);
});

test('Scenario One early ending does not run during setup or an incomplete movement handoff', () => {
  const setup = E.newGame('hotseat', 'terran', 'one');
  for (const u of setup.units) {
    if (u.side === 'humanoid' && !['worker', 'fort', 'decoy'].includes(u.type)) u.alive = false;
  }
  assert.equal(E.checkScenarioOneEarlyEnd(setup), false);
  assert.equal(setup.phase, 'setup');

  const movement = emptyCombat();
  movement.phase = 'movement';
  movement.currentMove = get(movement, 'marauder').id;
  for (const u of movement.units) {
    if (u.side === 'humanoid' && !['worker', 'fort', 'decoy'].includes(u.type)) u.alive = false;
  }
  assert.equal(E.checkScenarioOneEarlyEnd(movement), false);
  assert.equal(movement.phase, 'movement');
});

test('Scenario One early ending does not run merely when ranged or Humanoid combat phases transition', () => {
  const ranged = emptyCombat();
  ranged.phase = 'ranged';
  for (const u of ranged.units) {
    if (u.side === 'humanoid' && !['worker', 'fort', 'decoy'].includes(u.type)) u.alive = false;
  }
  E.finishRanged(ranged);
  assert.equal(ranged.phase, 'combat');
  assert.equal(ranged.winner, null);

  const humanoid = emptyCombat('humanoid');
  for (const u of humanoid.units) {
    if (u.side === 'humanoid' && !['worker', 'fort', 'decoy'].includes(u.type)) u.alive = false;
  }
  E.finishCombat(humanoid);
  assert.equal(humanoid.phase, 'movement');
  assert.equal(humanoid.turn, 2);
  assert.equal(humanoid.winner, null);
});

test('stunned defenders remain eligible until already defended', () => {
  const state = emptyCombat();
  const attacker = get(state, 'marauder');
  const defender = get(state, 'warrior');
  for (const u of [attacker, defender]) position(u, 5, 5);
  defender.stunned = true;
  assert.doesNotThrow(() => E.combatPreview(state, [attacker.id], [defender.id]));
  defender.defended = true;
  assert.throws(() => E.combatPreview(state, [attacker.id], [defender.id]), /defender is ineligible/);
});

test('equal final scores favor the Humanoids', () => {
  const state = emptyCombat('humanoid');
  state.turn = 12;
  get(state, 'water').alive = false;
  get(state, 'comm').alive = false;
  get(state, 'warrior').alive = false;
  get(state, 'warrior', 1).alive = false;
  assert.deepEqual(E.scoring(state), { terran: 24, humanoid: 24 });
  E.finishCombat(state);
  assert.equal(state.winner, 'humanoid');
});

test('ranged fire treats concealed and revealed strongpoint occupants as one target', () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  state.side = 'terran'; state.phase = 'ranged';
  const weapon = state.units.find(u => u.equipment?.includes('HE'));
  const fort = get(state, 'fort'), warrior = get(state, 'warrior'), worker = get(state, 'worker');
  position(weapon, 6, 6);
  for (const u of [fort, warrior, worker]) position(u, 7, 6);
  warrior.sheltered = worker.sheltered = true;
  warrior.concealed = false; warrior.shelterRevealed = true;
  const exposed = get(state, 'warrior', 1);
  position(exposed, 7, 6);
  exposed.concealed = false;
  const view = E.playerView(state, 'terran');
  const hex = { q: 7, r: 6 };
  assert.deepEqual(E.rangedPreview(view, [weapon.id], hex).outcomes.map(o => o.defense), [3, 9]);
  assert.throws(() => E.rangedPreview(view, [weapon.id], [worker.id]), /one target hex/);
  const scout = get(state, 'scout');
  position(scout, 7, 6);
  assert.throws(() => E.rangedPreview(state, [weapon.id], hex), /friendly/);
  scout.damage = 'killed';
  const dice = [1, 6];
  E.rangedAttack(state, [weapon.id], hex, () => dice.shift());
  assert.equal(exposed.alive, true);
  assert.ok([fort, warrior, worker].every(u => !u.alive));
});

test('ranged preview checks every weapon origin against range and line of sight', () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  state.side = 'terran'; state.phase = 'ranged';
  const [first, second] = state.units.filter(u => u.equipment?.includes('HE'));
  const target = get(state, 'warrior');
  position(first, 0, 12); position(second, 13, 12); position(target, 6, 12);
  target.concealed = false;
  assert.doesNotThrow(() => E.rangedPreview(state, [first.id], target));
  assert.throws(() => E.rangedPreview(state, [first.id, second.id], target), /range/);
  position(second, 5, 3); position(target, 6, 3);
  assert.doesNotThrow(() => E.rangedPreview(state, [second.id], target));
  position(target, 7, 3);
  assert.throws(() => E.rangedPreview(state, [second.id], target), /blocking/);
  position(target, 5, 3);
  assert.throws(() => E.rangedPreview(state, [second.id], target), /own hex/);
  assert.equal(E.lineBlocked({ q: 5, r: 3 }, { q: 6, r: 4 }), true);
  assert.equal(E.lineBlocked({ q: 4, r: 3 }, { q: 6, r: 3 }), false);
});

test('concealed counters draw fire without exposing which ones have defenses', () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  state.side = 'terran'; state.phase = 'ranged';
  const [a, b] = state.units.filter(u => u.equipment.includes('HE'));
  const warrior = get(state, 'warrior'), power = get(state, 'power');
  for (const weapon of [a, b]) position(weapon, 5, 6);
  position(power, 6, 6); position(warrior, 5, 7);
  for (const [weapon, hex] of [[a, power], [b, warrior]]) {
    const view = E.playerView(state, state.side);
    const [outcome] = E.rangedPreview(view, [weapon.id], hex).outcomes;
    assert.ok(outcome.hidden && !outcome.rolls && !outcome.group[0].type);
    E.rangedAttack(state, [weapon.id], hex, () => 6);
    assert.match(state.log.at(-1), /Unit 1: concealed/);
  }
  assert.ok(power.alive && !warrior.alive);
});

test('combined fire applies full strength separately and locks the hex across save/load', () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  state.side = 'terran'; state.phase = 'ranged';
  const [a, b, c] = state.units.filter(u => u.equipment.includes('HE'));
  const hex = { q: 6, r: 6 };
  for (const u of [a, b, c]) position(u, 5, 6);
  const warrior = get(state, 'warrior'), worker = get(state, 'worker');
  for (const u of [warrior, worker]) Object.assign(u, hex, { concealed: false });
  const ids = [a.id, b.id];
  assert.throws(() => E.rangedPreview(state, [a.id, a.id], hex), /distinct/);
  const preview = E.rangedPreview(state, ids, hex);
  assert.equal(preview.strength, 18);
  assert.deepEqual(preview.outcomes.map(o => o.defense).sort(), [1, 3]);
  const dice = [1, 6];
  const { results } = E.rangedAttack(state, ids, hex, () => dice.shift());
  assert.deepEqual(results.map(o => o.result), ['D', 'E']);
  assert.equal(results[0].group[0].stunned, true);
  assert.equal(results[1].group[0].alive, false);
  assert.throws(() => E.rangedPreview(JSON.parse(JSON.stringify(state)), [c.id], hex), /already/);
  assert.equal(E.rangedTargets(E.playerView(state, 'terran'), [c]).length, 0);
  assert.equal(E.canFire(a, state.side), false);
  E.finishRanged(state);
  assert.equal(E.canCloseAttack(a, state.side), true);
  assert.equal(results[0].group[0].defended, false);
  assert.throws(() => E.rangedPreview(state, [a.id], hex), /phase/);
});

test('Humanoid fire hits friendly units and heavy weapons cannot initiate close combat', () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  state.side = 'humanoid'; state.phase = 'ranged';
  const beam = get(state, 'heavyBeam'), friend = get(state, 'warrior'), scout = get(state, 'scout');
  position(beam, 5, 5); position(friend, 6, 5); position(scout, 6, 5);
  const { results } = E.rangedAttack(state, [beam.id], scout, () => 6);
  assert.equal(results.length, 2);
  assert.equal(friend.alive, false);
  assert.equal(scout.damage, 'wounded');
  E.finishRanged(state);
  position(beam, 6, 5);
  assert.throws(() => E.combatPreview(state, [beam.id], [scout.id]), /ineligible/);
});

test('combat preview matches every die result without changing game state', () => {
  for (const side of ['terran', 'humanoid']) {
    const state = emptyCombat(side);
    const attackers = state.units.filter(u => u.type === (side === 'terran' ? 'marauder' : 'warrior')).slice(0, 3);
    const defender = get(state, side === 'terran' ? 'warrior' : 'command');
    for (const u of [...attackers, defender]) position(u, 6, 3);
    defender.concealed = false;
    const before = structuredClone(state);
    const ids = attackers.map(u => u.id);
    const preview = E.combatPreview(E.playerView(state, side), ids, [defender.id]);
    assert.deepEqual(state, before);
    assert.equal(preview.modifier, -1);
    assert.equal(preview.rolls.length, 6);
    for (const { die, result } of preview.rolls) {
      assert.equal(E.attack(structuredClone(state), ids, [defender.id], die).result, result);
    }
    if (side === 'terran') {
      assert.equal(preview.odds, '4:1');
      assert.deepEqual(preview.rolls.map(r => r.result), ['M', 'D', 'D', 'D', 'E', 'E']);
    }
  }
});
