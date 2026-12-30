const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const { test } = require('node:test');
const { runInNewContext } = require('node:vm');

const html = readFileSync(`${__dirname}/index.html`, 'utf8');
const scripts = ['engine', 'computer'].map(id => html.split(`<script id="${id}">`)[1].split('</script>')[0]);
const { DD, Commander } = runInNewContext(`${scripts.join('\n')}\n; ({ DD, Commander })`);

function battle(scenario = 'counter', options = {}, die = 1) {
  const s = DD.create(scenario, 'hotseat', options, () => die);
  s.stage = 'play';
  s.side = 'D';
  return s;
}

test('quick start satisfies all scenario budgets, deployment restrictions, and starts with Demons', () => {
  for (const [id, scenario] of Object.entries(DD.scenarios)) {
    const s = DD.create(id, 'H');
    for (let i = 0; i < 4; i++) Commander.step(s);
    assert.equal(s.stage, 'play');
    assert.equal(s.side, 'D');
    for (const side of ['H', 'D']) {
      assert.ok(DD.spend(s.roster[side]) <= scenario[side]);
      assert.ok((s.roster[side].P || 0) <= scenario.transports[side]);
      assert.ok(DD.live(s, side).every(u => u.world === side && DD.hexes.has(u.hex)));
    }
    const humans = DD.live(s, 'H');
    assert.equal(new Set(humans.map(u => u.hex)).size, humans.length);
    for (const transport of DD.live(s, 'D').filter(u => u.type === 'P')) {
      assert.ok(DD.at(s, transport.world, transport.hex).filter(u => u.type === 'B').length <= 1);
    }
    assert.equal(s.units.filter(u => u.queen).length, id === 'invasion' ? 1 : 0);
  }
});

test('projection distinguishes a paired arrival, city slag, and unsupported pop-back', () => {
  const s = battle();
  DD.add(s, 'I', 'H', 'H', '1303');
  DD.add(s, 'I', 'H', 'H', '0408');
  const b = DD.add(s, 'B', 'D', 'D', '1008');
  const w = DD.add(s, 'W', 'D', 'D', '1008');
  DD.add(s, 'P', 'D', 'D', '1008');
  DD.add(s, 'P', 'D', 'D', '1302');
  const collision = DD.add(s, 'W', 'D', 'D', '1302');
  assert.equal(DD.skipEmptyPhases(s), false);
  DD.project(s, b, 'H', '1009');
  assert.equal(w.hex, b.hex);
  assert.equal(b.world, 'H');
  assert.equal(DD.projectionParty(s, w).length, 0);
  DD.project(s, collision, 'H', '1303');
  assert.equal(DD.terrain(s, 'H', '1303'), 'slag');
  assert.equal(DD.at(s, 'H', '1303').length, 0);
  for (let i = 0; i < 4; i++) DD.endPhase(s);
  assert.equal(b.world, 'D');
  assert.equal(w.hex, '1009');
  assert.equal(b.hex, w.hex);
});

test('road movement, swamp cost, and blocked exits respect allowance and occupancy', () => {
  const s = battle();
  s.side = 'H';
  const i = DD.add(s, 'I', 'H', 'H', '0509');
  DD.add(s, 'I', 'H', 'H', '0609');
  DD.add(s, 'W', 'D', 'H', '0409');
  DD.endPhase(s);
  const moves = DD.moves(s, i);
  assert.equal(moves.has('0409'), false);
  assert.equal(moves.has('0609'), false);
  assert.equal(moves.get('0810').cost, 1.5);
  assert.equal(moves.has('0611'), false);
  DD.move(s, i, '0810');
  assert.equal(DD.moves(s, i).size, 0);
});

test('a Warrior can carry a Breeder into an Ishom city and build a Transport', () => {
  const s = battle();
  const warrior = DD.add(s, 'W', 'D', 'H', '0805');
  const breeder = DD.add(s, 'B', 'D', 'H', '0805');
  DD.add(s, 'I', 'H', 'H', '0415');
  DD.endPhase(s);
  assert.ok(DD.carryable(s, warrior).includes(breeder));
  assert.ok(DD.buildable(s, warrior, '0806'));
  DD.move(s, warrior, '0806', breeder);
  assert.ok(s.build.sites.includes('0806'));
  DD.build(s, '0806');
  assert.ok(DD.covered(s, breeder));
  assert.equal(DD.buildable(s, warrior, '0806'), false);
});

test('Demon disorientation limits newly projected Warriors to one hex, not one movement point', () => {
  for (const disorientation of [true, false]) {
    const s = battle('counter', { disorientation });
    const w = DD.add(s, 'W', 'D', 'D', '1205');
    const b = DD.add(s, 'B', 'D', 'D', '1205');
    DD.add(s, 'P', 'D', 'D', '1205');
    DD.add(s, 'P', 'D', 'H', '1303');
    const born = DD.add(s, 'W', 'D', 'H', '1204', { born: true });
    DD.add(s, 'I', 'H', 'H', '0415');

    DD.project(s, b, 'H', '1205');
    assert.equal(w.world, 'H');
    DD.endPhase(s);
    const moves = DD.moves(s, w);
    assert.equal(moves.get('1206').cost, 0.5);
    assert.equal(moves.get('1306').cost, 2);
    assert.equal(moves.get('1207')?.cost, disorientation ? undefined : 1);
    assert.ok(DD.moves(s, born).has('1202'));
    if (disorientation) assert.throws(() => DD.move(s, w, '1207'), /not a legal destination/);

    for (let i = 0; i < 8; i++) DD.endPhase(s);
    assert.equal(s.turn, 2);
    assert.equal(DD.moves(s, w).get('1207').cost, 1);
  }
});

