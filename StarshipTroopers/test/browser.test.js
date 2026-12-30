const test = require('node:test');
const assert = require('node:assert/strict');
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');
const E = require('../src/engine.js');
const AI = require('../src/ai.js');

const gameUrl = pathToFileURL(path.join(__dirname, '..', 'index.html')).href;
let browser;
test.before(async () => { browser = await chromium.launch({ headless: true }); });
test.after(async () => { if (browser) await browser.close(); });

async function dropSquadA(page) {
  const squad = page.locator('.squad-drop-tabs button');
  assert.deepEqual(await squad.allTextContents(), ['Squad A']);
  assert.equal(await squad.isEnabled(), true);
  await page.locator('#board polygon[aria-label^="Hex 6, 13,"]').click();
  assert.equal(await page.locator('.drop-arrow.primary').textContent(), '→');
  assert.equal(await page.locator('#board polygon.drop-line').count(), 9);
  assert.ok(await page.locator('#board polygon.drop-drift').count() > 0);
  await page.getByRole('button', { name: 'Drop section' }).click();
  assert.equal(await page.locator('#error').isVisible(), false, await page.locator('#error').textContent());
  assert.equal(await squad.isDisabled(), true);
  assert.equal(await page.locator('#force-panel-content .unit-button.status-moved').count(), 9);
  assert.doesNotMatch(await page.locator('#panel').textContent(), /unplaced/);
}

for (const mode of ['hotseat', 'pve-terran', 'pve-humanoid']) {
  test(`offline ${mode} can finish a complete game`, { timeout: 120000 }, async () => {
    const context = await browser.newContext({ offline: true, acceptDownloads: true });
    const page = await context.newPage();
    const errors = [], requests = [];
    page.on('pageerror', error => errors.push(error.message));
    page.on('request', request => { if (/^https?:/.test(request.url())) requests.push(request.url()); });
    await page.goto(gameUrl);
    await page.locator(`#${mode}`).click();
    const phases = new Set();
    for (let steps = 0; steps < 80; steps++) {
      if (await page.locator('#handoff').isVisible()) await page.locator('#continue').click();
      await page.waitForFunction(() => {
        const status = document.getElementById('status').textContent;
        const error = document.getElementById('panel').textContent;
        return status.includes('victory') || error.includes('Computer turn failed') ||
          !document.getElementById('next-phase').disabled;
      }, null, { timeout: 20000 });
      assert.equal(await page.locator('#panel').textContent().then(s => s.includes('Computer turn failed')), false);
      const status = await page.locator('#status').textContent();
      if (status.includes('victory')) break;
      phases.add(status);
      if (status.includes('setup')) {
        await page.getByRole('button', { name: 'Use suggested setup' }).click();
        assert.match(await page.locator('#panel').textContent(), /0 counters remaining/);
      }
      if (status === 'Turn 1 / 12 · Terran movement') {
        await dropSquadA(page);
        if (mode === 'hotseat') {
          const downloadPromise = page.waitForEvent('download');
          await page.locator('#save').click();
          const download = await downloadPromise;
          await page.locator('#load-game').setInputFiles(await download.path());
          await page.locator('#continue').click();
          assert.equal(await page.locator('.squad-drop-tabs button').isDisabled(), true);
          assert.equal(await page.locator('#force-panel-content .unit-button.status-moved').count(), 9);
        }
      }
      await page.locator('#next-phase').click();
      assert.equal(await page.locator('#error').isVisible(), false, await page.locator('#error').textContent());
      if (mode === 'hotseat' && status === 'Turn 1 / 12 · Terran movement') {
        assert.equal(await page.locator('#status').textContent(), 'Turn 1 / 12 · Humanoid movement');
      }
    }
    if (mode !== 'pve-terran') assert.ok(phases.has('Turn 1 / 12 · Humanoid ranged'));
    if (mode !== 'pve-humanoid') assert.ok(phases.has('Turn 2 / 12 · Terran ranged'));
    assert.match(await page.locator('#status').textContent(), /victory/);
    assert.match(await page.locator('#panel').textContent(), /Winner:/);
    assert.match(await page.locator('#panel').textContent(), /Terran: .* points/);
    assert.deepEqual(errors, []);
    assert.deepEqual(requests, []);
    await context.close();
  });
}

test('a human can resolve an attack on a concealed strongpoint', { timeout: 30000 }, async () => {
  const state = E.newGame('hotseat', 'terran');
  for (const action of AI.setup(E.playerView(state, 'humanoid'))) {
    if (action.type === 'place') E.setupPlace(state, action.id, action.q, action.r);
    else E.shelter(state, action.id, true);
  }
  E.finishSetup(state);
  state.turn = 2;
  const defender = state.units.find(u => u.sheltered);
  for (const u of state.units.filter(u => u.type === 'marauder').slice(0, 3)) {
    u.q = defender.q; u.r = defender.r;
  }
  state.phase = 'combat';
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'combat.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  await page.locator(`#board polygon[aria-label^="Hex ${defender.q + 1}, ${defender.r + 1},"]`).click();
  assert.match(await page.locator('#panel').textContent(), /Strongpoint garrison \(2 counters\)/);
  await page.locator('#panel .unit-button').filter({ hasText: 'Protected counter' }).first().click();
  assert.match(await page.locator('#unit-details').textContent(), /values concealed/);
  assert.doesNotMatch(await page.locator('#unit-details').textContent(), /Warrior|Attack 2/);
  assert.equal(await page.getByRole('button', { name: 'Roll and attack' }).isEnabled(), true);
  const attackers = page.locator('#panel label').filter({ hasText: 'attack 4' });
  assert.equal(await attackers.locator('input:checked').count(), 3);
  assert.equal(await page.locator('#panel label').filter({ hasText: 'Strongpoint garrison' }).locator('input').isChecked(), true);
  assert.match(await page.locator('#combat-preview').textContent(), /Attack 12 · Defense 9 · Odds 1:1/);
  assert.match(await page.locator('#combat-preview').textContent(), /Miss: 3\/6 \(50.0%\)/);
  assert.equal(await page.locator('#combat-preview td').count(), 12);
  assert.match(await page.locator('#log').textContent(), /No combat yet/);
  await attackers.first().locator('input').uncheck();
  assert.match(await page.locator('#combat-preview').textContent(), /Attack 8 · Defense 9 · Odds 1:2/);
  await attackers.first().locator('input').check();
  const garrison = page.locator('#panel label').filter({ hasText: 'Strongpoint garrison' }).locator('input');
  await garrison.uncheck();
  assert.match(await page.locator('#combat-preview').textContent(), /No preview/);
  assert.equal(await page.getByRole('button', { name: 'Roll and attack' }).isDisabled(), true);
  await garrison.check();
  await page.getByRole('button', { name: 'Roll and attack' }).click();
  assert.equal(await page.locator('#error').isVisible(), false);
  assert.match(await page.locator('#combat-result').textContent(), /Terran attack .*12:9.*result/);
  assert.match(await page.locator('#log').textContent(), /Terran attack .*12:9/);
  await context.close();
});

test('Scenario Three enables drops and ranged units', { timeout: 30000 }, async () => {
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#scenario-select').selectOption('three');
  await page.locator('#hotseat').click();
  await page.getByRole('button', { name: 'Use suggested setup' }).click();
  await page.locator('#next-phase').click();
  await page.locator('#continue').click();
  assert.match(await page.locator('#status').textContent(), /Terran movement/);
  assert.match(await page.locator('#panel').textContent(), /Squad A/);
  for (const squad of 'ABCDEF') {
    await page.locator('.squad-tab').filter({ hasText: `${squad} ` }).click();
    const cards = await page.locator('#force-panel-content .unit-button').allTextContents();
    assert.deepEqual(cards.map(card => card.split(' · ')[0]), [
      `Command ${squad}1`, `Scout ${squad}2`, ...[3, 4, 5, 6, 7, 8, 9].map(n => `Marauder ${squad}${n}`),
    ]);
    assert.deepEqual(cards.map(card => card.match(/\b(?:NUC|DAR|DAP|HE)\b/g) || []),
      [[], [], ['HE'], ['HE'], ['DAR'], ['DAP'], ['DAP'], [], []]);
  }
  assert.equal(await page.locator('#panel .drop-directions button').count(), 6);
  await page.locator('#board polygon[aria-label^="Hex 6, 13,"]').click();
  await page.locator('#panel .drop-arrow').first().click();
  assert.ok(await page.locator('#board polygon.drop-drift').count() > 0);
  await context.close();
});

test('ranged combat excludes off-board weapons and blocked shots without exposing concealed targets', async () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  Object.assign(state.units.find(u => u.equipment.includes('HE')), { q: 6, r: 6 });
  Object.assign(state.units.find(u => u.type === 'warrior'), { q: 7, r: 6 });
  Object.assign(state.units.find(u => u.type === 'worker'), { q: 6, r: 3 });
  state.side = 'terran'; state.phase = 'ranged';
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'ranged.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  await expectText(page, '#panel', 'Marauder A3 · 7,7 · range 6 · attack 9');
  await page.locator('#panel input[type=checkbox]').check();
  assert.deepEqual(await page.locator('.ranged-hex strong').allTextContents(), ['Hex 8, 7']);
  await expectText(page, '.ranged-hex', 'Concealed counter · DFN ?');
  await page.locator('#board polygon[aria-label^="Hex 7, 4,"]').click();
  await expectText(page, '#hex-inspector', 'Line of sight blocked');
  assert.equal(await page.locator('#roll-ranged').isDisabled(), true);
  await page.locator('#board polygon[aria-label^="Hex 8, 7,"]').click();
  await expectText(page, '#ranged-preview', 'Attack 9 · Defense and odds concealed');
  assert.equal(await page.locator('#ranged-preview table').count(), 0);
  assert.equal(await page.locator('#roll-ranged').isEnabled(), true);
  for (const selector of ['#panel', '#hex-inspector']) {
    assert.doesNotMatch(await page.locator(selector).textContent(), /Warrior|Worker|undefined/);
  }
  await context.close();
});

test('ranged actor stays pinned through hover, inspection and hotseat handoff', { timeout: 30000 }, async () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  Object.assign(state.units.find(u => u.equipment.includes('HE')), { q: 6, r: 6 });
  Object.assign(state.units.find(u => u.type === 'warrior'), { q: 7, r: 6, concealed: false });
  state.side = 'terran'; state.phase = 'ranged';
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'pending.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  await page.locator('#panel input[type=checkbox]').check();
  assert.equal(await page.locator('#panel input[type=checkbox]:checked').count(), 1);
  assert.equal(await page.locator('#panel .ranged-shooter').count(), 1);
  assert.equal(await page.locator('#board .ranged-shooter-origin').count(), 1);
  assert.equal(await page.locator('#board .ranged-shooter-counter').count(), 1);
  assert.equal(await page.locator('#board .ranged-shooter-counter').getAttribute('aria-label'), 'Selected ranged shooter: 1');
  await page.locator('#board polygon[aria-label^="Hex 7, 4,"]').hover();
  assert.match(await page.locator('#hex-inspector').textContent(), /Hex 7, 4/);
  assert.equal(await page.locator('#panel input[type=checkbox]:checked').count(), 1);
  await page.locator('#board polygon[aria-label^="Hex 7, 4,"]').click();
  assert.equal(await page.locator('#panel input[type=checkbox]:checked').count(), 1);
  await page.locator('#next-phase').click();
  assert.equal(await page.locator('#board .ranged-shooter-origin').count(), 0);
  assert.equal(await page.locator('#board .ranged-shooter-counter').count(), 0);
  assert.equal(await page.locator('#panel input[type=checkbox]:checked').count(), 0);
  await page.locator('#next-phase').click();
  assert.equal(await page.locator('#handoff').isVisible(), true);
  await page.locator('#continue').click();
  assert.equal(await page.locator('#panel input[type=checkbox]:checked').count(), 0);
  await context.close();
});