test('combined fire rounds down, uses city defense, and a second disruption eliminates', () => {
  const s = battle('counter', {}, 2);
  const i = DD.add(s, 'I', 'H', 'H', '0806');
  const w1 = DD.add(s, 'W', 'D', 'H', '0805');
  const w2 = DD.add(s, 'W', 'D', 'H', '0807');
  const w3 = DD.add(s, 'W', 'D', 'H', '0705');
  const w4 = DD.add(s, 'W', 'D', 'H', '0906');
  DD.add(s, 'I', 'H', 'H', '0415');
  s.phase = 3;
  assert.equal(DD.defense(s, i), 4);
  assert.equal(DD.odds(6, 4), 2);
  DD.fire(s, [w1, w2], i);
  assert.equal(i.disrupted, true);
  assert.throws(() => DD.fire(s, [w1], i), /Choose attackers/);
  DD.fire(s, [w3, w4], i);
  assert.equal(s.units.includes(i), false);
  assert.equal(s.advance.hex, '0806');
  DD.advance(s, w3);
  DD.build(s, '0806');
  assert.equal(DD.covered(s, w4), true);
});

test('reinforcement allowance survives Demon movement and is spent by Human units', () => {
  const s = battle('counter', { reinforcements: true });
  s.side = 'H'; s.phase = 3; s.turn = 9;
  DD.add(s, 'I', 'H', 'H', '0415');
  DD.add(s, 'W', 'D', 'D', '0708');
  DD.endPhase(s);
  for (let i = 0; i < 5; i++) DD.endPhase(s);
  assert.equal(s.turn, 10);
  assert.equal(s.side, 'H');
  assert.equal(s.phase, 1);
  assert.equal(s.reinforce, 10);
  DD.recruit(s, 'T', '0011');
  assert.equal(s.reinforce, 4);
  assert.equal(DD.moves(s, DD.at(s, 'H', '0011')[0]).size, 0);
  DD.endPhase(s);
  assert.equal(s.reinforce, 0);
});

test('empty projection and fire phases skip without losing recovery or pop-back', () => {
  const s = battle();
  const warrior = DD.add(s, 'W', 'D', 'H', '1205', { disrupted: true });
  DD.add(s, 'I', 'H', 'H', '0415');
  assert.equal(DD.skipEmptyPhases(s), true);
  assert.equal(s.phase, 1);
  DD.endPhase(s);
  assert.equal(DD.skipEmptyPhases(s), true);
  assert.equal(s.phase, 1);
  assert.equal(s.side, 'H');
  assert.equal(warrior.disrupted, false);
  assert.equal(warrior.world, 'D');
});

test('empty phases preview paired pop-back before changing worlds or handing off', () => {
  const s = battle();
  s.phase = 2;
  const warrior = DD.add(s, 'W', 'D', 'H', '1205');
  const breeder = DD.add(s, 'B', 'D', 'H', '1205');
  DD.add(s, 'I', 'H', 'H', '0415');
  const sequence = DD.emptyPhaseActions(s);
  const { value: action } = sequence.next();
  assert.ok(action.units.includes(warrior) && action.units.includes(breeder));
  assert.equal(warrior.world, 'H');
  assert.equal(s.side, 'D');
  action.run();
  assert.equal(warrior.world, 'D');
  assert.equal(breeder.hex, warrior.hex);
  assert.equal(sequence.next().done, true);
  assert.equal(s.side, 'H');
  assert.equal(s.phase, 1);
});

test('special attacks and pending advances keep otherwise empty fire phases open', () => {
  const s = battle('counter', { nuclear: true });
  s.phase = 2;
  const thumper = DD.add(s, 'T', 'H', 'H', '0415');
  DD.add(s, 'W', 'D', 'D', '1205');
  assert.equal(DD.skipEmptyPhases(s), false);
  thumper.nuke = true;
  s.advance = { units: [thumper], hex: '0313' };
  assert.equal(DD.skipEmptyPhases(s), false);
  s.advance = null;
  assert.equal(DD.skipEmptyPhases(s), true);
  assert.equal(s.phase, 1);
});

test('computer previews the acting units before resolving a combined attack', () => {
  const s = battle();
  s.phase = 3;
  const w1 = DD.add(s, 'W', 'D', 'H', '0805');
  const w2 = DD.add(s, 'W', 'D', 'H', '0807');
  const defender = DD.add(s, 'I', 'H', 'H', '0806');
  DD.add(s, 'I', 'H', 'H', '0415');
  const sequence = Commander.actions(s);
  const { value: attack } = sequence.next();
  assert.equal(attack.units.length, 2);
  assert.ok(attack.units.includes(w1) && attack.units.includes(w2));
  assert.ok(s.units.includes(defender));
  assert.equal(s.done.size, 0);
  attack.run();
  assert.equal(s.units.includes(defender), false);
  assert.equal(s.phase, 3);
  assert.equal(sequence.next().done, true);
  assert.equal(s.side, 'H');
});

test('computer takes legal turns in all scenarios and Invasion resolves on schedule', () => {
  for (const scenario of Object.keys(DD.scenarios)) {
    const s = DD.create(scenario, 'H', { nuclear: true }, () => 1);
    for (let i = 0; i < 4; i++) Commander.step(s);
    for (let i = 0; i < (scenario === 'invasion' ? 40 : 8) && !s.winner; i++) Commander.step(s);
    assert.ok(s.log.length > 1);
    assert.ok(s.units.every(u => DD.hexes.has(u.hex)));
    if (scenario === 'invasion') assert.ok(s.winner);
  }
});