test('ranged shooter highlights combine multiple selections and clear on target or selection reset', { timeout: 30000 }, async () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  for (const u of state.units) u.equipment = u.equipment.filter(item => !['NUC', 'HE'].includes(item));
  const shooters = state.units.filter(u => u.type === 'marauder').slice(0, 3);
  shooters.forEach(u => u.equipment.push('HE'));
  Object.assign(shooters[0], { q: 6, r: 6 });
  Object.assign(shooters[1], { q: 6, r: 6 });
  Object.assign(shooters[2], { q: 6, r: 5 });
  const damagedShooter = state.units.filter(u => u.type === 'marauder')[3];
  damagedShooter.equipment.push('HE');
  Object.assign(damagedShooter, { q: 5, r: 5, damage: 'wounded' });
  const warriors = state.units.filter(u => u.type === 'warrior').slice(0, 2);
  Object.assign(warriors[0], { q: 7, r: 6, concealed: false });
  Object.assign(warriors[1], { q: 5, r: 6, concealed: false });
  state.side = 'terran'; state.phase = 'ranged';
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'shooters.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();

  const choices = page.locator('#panel input[type=checkbox]');
  assert.equal(await choices.count(), 3);
  const firstOrigin = page.locator('#panel label.check-row').filter({ hasText: '· 7,7 ·' }).locator('input').first();
  const secondOrigin = page.locator('#panel label.check-row').filter({ hasText: '· 7,6 ·' }).locator('input').first();
  const thirdOrigin = page.locator('#panel label.check-row').filter({ hasText: '· 7,7 ·' }).locator('input').nth(1);
  await firstOrigin.check();
  await secondOrigin.check();
  assert.equal(await page.locator('#panel .ranged-shooter').count(), 2);
  assert.equal(await page.locator('#board .ranged-shooter-origin').count(), 2);
  assert.equal(await page.locator('#board .ranged-shooter-counter').count(), 2);
  assert.deepEqual(
    await page.locator('#board .ranged-shooter-counter').evaluateAll(nodes =>
      nodes.map(node => node.getAttribute('aria-label')).sort()),
    ['Selected ranged shooter: 1', 'Selected ranged shooter: 1']);

  await thirdOrigin.check();
  assert.equal(await page.locator('#panel .ranged-shooter').count(), 3);
  assert.equal(await page.locator('#board .ranged-shooter-origin').count(), 2);
  assert.equal(await page.locator('#board .ranged-shooter-counter').count(), 2);
  assert.deepEqual(
    await page.locator('#board .ranged-shooter-counter').evaluateAll(nodes =>
      nodes.map(node => node.getAttribute('aria-label')).sort()),
    ['Selected ranged shooter: 1', 'Selected ranged shooters: 2']);
  const damagedHex = page.locator('#board polygon[aria-label^="Hex 6, 6,"]');
  assert.equal(await damagedHex.evaluate(node => node.classList.contains('ranged-shooter-origin')), false);
  assert.equal(await page.locator('#board rect.damage-counter').count(), 1);

  const targets = page.locator('.ranged-hex input[type=radio]');
  assert.ok(await targets.count() > 0);
  await targets.first().check();
  assert.equal(await page.locator('#board .ranged-selected').count(), 1);
  if (await targets.count() > 1) {
    await targets.nth(1).check();
    const selectedHexes = await page.locator('#board .ranged-selected').evaluateAll(nodes =>
      nodes.map(node => node.getAttribute('aria-label')));
    assert.equal(selectedHexes.length, 1);
  }

  await firstOrigin.uncheck();
  await secondOrigin.uncheck();
  await thirdOrigin.uncheck();
  assert.equal(await page.locator('#panel .ranged-shooter').count(), 0);
  assert.equal(await page.locator('#board .ranged-shooter-origin').count(), 0);
  assert.equal(await page.locator('#board .ranged-shooter-counter').count(), 0);
  assert.equal(await page.locator('#board .ranged-selected').count(), 0);

  await firstOrigin.check();
  await secondOrigin.check();
  await thirdOrigin.check();
  await page.locator('.ranged-hex input[type=radio]').first().check();
  await page.getByRole('button', { name: 'Roll ranged attack' }).click();
  assert.equal(await page.locator('#panel .ranged-shooter').count(), 0);
  assert.equal(await page.locator('#board .ranged-shooter-origin').count(), 0);
  assert.equal(await page.locator('#board .ranged-shooter-counter').count(), 0);
  assert.equal(await page.locator('#board .ranged-selected').count(), 0);
  await context.close();
});

test('surface zoom, overlays and compatible group movement preview stay explicit', { timeout: 30000 }, async () => {
  const state = E.newGame('hotseat', 'terran', 'one');
  state.side = 'terran'; state.phase = 'movement'; state.turn = 2;
  const marauders = state.units.filter(u => u.type === 'marauder').slice(0, 3);
  for (const u of marauders) Object.assign(u, { q: 5, r: 5 });
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'group.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();

  const board = page.locator('#board');
  const fit = await board.getAttribute('viewBox');
  await page.getByRole('button', { name: 'Zoom in' }).click();
  assert.notEqual(await board.getAttribute('viewBox'), fit);
  await page.getByRole('button', { name: 'Return to previous view' }).click();
  assert.equal(await board.getAttribute('viewBox'), fit);
  await page.locator('#overlay-objectives').check();
  assert.equal(await board.getAttribute('data-objectives-overlay'), 'on');
  await page.locator('#overlay-squads').check();
  assert.equal(await board.getAttribute('data-squads-overlay'), 'on');

  await page.locator('#board polygon[aria-label^="Hex 6, 6,"]').click();
  assert.match(await page.locator('#panel').textContent(), /Compatible group preview/);
  const groupChecks = page.locator('#panel label.check-row input');
  await groupChecks.nth(0).check();
  await groupChecks.nth(1).check();
  await groupChecks.nth(2).check();
  assert.match(await page.locator('#panel').textContent(), /Common destinations/);
  await page.getByRole('button', { name: 'Hex 6, 5', exact: true }).click();
  assert.match(await page.locator('#panel').textContent(), /Individual move sequence/);
  await page.getByRole('button', { name: 'Move group in sequence' }).click();
  assert.equal(await page.locator('#error').isVisible(), false, await page.locator('#error').textContent());
  await context.close();
});

test('hex hover and selection show terrain, contents and pictograms', { timeout: 30000 }, async () => {
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#hotseat').click();
  const city = page.locator('#board polygon[aria-label^="Hex 7, 4,"]');
  await city.hover();
  await expectText(page, '#hex-inspector', 'Hex 7, 4');
  await expectText(page, '#hex-inspector', 'city');
  await expectText(page, '#hex-inspector', 'Terrans:');
  await expectText(page, '#hex-inspector', 'Humanoids:');
  await city.click();
  await expectText(page, '#hex-inspector', 'Hex 7, 4');
  assert.equal(await page.locator('#board .hex-label').count(), 0);
  assert.ok(await page.locator('#board .terrain-detail.city-building').count() >= 3);
  assert.equal(await page.locator('#hex-inspector').evaluate(node => getComputedStyle(node).height), '180px');
  const rough = page.locator('#board polygon[aria-label^="Hex 2, 4,"]');
  await rough.hover();
  await expectText(page, '#hex-inspector', 'Rough: movement cost 6');
  assert.ok(await page.locator('#board .terrain-detail.rock').count() >= 2);
  await context.close();
});

test('hex hover fits mixed stacks without individual details or scrolling', async () => {
  const state = E.newGame('hotseat', 'terran', 'one');
  state.side = 'terran'; state.phase = 'movement'; state.turn = 2;
  for (const [type, count] of Object.entries({ marauder: 3, worker: 2, power: 1, warrior: 1 })) {
    for (const u of state.units.filter(u => u.type === type).slice(0, count)) {
      Object.assign(u, { q: 5, r: 5, concealed: type === 'warrior', stunned: true });
    }
  }
  const page = await browser.newPage({ offline: true, viewport: { width: 1366, height: 768 } });
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'stack.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  await page.locator('#board polygon[aria-label^="Hex 6, 6,"]').hover();
  const inspector = page.locator('#hex-inspector');
  const summary = await inspector.innerText();
  assert.match(summary, /Terrans: 3 Marauders/);
  assert.match(summary, /2 Workers/);
  assert.match(summary, /1 Installation/);
  assert.match(summary, /1 Concealed counter/);
  assert.doesNotMatch(summary, /Warrior|Stunned|A3|#/i);
  assert.equal(summary.match(/6, ?6/g).length, 1);
  assert.ok(await inspector.evaluate(el => el.scrollHeight <= el.clientHeight && el.scrollWidth <= el.clientWidth));
  await page.locator('#board polygon[aria-label^="Hex 6, 6,"]').click();
  await inspector.hover();
  assert.equal(await inspector.locator('button').count(), 3);
  await page.close();
});

async function expectText(page, selector, expected) {
  await page.waitForFunction(({ selector, expected }) => document.querySelector(selector)?.textContent.includes(expected), { selector, expected });
}

test('invalid saved games are rejected without starting a game', { timeout: 30000 }, async () => {
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  const dialogPromise = page.waitForEvent('dialog');
  await page.locator('#load-start').setInputFiles({
    name: 'bad.json', mimeType: 'application/json', buffer: Buffer.from('{"version":1}'),
  });
  const dialog = await dialogPromise;
  assert.match(dialog.message(), /not a valid Scenario One save/);
  await dialog.accept();
  assert.equal(await page.locator('#welcome').isVisible(), true);
  await context.close();
});

test('suggested deployment replaces a conflicting partial setup', { timeout: 30000 }, async () => {
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#hotseat').click();
  await page.locator('#force-panel-content .unit-button').filter({ hasText: 'Power source' }).first().click();
  await page.locator('#board polygon[aria-label^="Hex 6, 4,"]').click();
  await page.getByRole('button', { name: 'Use suggested setup' }).click();
  assert.equal(await page.locator('#error').isVisible(), false);
  assert.match(await page.locator('#panel').textContent(), /0 counters remaining/);
  await context.close();
});

test('Terran unit list and map counters use the compact side-specific display', async () => {
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#pve-terran').click();
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Terran movement'));
  const terranNames = await page.locator('#force-panel-content .unit-button').allTextContents();
  assert.equal(await page.locator('.squad-tab').count(), 1);
  await expectText(page, '.squad-tab.active', 'A 9/9');
  assert.deepEqual(terranNames.map(card => card.split(' · ')[0]), [
    'Command A1', 'Scout A2', ...[3, 4, 5, 6, 7, 8, 9].map(n => `Marauder A${n}`),
  ]);
  assert.equal(await page.locator('.squad-drop-tabs button.primary').textContent(), 'Squad A');
  await context.close();
});

test('engagements exclude impossible odds but keep a legal target beside a strongpoint', async () => {
  const state = E.newGame('hotseat', 'terran');
  state.side = 'terran'; state.phase = 'combat'; state.turn = 2;
  const warriors = state.units.filter(u => u.type === 'warrior');
  const forts = state.units.filter(u => u.type === 'fort');
  for (const [i, type] of ['command', 'scout'].entries()) {
    for (const u of [state.units.find(v => v.type === type), forts[i], warriors[i]]) {
      Object.assign(u, { q: 5 + i, r: 5 });
    }
    warriors[i].sheltered = true;
  }
  Object.assign(state.units.find(u => u.type === 'marauder'), { q: 5, r: 5, attacked: true });
  Object.assign(warriors[2], { q: 6, r: 5, concealed: false });
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'odds.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  assert.equal(await page.locator('#board .combat-ready').count(), 1);
  await page.locator('#board polygon[aria-label^="Hex 6, 6,"]').click();
  assert.equal(await page.locator('#roll-attack').count(), 0);
  assert.doesNotMatch(await page.locator('#panel').textContent(), /Attack odds/);
  await expectText(page, '#unit-status-row', '1 remaining engagement');
  const next = page.getByRole('button', { name: 'Next engagement' });
  await next.click();
  await expectText(page, '#combat-preview', 'Attack 2 · Defense 3');
  await page.locator('#roll-attack').click();
  assert.equal(await page.locator('#board .combat-ready').count(), 0);
  assert.equal(await next.isDisabled(), true);
  await context.close();
});

test('close combat auto-selects only eligible attackers and the sole remaining target', async () => {
  const state = E.newGame('hotseat', 'terran');
  const warriors = state.units.filter(u => u.type === 'warrior').slice(0, 2);
  const marauders = state.units.filter(u => u.type === 'marauder').slice(0, 4);
  for (const u of [...warriors, ...marauders]) Object.assign(u, { q: 5, r: 5, concealed: false });
  warriors[0].defended = true;
  warriors[1].stunned = true;
  marauders[0].attacked = true;
  marauders[1].stunned = true;
  state.turn = 2;
  state.side = 'terran';
  state.phase = 'combat';
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'combat.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  await page.locator('#board polygon[aria-label^="Hex 6, 6,"]').click();
  assert.equal(await page.locator('#panel .check-row input:checked').count(), 3);
  assert.match(await page.locator('#combat-preview').textContent(), /Attack 8 · Defense 3/);
  assert.equal(await page.locator('#roll-attack').isEnabled(), true);
  await context.close();
});

test('eliminated units disappear from the hex immediately after combat', { timeout: 30000 }, async () => {
  const state = E.newGame('hotseat', 'terran');
  const warriors = state.units.filter(u => u.type === 'warrior').slice(0, 4);
  const marauders = state.units.filter(u => u.type === 'marauder').slice(0, 7);
  for (const u of [...warriors, ...marauders]) {
    u.q = 5; u.r = 5;
  }
  warriors.forEach(u => { u.concealed = false; });
  state.turn = 2;
  state.side = 'terran';
  state.phase = 'combat';
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.addInitScript(() => { Math.random = () => 0.999999; });
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'elimination.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  await page.locator('#board polygon[aria-label^="Hex 6, 6,"]').click();
  assert.equal(await page.locator('#panel .check-row input:checked').count(), 0);
  const attackers = page.locator('#panel label').filter({ hasText: 'attack 4' });
  for (let i = 0; i < await attackers.count(); i++) await attackers.nth(i).locator('input').check();
  const defenders = page.locator('#panel label').filter({ hasText: 'defense 3' });
  for (let i = 0; i < await defenders.count(); i++) await defenders.nth(i).locator('input').check();
  await page.getByRole('button', { name: 'Roll and attack' }).click();
  await expectText(page, '#hex-inspector', 'Humanoids: none');
  await context.close();
});

test('occupied movement destination keeps the selected unit and supports explicit undo', async () => {
  const state = E.newGame('hotseat', 'terran', 'one');
  for (const u of state.units) { u.squad = null; u.unitId = null; }
  const command = state.units.find(u => u.type === 'command');
  const scout = state.units.find(u => u.type === 'scout');
  const other = state.units.find(u => u.type === 'marauder');
  command.q = 6; command.r = 13;
  scout.q = 5; scout.r = 13;
  other.q = 0; other.r = 0;
  for (const u of state.units.filter(u => u.side === 'humanoid')) { u.q = 2; u.r = 5; u.concealed = false; }
  state.side = 'terran'; state.phase = 'movement'; state.turn = 2;
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'occupied.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  await page.locator('#force-panel-content .unit-button').filter({ hasText: 'Scout' }).first().click();
  await page.locator('#board polygon[aria-label^="Hex 1, 1,"]').click();
  await expectText(page, '#hex-inspector', 'Hex 1, 1');
  await expectText(page, '#unit-details', 'Scout A2');
  assert.equal(await page.locator('.unit-button.active').filter({ hasText: 'Scout' }).count(), 1);
  await page.locator('#board polygon[aria-label^="Hex 7, 14,"]').click();
  await expectText(page, '#unit-details', 'Scout A2');
  await expectText(page, '#unit-details', 'Position: 7, 14');
  await expectText(page, '.squad-tab.active', 'A 9/9');
  await page.locator('#undo-move').click();
  await expectText(page, '#unit-details', 'Position: 6, 14');
  await context.close();
});

test('movement selection follows the squad and reveals the unit without scrolling the map', async () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  state.side = 'terran'; state.phase = 'movement'; state.turn = 2;
  const terrans = state.units.filter(u => u.side === 'terran');
  for (const u of terrans) Object.assign(u, { q: 0, r: 0, moved: true });
  const first = terrans.find(u => u.squad === 'E' && u.unitId === 9);
  const next = terrans.find(u => u.squad === 'F' && u.unitId === 9);
  Object.assign(first, { q: 5, r: 5, moved: false });
  first.spent = E.TYPES[first.type].move * 2 - E.moveCost(first.type, first, { q: 6, r: 5 });
  Object.assign(next, { q: 9, r: 7, moved: false });
  const context = await browser.newContext({ offline: true, viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'squads.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  async function checkSelection(unit) {
    await expectText(page, '.squad-tab.active', unit.squad);
    await expectText(page, '#unit-details', `${unit.squad}${unit.unitId}`);
    assert.equal(await page.locator('.unit-button.active').getAttribute('data-unit-id'), unit.id);
    for (const selector of ['#unit-details', '.squad-tab.active', '.unit-button.active']) {
      const visible = await page.locator(selector).evaluate(el => {
        const rect = el.getBoundingClientRect();
        for (let parent = el.parentElement; parent; parent = parent.parentElement) {
          if (getComputedStyle(parent).overflowY !== 'auto') continue;
          const bounds = parent.getBoundingClientRect();
          if (rect.top < bounds.top - 1 || rect.bottom > bounds.bottom + 1) return false;
        }
        return true;
      });
      assert.ok(visible, `${selector} should be fully visible`);
    }
    assert.equal(await page.evaluate(() => window.scrollY), 0);
  }
  await page.locator('#board polygon[aria-label^="Hex 6, 6,"]').click();
  await checkSelection(first);
  await page.getByRole('button', { name: 'Next unit', exact: true }).first().click();
  await checkSelection(next);
  await page.locator('.squad-tab').filter({ hasText: /^A / }).click();
  await expectText(page, '.squad-tab.active', 'A ');
  await page.getByRole('button', { name: 'Previous unit', exact: true }).click();
  await checkSelection(first);
  await page.getByLabel('Auto-select next').check();
  await page.locator('#board polygon[aria-label^="Hex 7, 6,"]').click();
  await checkSelection(next);
  await context.close();
});

test('auto-select advances after a short move, skips unavailable units and wraps only at the end', async () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  state.side = 'terran'; state.phase = 'movement'; state.turn = 2;
  for (const u of state.units.filter(u => u.side === 'terran')) {
    Object.assign(u, { q: 5, r: 5, moved: !['A1', 'A2', 'A3', 'A4', 'B1'].includes(`${u.squad}${u.unitId}`) });
    if (u.squad === 'A' && Number(u.unitId) === 3) u.stunned = true;
  }
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'advance.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  await page.locator('.unit-button').filter({ hasText: 'Scout A2' }).click();
  await page.getByLabel('Auto-select next').check();
  for (const next of ['Marauder A4', 'Command B1', 'Command A1']) {
    await page.locator('#board polygon[aria-label^="Hex 7, 6,"]').click();
    await expectText(page, '.unit-button.active', next);
  }
  await expectText(page, '#unit-status-row', '1 ready');
  await page.locator('#board polygon[aria-label^="Hex 7, 6,"]').click();
  await expectText(page, '#unit-status-row', '0 ready');
  assert.equal(await page.locator('.unit-button.active').count(), 0);
  await context.close();
});

test('Hold position and S mark units moved and reduce squad and overall readiness', async () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  state.side = 'terran'; state.phase = 'movement'; state.turn = 2;
  for (const u of state.units.filter(u => u.side === 'terran')) {
    Object.assign(u, { q: Number(u.unitId), r: 5, moved: u.squad !== 'A' || u.unitId > 2 });
  }
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'hold.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  await page.locator('.unit-button').filter({ hasText: 'Command A1' }).click();
  await expectText(page, '#unit-status-row', '2 ready');
  await page.getByLabel('Auto-select next').check();
  await page.getByRole('button', { name: 'Hold position' }).click();
  await expectText(page, '#unit-status-row', '1 ready');
  await expectText(page, '.squad-tab.active', 'A 1/9');
  await expectText(page, '.unit-button.active', 'Scout A2');
  await page.keyboard.press('s');
  await expectText(page, '#unit-status-row', '0 ready');
  await expectText(page, '.squad-tab.active', 'A 0/9');
  assert.equal(await page.locator('.unit-button.status-moved').count(), 9);
  assert.equal(await page.locator('#board .legal').count(), 0);
  await context.close();
});

test('loading a cleared Scenario Three battlefield shows the victory instead of another turn', async () => {
  const state = E.newGame('pve', 'terran', 'three');
  state.phase = 'movement'; state.turn = 6; state.side = 'humanoid';
  for (const u of state.units) if (u.side === 'humanoid') u.alive = false;
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'cleared.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await expectText(page, '#status', 'Terran victory');
  await expectText(page, '#panel', 'All critical installations destroyed');
  assert.equal(await page.locator('#next-phase').isDisabled(), true);
  assert.doesNotMatch(await page.locator('#panel').textContent(), /points|tie favors/);
  await context.close();
});

test('computer resumes ranged fire with concealed Humanoid counters in the human view', async () => {
  const state = E.newGame('pve', 'terran', 'three');
  state.side = 'humanoid'; state.phase = 'ranged';
  Object.assign(state.units.find(u => u.type === 'heavyBeam'), { q: 6, r: 6, concealed: true });
  Object.assign(state.units.find(u => u.type === 'scout'), { q: 7, r: 6 });
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'computer.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.waitForFunction(() => document.querySelector('#status').textContent.includes('Terran movement') ||
    !document.querySelector('#error').hidden || document.querySelector('#panel').textContent.includes('Computer turn failed: '), null, { timeout: 5000 });
  assert.equal(await page.locator('#error').textContent(), '');
  assert.match(await page.locator('#status').textContent(), /Terran movement/);
  assert.match(await page.locator('#log').textContent(), /Humanoid ranged attack/);
  await context.close();
});

test('concealed garrison is one ranged target from the list or map', async () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  state.side = 'terran'; state.phase = 'ranged';
  for (const weapon of state.units.filter(u => u.squad === 'A' && u.equipment.includes('HE'))) {
    Object.assign(weapon, { q: 6, r: 6 });
  }
  for (const type of ['fort', 'worker', 'warrior']) {
    Object.assign(state.units.find(u => u.type === type), { q: 7, r: 6, sheltered: type !== 'fort' });
  }
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.addInitScript(() => { Math.random = () => 0.999999; });
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'garrison.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  await page.locator('#panel .check-row').filter({ hasText: 'Marauder A3' }).locator('input').check();
  const second = page.getByRole('checkbox', { name: /Marauder A4/ });
  const target = page.getByRole('radio', { name: /Strongpoint garrison \(2\)/ });
  assert.equal(await target.count(), 1);
  await target.check();
  await expectText(page, '#ranged-preview', 'Attack 9 · Defense 9 · Odds 1:1');
  await second.check();
  const highlighted = page.locator('#board .ranged-selected');
  assert.match(await highlighted.getAttribute('aria-label'), /^Hex 8, 7,/);
  assert.equal(await highlighted.evaluate(hex => getComputedStyle(hex).strokeDasharray), 'none');
  assert.match(await page.locator('#ranged-preview').textContent(), /Attack 18 · Defense 9 · Odds 2:1/);
  assert.deepEqual(await page.locator('#ranged-preview td').allTextContents(), [
    '1', 'Miss', '2', 'Miss', '3', 'Disrupted', '4', 'Disrupted', '5', 'Eliminated', '6', 'Eliminated',
  ]);
  await expectText(page, '#ranged-preview', 'Eliminated: 2/6 (33.3%)');
  await second.uncheck();
  await page.getByRole('checkbox', { name: /Marauder A3/ }).uncheck();
  assert.equal(await highlighted.count(), 0);
  assert.equal(await page.locator('#ranged-preview table').count(), 0);
  await page.getByRole('checkbox', { name: /Marauder A3/ }).check();
  await second.check();
  await page.locator('#board polygon[aria-label^="Hex 8, 7,"]').click();
  assert.equal(await target.isChecked(), true);
  assert.equal(await highlighted.count(), 1);
  assert.doesNotMatch(await page.locator('#panel').textContent(), /Warrior|Worker/);
  await page.locator('#roll-ranged').click();
  assert.equal(await highlighted.count(), 0);
  assert.equal(await page.locator('#panel input:checked, #ranged-preview table').count(), 0);
  await expectText(page, '#hex-inspector', 'Humanoids: none');
  await context.close();
});

test('ranged weapon stays pinned while list and map select one whole hex at a time', async () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  const weapon = state.units.find(u => u.equipment.includes('HE'));
  const enemies = state.units.filter(u => u.type === 'warrior').slice(0, 2);
  weapon.q = 6; weapon.r = 6;
  enemies[0].q = 7; enemies[0].r = 6; enemies[0].concealed = false;
  Object.assign(state.units.find(u => u.type === 'worker'), { q: 7, r: 6, concealed: false });
  enemies[1].q = 6; enemies[1].r = 7; enemies[1].concealed = false;
  state.side = 'terran'; state.phase = 'ranged';
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'pinned.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  const shooter = page.locator('#panel .check-row').filter({ hasText: 'Marauder A3' }).locator('input');
  const targets = page.getByRole('radio');
  await shooter.check();
  assert.equal(await targets.count(), 2);
  assert.equal(await page.locator('#board polygon.ranged-target[aria-label^="Hex 8, 7,"]').count(), 1);
  assert.equal(await page.locator('#panel input[type=checkbox]').count(), 1);
  const stack = page.locator('.ranged-hex').filter({ hasText: 'Hex 8, 7' });
  assert.match(await stack.textContent(), /Warrior \d+ · DFN 3/);
  assert.match(await stack.textContent(), /Worker \d+ · DFN 1/);
  await stack.getByRole('radio').check();
  assert.equal(await page.locator('#ranged-preview table').count(), 2);
  await expectText(page, '#ranged-preview', 'Attack 9 · Defense 3 · Odds 3:1');
  await expectText(page, '#ranged-preview', 'Attack 9 · Defense 1 · Odds 6:1+');
  assert.match(await page.locator('#board .ranged-selected').getAttribute('aria-label'), /^Hex 8, 7,/);
  await page.getByRole('radio', { name: /Hex 7, 8/ }).check();
  assert.equal(await stack.getByRole('radio').isChecked(), false);
  assert.equal(await page.locator('#ranged-preview table').count(), 1);
  assert.equal(await page.locator('#roll-ranged').isEnabled(), true);
  await shooter.uncheck();
  assert.equal(await targets.count(), 0);
  assert.equal(await page.locator('#board .ranged-target').count(), 0);
  await shooter.check();
  assert.equal(await page.locator('#roll-ranged').isDisabled(), true);
  await page.locator('#board polygon[aria-label^="Hex 8, 7,"]').click();
  assert.equal(await stack.getByRole('radio').isChecked(), true);
  assert.equal(await page.locator('#ranged-preview table').count(), 2);
  await page.locator('#board polygon[aria-label^="Hex 7, 8,"]').click();
  assert.equal(await stack.getByRole('radio').isChecked(), false);
  assert.equal(await page.getByRole('radio', { name: /Hex 7, 8/ }).isChecked(), true);
  assert.match(await page.locator('#board .ranged-selected').getAttribute('aria-label'), /^Hex 7, 8,/);
  assert.equal(await page.locator('#panel .check-row').filter({ hasText: 'Marauder A3' }).locator('input').isChecked(), true);
  await context.close();
});

test('Scenario One load ends in the precise no-threat scoring situation', async () => {
  const state = E.newGame('hotseat', 'terran');
  for (const u of state.units) {
    if (u.side === 'humanoid' && !['worker', 'fort', 'decoy'].includes(u.type)) u.alive = false;
  }
  state.side = 'terran';
  state.phase = 'combat';
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'scenario-one-no-threat.json', mimeType: 'application/json',
    buffer: Buffer.from(JSON.stringify(state)),
  });
  await expectText(page, '#status', 'Terran victory');
  await expectText(page, '#panel', 'Winner: Terran');
  await context.close();
});

test('Scenario One stunned fighter and surviving installation prevent early ending', async () => {
  for (const mode of ['stunned', 'installation']) {
    const state = E.newGame('hotseat', 'terran');
    for (const u of state.units) {
      if (u.side === 'humanoid' && u.type !== 'worker' && u.type !== 'fort' && u.type !== 'decoy') u.alive = false;
    }
    if (mode === 'stunned') {
      const warrior = state.units.find(u => u.type === 'warrior');
      warrior.alive = true;
      warrior.stunned = true;
    } else {
      state.units.find(u => u.type === 'power').alive = true;
    }
    state.side = 'terran';
    state.phase = 'combat';
    const context = await browser.newContext({ offline: true });
    const page = await context.newPage();
    await page.goto(gameUrl);
    await page.locator('#load-start').setInputFiles({
      name: `${mode}.json`, mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
    });
    await expectText(page, '#status', 'Turn 1 / 12 · Terran combat');
    await context.close();
  }
});

test('Scenario One last fighter and last installation can end through gameplay', async () => {
  const fighterState = E.newGame('hotseat', 'terran');
  for (const u of fighterState.units) {
    if (u.side === 'humanoid' && u.type !== 'worker' && u.type !== 'fort' && u.type !== 'decoy' && u.type !== 'warrior') u.alive = false;
  }
  const warriors = fighterState.units.filter(u => u.type === 'warrior');
  for (const u of warriors.slice(1)) u.alive = false;
  const warrior = warriors[0];
  warrior.concealed = false;
  const marauders = fighterState.units.filter(u => u.type === 'marauder').slice(0, 3);
  for (const u of [...marauders, warrior]) Object.assign(u, { q: 5, r: 5 });
  for (const u of fighterState.units.filter(u => E.INSTALLATIONS.includes(u.type))) u.alive = false;
  fighterState.side = 'terran';
  fighterState.phase = 'combat';
  const fighterContext = await browser.newContext({ offline: true });
  const fighterPage = await fighterContext.newPage();
  await fighterPage.goto(gameUrl);
  await fighterPage.locator('#load-start').setInputFiles({
    name: 'last-fighter.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(fighterState)),
  });
  await fighterPage.locator('#continue').click();
  await fighterPage.evaluate(() => { Math.random = () => 0.999; });
  await fighterPage.locator('#board polygon[aria-label^="Hex 6, 6,"]').click();
  assert.equal(await fighterPage.locator('#panel label').filter({ hasText: 'attack 4' }).locator('input').count(), 3);
  await fighterPage.locator('#panel label').filter({ hasText: 'Warrior' }).locator('input').check();
  await fighterPage.locator('#roll-attack').click();
  await expectText(fighterPage, '#status', 'victory');
  await fighterContext.close();

  const installationState = E.newGame('hotseat', 'terran');
  for (const u of installationState.units) {
    if (u.side === 'humanoid' && u.type !== 'worker' && u.type !== 'fort' && u.type !== 'decoy' && u.type !== 'power') u.alive = false;
  }
  const target = installationState.units.find(u => u.type === 'power');
  const scout = installationState.units.find(u => u.type === 'scout');
  Object.assign(target, { q: 5, r: 5 });
  Object.assign(scout, { q: 5, r: 5 });
  for (const u of installationState.units.filter(u => u.type === 'power' && u !== target)) u.alive = false;
  installationState.turnStart[scout.id] = { q: 5, r: 5 };
  installationState.side = 'terran';
  installationState.phase = 'combat';
  const installationContext = await browser.newContext({ offline: true });
  const installationPage = await installationContext.newPage();
  await installationPage.goto(gameUrl);
  await installationPage.locator('#load-start').setInputFiles({
    name: 'last-installation.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(installationState)),
  });
  await installationPage.locator('#continue').click();
  await installationPage.locator('#next-phase').click();
  await expectText(installationPage, '#status', 'Terran victory');
  await installationContext.close();
});

test('Scenario Three remains unaffected by the Scenario One early ending', async () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  for (const u of state.units) {
    if (u.side === 'humanoid' && u.type !== 'worker' && u.type !== 'fort' && u.type !== 'decoy' && !E.INSTALLATIONS.includes(u.type)) u.alive = false;
  }
  state.side = 'terran';
  state.phase = 'combat';
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'scenario-three.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  await expectText(page, '#status', 'Turn 1 / 12 · Terran combat');
  await context.close();
});

test('Humanoid mixed-hex fire warns about friendly units in the list and preview', async () => {
  const state = E.newGame('hotseat', 'terran', 'three');
  state.side = 'humanoid'; state.phase = 'ranged';
  Object.assign(state.units.find(u => u.type === 'heavyBeam'), { q: 6, r: 6 });
  for (const type of ['marauder', 'warrior']) {
    Object.assign(state.units.find(u => u.type === type), { q: 7, r: 6 });
  }
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#load-start').setInputFiles({
    name: 'friendly.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(state)),
  });
  await page.locator('#continue').click();
  await page.getByRole('checkbox', { name: /Heavy beam weapon/ }).check();
  await expectText(page, '.ranged-hex .friendly-fire', 'Friendly fire: Warrior');
  await page.getByRole('radio').check();
  await expectText(page, '#ranged-preview', 'Friendly fire: Warrior');
  await expectText(page, '#ranged-preview', 'Marauder A3');
  assert.equal(await page.locator('#ranged-preview table').count(), 2);
  await page.locator('#roll-ranged').click();
  await expectText(page, '#log', '(friendly)');
  await context.close();
});

test('inspecting another hex preserves an acting unit and pending ranged weapon', async () => {
  const rangedState = E.newGame('hotseat', 'terran', 'three');
  const heavy = rangedState.units.find(u => u.type === 'marauder' && u.equipment.includes('HE'));
  const rangedEnemy = rangedState.units.find(u => u.type === 'warrior');
  Object.assign(heavy, { q: 6, r: 6 });
  Object.assign(rangedEnemy, { q: 7, r: 6 });
  rangedState.side = 'terran';
  rangedState.phase = 'ranged';
  const rangedContext = await browser.newContext({ offline: true });
  const rangedPage = await rangedContext.newPage();
  await rangedPage.goto(gameUrl);
  await rangedPage.locator('#load-start').setInputFiles({
    name: 'ranged-inspection.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(rangedState)),
  });
  await rangedPage.locator('#continue').click();
  const weapon = rangedPage.locator('#panel .check-row').filter({ hasText: 'Marauder' }).first().locator('input');
  await weapon.check();
  const target = rangedPage.locator('.ranged-hex').filter({ hasText: 'Hex 8, 7' }).locator('input');
  await target.check();
  await rangedPage.locator('#board polygon[aria-label^="Hex 7, 4,"]').click();
  await expectText(rangedPage, '#hex-inspector', 'Hex 7, 4');
  assert.equal(await weapon.isChecked(), true);
  assert.equal(await target.isChecked(), true);
  assert.doesNotMatch(await rangedPage.locator('#hex-inspector').innerText(), /Warrior|Marauder|DFN [0-9]/);
  await rangedContext.close();
});

test('three-area responsive layout keeps the battlefield dominant', async () => {
  const context = await browser.newContext({ offline: true, viewport: { width: 1366, height: 768 } });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#pve-terran').click();
  await page.waitForFunction(() => document.getElementById('status').textContent.includes('Terran movement'));
  const areas = await page.evaluate(() => ['#force-panel', '#board', '#hex-inspector'].map(selector => {
    const rect = document.querySelector(selector).getBoundingClientRect();
    return { left: rect.left, width: rect.width };
  }));
  assert.ok(areas[0].left < areas[1].left && areas[1].left < areas[2].left);
  assert.ok(areas[1].width >= areas[0].width);
  await page.setViewportSize({ width: 800, height: 900 });
  assert.equal((await page.locator('.layout').evaluate(node => getComputedStyle(node).gridTemplateColumns)).trim().split(/\s+/).length, 1);
  await context.close();
});

for (const viewport of [{ width: 1366, height: 768 }, { width: 1920, height: 1080 }]) {
  test(`desktop fit at ${viewport.width}x${viewport.height}`, async () => {
    const context = await browser.newContext({ offline: true, viewport });
    const page = await context.newPage();
    await page.goto(gameUrl);
    await page.locator('#pve-terran').click();
    await page.waitForFunction(() => document.getElementById('status').textContent.includes('Terran movement'));
    const board = await page.locator('#board').boundingBox();
    assert.ok(board && board.width > 500 && board.height > 300);
    assert.ok(board.y >= 0 && board.y + board.height <= viewport.height);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth), false);
    await context.close();
  });
}

test('unit values and details explain counters, and the rules guide preserves the game', async () => {
  const context = await browser.newContext({ offline: true });
  const page = await context.newPage();
  await page.goto(gameUrl);
  await page.locator('#pve-terran').click();
  await page.waitForFunction(() => !document.getElementById('next-phase').disabled);
  const marauder = page.locator('#force-panel-content .unit-button').filter({ hasText: 'Marauder' }).first();
  assert.match(await marauder.textContent(), /ATK 4 · DFN 6 · MV 6/);
  await marauder.click();
  assert.match(await page.locator('#unit-details').textContent(), /ATK 4 · DFN 6 · MV 6/);
  assert.match(await page.locator('#unit-details').textContent(), /Movement remaining: 6/);
  const status = await page.locator('#status').textContent();
  await page.getByRole('button', { name: 'How to play' }).click();
  assert.equal(await page.locator('#rules-dialog').isVisible(), true);
  assert.match(await page.locator('#rules-dialog').textContent(), /T1 means one Terran counter/);
  await page.getByRole('button', { name: 'Close guide' }).click();
  assert.equal(await page.locator('#rules-dialog').isVisible(), false);
  assert.equal(await page.locator('#status').textContent(), status);
  await context.close();
});
