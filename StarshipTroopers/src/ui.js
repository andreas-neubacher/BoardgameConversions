(function () {
  'use strict';
  const E = globalThis.GameEngine, AI = globalThis.GameAI;
  const $ = id => document.getElementById(id);
  const svgNS = 'http://www.w3.org/2000/svg';
  let state = null, selected = null, selectedHex = null, inspectedHex = null, hoveredHex = null, handoff = false, thinking = false, aiError = '', epoch = 0;
  let dropStart = null, dropDirection = 0, dropSquad = null;
  let attackSelection = new Set(), defenseSelection = new Set(), activeSquad = 'A';
  let rangedHex = null;
  let boardView = null, previousBoardView = null;
  let groupSelection = new Set(), groupDestination = null;
  const rollDie = () => Math.floor(Math.random() * 6) + 1;
  let autoSelectNext = false;
  let revealMovementUnit = false;
  const sideName = side => side === 'terran' ? 'Terran' : 'Humanoid';
  const currentView = () => E.playerView(state, state.mode === 'pve' ? state.humanSide : state.side);
  const isComputerTurn = () => state.mode === 'pve' && state.side !== state.humanSide && state.phase !== 'finished';
  const name = u => u.hidden ? (u.sheltered ? 'Protected counter' : 'Concealed counter') : `${E.TYPES[u.type].label} ${u.squad ? unitLabel(u) : u.id.split('-')[1]}`;
  const position = u => u.q === null ? 'off board' : `${u.q + 1}, ${u.r + 1}`;
  const isMobile = u => !u.hidden && E.MOBILE.includes(u.type);
  function unitStatus(u) {
    if (u.stunned) return { icon: '⚡', label: 'Stunned', className: 'status-stunned' };
    if (u.damage === 'heavy') return { icon: '◆', label: 'Heavy', className: 'status-heavy' };
    if (u.damage === 'wounded') return { icon: '✚', label: 'Wounded', className: 'status-wounded' };
    if (u.damage === 'killed') return { icon: '×', label: 'Killed', className: 'status-killed' };
    if (u.moved) return { icon: '○', label: 'Moved', className: 'status-moved' };
    return { icon: '', label: 'Ready', className: 'status-ready' };
  }
  function basicValues(u) {
    if (u.hidden) return 'values concealed';
    const type = E.TYPES[u.type];
    const equipment = u.equipment?.length ? ` · EQ ${u.equipment.join('/')}` : '';
    if (E.COMBATANTS.includes(u.type)) return `ATK ${type.attack} · DFN ${type.defense} · MV ${type.move}${equipment}`;
    if (u.type === 'fort') return 'DFN 9 · capacity 4';
    if (E.INSTALLATIONS.includes(u.type)) return `objective · ${type.points} VP`;
    return `MV ${type.move}${equipment}`;
  }
  function unitDetails(panel, view) {
    const u = view.units.find(v => v.id === selected);
    if (!u) return;
    const details = text('section', '', 'unit-details');
    details.id = 'unit-details';
    details.append(text('h4', name(u)), text('p', basicValues(u)), text('p', `Position: ${position(u)}`));
    if (!u.hidden) {
      details.append(text('p', `Condition: ${u.damage || 'undamaged'}${u.stunned ? ', stunned/disrupted' : ''}${u.sheltered ? ', protected by strongpoint' : ''}`));
      if (isMobile(u)) details.append(text('p', `Movement remaining: ${E.TYPES[u.type].move - u.spent / 2}`));
      if (u.type === 'worker') details.append(text('p', 'Workers cannot initiate attacks. Eliminating a worker costs the Terran player 1 victory point.'));
      if (['heavy', 'wounded', 'killed'].includes(u.damage)) details.append(text('p', 'This unit cannot initiate close-combat attacks.'));
      else if (u.stunned) details.append(text('p', 'This unit cannot move or attack until its stun/disruption expires.'));
    } else details.append(text('p', 'Enemy identity and combat values are hidden by the rules.'));
    panel.append(details);
  }
  const text = (tag, value, className) => {
    const node = document.createElement(tag);
    node.textContent = value;
    if (className) node.className = className;
    return node;
  };
  function button(label, fn, className) {
    const node = text('button', label, className);
    node.type = 'button';
    node.addEventListener('click', fn);
    return node;
  }
  function showError(message) {
    $('error').textContent = message;
    $('error').hidden = !message;
  }
  function perform(fn) {
    try {
      showError('');
      fn();
      render();
      scheduleComputer();
    } catch (error) {
      showError(error instanceof Error ? error.message : String(error));
    }
  }
  function start(mode, side) {
    epoch++;
    const scenario = $('scenario-select')?.value || 'one';
    state = E.newGame(mode, side, scenario);
    selected = null; selectedHex = null; inspectedHex = null; hoveredHex = null; handoff = false; thinking = false; aiError = '';
    autoSelectNext = false;
    dropStart = null; dropDirection = 0; dropSquad = null;
    attackSelection.clear(); defenseSelection.clear(); rangedHex = null;
    groupSelection.clear(); groupDestination = null; boardView = null; previousBoardView = null;
    if ($('overlay-objectives')) $('overlay-objectives').checked = false;
    if ($('overlay-squads')) $('overlay-squads').checked = false;
    showError('');
    render();
    scheduleComputer();
  }
  function setHandoff(previous) {
    if (state.mode === 'hotseat' && state.phase !== 'finished' && state.side !== previous) handoff = true;
    selected = null; selectedHex = null; inspectedHex = null;
    hoveredHex = null;
    attackSelection.clear(); defenseSelection.clear(); rangedHex = null;
    groupSelection.clear(); groupDestination = null;
    if ($('overlay-objectives')) $('overlay-objectives').checked = false;
    if ($('overlay-squads')) $('overlay-squads').checked = false;
  }
  function nextPhase() {
    const previous = state.side;
    if (state.phase === 'setup') E.finishSetup(state);
    else if (state.phase === 'movement') E.finishMovement(state);
    else if (state.phase === 'ranged') E.finishRanged(state);
    else if (state.phase === 'combat') E.finishCombat(state);
    else return;
    setHandoff(previous);
  }
  function svg(tag, attributes) {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  }
  function center(q, r) { return { x: 32 + Math.sqrt(3) * 18 * (q + r / 2), y: 29 + 27 * r }; }
  function fitBoardView() {
    const board = $('board');
    if (!board) return;
    const last = center(E.WIDTH - 1, E.HEIGHT - 1);
    boardView = { x: 0, y: 0, width: last.x + 35, height: last.y + 35 };
    previousBoardView = null;
  }
  function saveBoardView() {
    if (!boardView) fitBoardView();
    previousBoardView = { ...boardView };
  }
  function setBoardView(view) {
    boardView = { ...view };
    $('board')?.setAttribute('viewBox', `${boardView.x} ${boardView.y} ${boardView.width} ${boardView.height}`);
  }
  function zoomBoard(factor, point) {
    if (!boardView) fitBoardView();
    saveBoardView();
    const board = $('board');
    const rect = board.getBoundingClientRect();
    const px = point ? point.x - rect.left : rect.width / 2;
    const py = point ? point.y - rect.top : rect.height / 2;
    const anchorX = boardView.x + (px / rect.width) * boardView.width;
    const anchorY = boardView.y + (py / rect.height) * boardView.height;
    const width = boardView.width * factor;
    const height = boardView.height * factor;
    const x = anchorX - (px / rect.width) * width;
    const y = anchorY - (py / rect.height) * height;
    setBoardView({ x, y, width, height });
  }
  function reachableSteps(view, u) {
    if (!u || view.phase !== 'movement' || E.isDropPhase(view) || u.side !== view.side || !isMobile(u) || u.stunned ||
        ['wounded', 'killed'].includes(u.damage) || u.moved) return new Map();
    const budget = E.TYPES[u.type].move * 2 - u.spent;
    const visited = new Map();
    const queue = [];
    if (u.q === null) {
      for (let q = 0; q < E.WIDTH; q++) {
        const destination = { q, r: E.HEIGHT - 1 };
        const cost = E.moveCost(u.type, null, destination);
        if (cost <= budget) {
          const path = [destination];
          visited.set(`${q},${E.HEIGHT - 1}`, { cost, path });
          queue.push({ ...destination, cost, path });
        }
      }
    } else {
      visited.set(`${u.q},${u.r}`, { cost: 0, path: [] });
      queue.push({ q: u.q, r: u.r, cost: 0, path: [] });
    }
    while (queue.length) {
      queue.sort((a, b) => a.cost - b.cost);
      const here = queue.shift();
      for (const [dq, dr] of E.DIRECTIONS) {
        const next = { q: here.q + dq, r: here.r + dr };
        if (next.q < 0 || next.q >= E.WIDTH || next.r < 0 || next.r >= E.HEIGHT) continue;
        const cost = here.cost + E.moveCost(u.type, { q: here.q, r: here.r }, next);
        if (cost > budget) continue;
        const key = `${next.q},${next.r}`;
        const path = [...here.path, next];
        const known = visited.get(key);
        if (known && known.cost <= cost) continue;
        visited.set(key, { cost, path });
        queue.push({ ...next, cost, path });
      }
    }
    return visited;
  }
  function legalSteps(view, u) {
    const reachable = reachableSteps(view, u);
    if (!u) return new Set();
    return new Set([...reachable.keys()].filter(key => u.q === null || key !== `${u.q},${u.r}`));
  }
  function terrainInfo(q, r) {
    const land = E.terrain(q, r);
    if (land === 'city') return 'City: movement cost 6 for Terrans, 1 for Humanoids; -1 die modifier for city attacks.';
    if (land === 'rough') return 'Rough: movement cost 6; -1 die modifier when Humanoids defend.';
    if (land === 'barren') return 'Barren: movement cost 2 for Terrans, 4 for Humanoids.';
    if (land === 'savanna') return 'Savanna: movement cost 2 for both sides.';
    return `${land}: no special terrain modifier.`;
  }
  function updateHexInspector(view, q, r) {
    const inspector = $('hex-inspector');
    if (!inspector) return;
    inspector.replaceChildren();
    inspector.append(text('h4', `Hex ${q + 1}, ${r + 1} · ${E.terrain(q, r)}${E.road(q, r) ? ' · Road' : ''}`));
    inspector.append(text('p', terrainInfo(q, r), 'muted small'));
    const items = view.units.filter(u => u.q === q && u.r === r);
    const terrans = items.filter(u => u.side === 'terran');
    const humanoids = items.filter(u => u.side === 'humanoid');
    const factionEntries = view.side === 'terran'
      ? [['Terrans', terrans], ['Humanoids', humanoids]]
      : [['Humanoids', humanoids], ['Terrans', terrans]];
    for (const [sideName, sideUnits] of factionEntries) {
      if (!hoveredHex && sideUnits[0]?.side === view.side) {
        inspector.append(text('p', `${sideName}:`));
        for (const u of sideUnits) {
          const rowButton = button(name(u),
            () => { selectUnit(u); render(); }, 'inspector-unit-button');
          rowButton.dataset.unitId = u.id;
          inspector.append(rowButton);
        }
        continue;
      }
      const groups = new Map();
      for (const u of sideUnits) {
        const key = u.hidden ? (u.sheltered ? 'Protected counter' : 'Concealed counter') : E.INSTALLATIONS.includes(u.type) ? 'Installation' : E.TYPES[u.type].label;
        groups.set(key, (groups.get(key) || 0) + 1);
      }
      const counts = [...groups].map(([label, count]) => `${count} ${label}${count === 1 ? '' : 's'}`);
      inspector.append(text('p', `${sideName}: ${counts.join(', ') || 'none'}`));
    }
    if (view.phase === 'movement' && !E.isDropPhase(view)) {
      const unit = view.units.find(u => u.id === selected);
      if (unit && !unit.hidden) {
        const reachable = reachableSteps(view, unit);
        const entry = reachable.get(`${q},${r}`);
        const remaining = (E.TYPES[unit.type].move * 2 - unit.spent) / 2;
        if (entry) inspector.append(text('p', `Cost ${entry.cost / 2} MP / ${remaining} MP left`, 'movement-preview'));
        else inspector.append(text('p', 'No legal movement route to this hex.', 'movement-preview muted small'));
      }
    }
    if (view.phase === 'ranged' && attackSelection.size) {
      const weapons = view.units.filter(u => attackSelection.has(u.id));
      if (weapons.length) {
        const targetItems = E.rangedTargets(view, []).filter(hex => hex.q === q && hex.r === r);
        if (!targetItems.length) inspector.append(text('p', 'No eligible target in this hex.', 'movement-preview muted small'));
        else {
          const explanations = weapons.map(weapon => {
            const spec = E.rangedWeaponStrength(weapon);
            const distance = E.distance(weapon, { q, r });
            if (!distance) return 'Cannot fire into own hex';
            if (distance > spec.range) return `Out of range (${distance}/${spec.range})`;
            if (E.lineBlocked(weapon, { q, r })) return 'Line of sight blocked';
            return null;
          });
          inspector.append(text('p', [...new Set(explanations.filter(Boolean))].join(' · ') || 'Ranged shot eligible', 'movement-preview'));
        }
      }
    }
  }
  function highlightHexUnits(q, r) {
    document.querySelectorAll('.unit-button[data-unit-id]').forEach(button => {
      const u = state && state.units.find(item => item.id === button.dataset.unitId);
      button.classList.toggle('hex-inspected', !!u && u.q === q && u.r === r);
    });
  }
  function onHex(q, r) {
    if (thinking || isComputerTurn() || handoff || state.phase === 'finished') return;
    perform(() => {
      inspectedHex = { q, r };
      if (state.phase === 'setup' && selected) E.setupPlace(state, selected, q, r);
      if (E.isDropPhase(state)) {
        selected = null;
        if (!dropSquad) return;
        dropStart = { q, r }; selectedHex = { q, r };
      } else if (state.phase === 'movement') {
        const ownHere = currentView().units.filter(u => u.side === state.side && u.q === q && u.r === r && isMobile(u));
        if (groupSelection.size) {
          const units = [...groupSelection].map(id => currentView().units.find(u => u.id === id)).filter(Boolean);
          const common = commonGroupDestinations(currentView(), units);
          if (!common.has(`${q},${r}`)) {
            throw new Error('That hex is not a common legal destination for every selected unit.');
          }
          groupDestination = { q, r };
        } else if (selected) {
          const u = currentView().units.find(item => item.id === selected);
          const reachable = reachableSteps(currentView(), u);
          const entry = reachable.get(`${q},${r}`);
          if (entry?.path.length) {
            for (const step of entry.path) E.move(state, selected, step.q, step.r);
            const movedUnit = state.units.find(v => v.id === selected);
            selectedHex = movedUnit?.q === null ? null : { q: movedUnit.q, r: movedUnit.r };
            if (autoSelectNext) completeMovement(movedUnit);
            else if (E.TYPES[movedUnit.type].move * 2 <= movedUnit.spent) movedUnit.moved = true;
          }
        } else if (ownHere.length) {
          selectMovementHex(ownHere);
        }
      } else if (state.phase === 'ranged') {
        const view = currentView();
        const here = view.units.filter(u => u.q === q && u.r === r);
        const weapons = view.units.filter(u => attackSelection.has(u.id));
        if (weapons.length && E.rangedTargets(view, weapons).some(hex => hex.q === q && hex.r === r)) {
          rangedHex = { q, r };
        } else {
          if (!weapons.length) {
            here.filter(u => E.canFire(u, view.side)).forEach(u => attackSelection.add(u.id));
          }
          if (rangedHex && view.units.some(u => attackSelection.has(u.id) && !E.inWeaponRange(u, rangedHex))) rangedHex = null;
        }
      } else if (state.phase === 'combat') {
        const view = currentView();
        const { attackers, defenders } = combatChoices(view.units.filter(u => u.q === q && u.r === r), view.side);
        if (attackers.length && defenders.length && (defenders.length === 1 || defenders.every(u => u.sheltered))) {
          attackSelection.clear(); defenseSelection.clear();
          attackers.forEach(u => attackSelection.add(u.id));
          defenders.forEach(u => defenseSelection.add(u.id));
        }
      }
    });
  }
  function combatChoices(items, side) {
    const attackers = items.filter(u => E.canCloseAttack(u, side));
    // All attackers against one target gives the best possible odds for that target.
    const strength = attackers.reduce((sum, u) => sum + E.TYPES[u.type].attack, 0);
    const defenders = items.filter(u => u.side !== side && !u.defended &&
      (u.sheltered || E.COMBATANTS.includes(u.type)) &&
      E.oddsColumn(strength, u.sheltered ? 9 : E.TYPES[u.type].defense) >= 0);
    return { attackers, defenders };
  }
  function renderBoard(view) {
    const board = $('board');
    board.replaceChildren();
    const last = center(E.WIDTH - 1, E.HEIGHT - 1);
    if (!boardView) fitBoardView();
    board.setAttribute('viewBox', `${boardView.x} ${boardView.y} ${boardView.width} ${boardView.height}`);
    const active = view.units.find(u => u.id === selected);
    const legal = legalSteps(view, active);
    const engagements = new Map();
    const drop = E.isDropPhase(view) && dropStart ? E.planMiDrop(view, dropStart, dropDirection) : null;
    const rangedWeapons = view.phase === 'ranged' ? view.units.filter(u => attackSelection.has(u.id)) : [];
    const rangedTargets = rangedWeapons.length ? E.rangedTargets(view, rangedWeapons) : [];
    const rangedKeys = new Set(rangedTargets.map(hex => `${hex.q},${hex.r}`));
    board.dataset.readyOverlay = $('overlay-ready')?.checked ? 'on' : 'off';
    board.dataset.objectivesOverlay = $('overlay-objectives')?.checked ? 'on' : 'off';
    board.dataset.squadsOverlay = $('overlay-squads')?.checked ? 'on' : 'off';
    board.dataset.damageOverlay = $('overlay-damage')?.checked ? 'on' : 'off';
    for (let r = 0; r < E.HEIGHT; r++) {
      for (let q = 0; q < E.WIDTH; q++) {
        const c = center(q, r);
        const points = Array.from({ length: 6 }, (_, i) => {
          const angle = Math.PI / 180 * (60 * i - 30);
          return `${c.x + 18 * Math.cos(angle)},${c.y + 18 * Math.sin(angle)}`;
        }).join(' ');
        const classes = ['hex', E.terrain(q, r)];
        const actingHex = selectedHex;
        if (actingHex && actingHex.q === q && actingHex.r === r) classes.push('selected');
        if (drop) {
          if (drop.launchLine.some(hex => hex.q === q && hex.r === r)) classes.push('drop-line');
          if (drop.driftArea.some(hex => hex.q === q && hex.r === r)) classes.push('drop-drift');
        }
        if (legal.has(`${q},${r}`)) classes.push('legal');
        const items = view.units.filter(u => u.q === q && u.r === r);
        if (view.phase === 'ranged') {
          const shooterCount = items.filter(u => u.side === view.side && attackSelection.has(u.id)).length;
          if (shooterCount) classes.push('ranged-shooter-origin');
        }
        if (rangedKeys.has(`${q},${r}`)) {
          classes.push('ranged-target');
          if (rangedHex?.q === q && rangedHex.r === r) classes.push('ranged-selected');
        }
        if (state.phase === 'combat') {
          const { attackers, defenders } = combatChoices(items, view.side);
          if (attackers.length && defenders.length) {
            classes.push('combat-ready');
            engagements.set(`${q},${r}`, { q, r, ready: attackers.length });
          }
        }
        const polygon = svg('polygon', { points, class: classes.join(' '), tabindex: '0',
          role: 'button', 'aria-label': `Hex ${q + 1}, ${r + 1}, ${E.terrain(q, r)}${E.road(q, r) ? ', road' : ''}` });
        polygon.addEventListener('click', () => onHex(q, r));
        polygon.addEventListener('mouseenter', () => { hoveredHex = { q, r }; updateHexInspector(view, q, r); highlightHexUnits(q, r); });
        polygon.addEventListener('mouseleave', () => { hoveredHex = null; if (inspectedHex) { updateHexInspector(view, inspectedHex.q, inspectedHex.r); highlightHexUnits(inspectedHex.q, inspectedHex.r); } else if (selectedHex) { updateHexInspector(view, selectedHex.q, selectedHex.r); highlightHexUnits(selectedHex.q, selectedHex.r); } else highlightHexUnits(-1, -1); });
        polygon.addEventListener('focus', () => { hoveredHex = { q, r }; updateHexInspector(view, q, r); highlightHexUnits(q, r); });
        polygon.addEventListener('blur', () => { hoveredHex = null; if (inspectedHex) { updateHexInspector(view, inspectedHex.q, inspectedHex.r); highlightHexUnits(inspectedHex.q, inspectedHex.r); } else if (selectedHex) { updateHexInspector(view, selectedHex.q, selectedHex.r); highlightHexUnits(selectedHex.q, selectedHex.r); } else highlightHexUnits(-1, -1); });
        polygon.addEventListener('keydown', event => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); onHex(q, r); } });
        board.append(polygon);
      }
    }
    for (let r = 0; r < E.HEIGHT; r++) for (let q = 0; q < E.WIDTH; q++) {
      if (!E.road(q, r)) continue;
      for (const [dq, dr] of [[0, 1], [1, 0]]) {
        const nq = q + dq, nr = r + dr;
        if (nq >= E.WIDTH || nr >= E.HEIGHT || !E.road(nq, nr)) continue;
        if (!((q === 6 && nq === 6) || (r === 7 && nr === 7))) continue;
        const a = center(q, r), b = center(nq, nr);
        board.append(svg('line', { x1: a.x, y1: a.y, x2: b.x, y2: b.y, class: 'road-line' }));
      }
    }
    for (let r = 0; r < E.HEIGHT; r++) for (let q = 0; q < E.WIDTH; q++) {
      const c = center(q, r);
      const land = E.terrain(q, r);
      if (land === 'city') {
        const g = svg('g', { class: 'terrain-detail' });
        const buildings = [
          { x: c.x - 10, y: c.y - 2, w: 5, h: 7 },
          { x: c.x - 4, y: c.y - 7, w: 6, h: 12 },
          { x: c.x + 3, y: c.y - 4, w: 5, h: 9 },
          { x: c.x + 9, y: c.y - 9, w: 4, h: 14 },
        ];
        for (const building of buildings) {
          g.append(svg('rect', { x: building.x, y: building.y, width: building.w, height: building.h, class: 'terrain-detail city-building' }));
          for (let windowRow = 0; windowRow < 2; windowRow++) {
            g.append(svg('rect', { x: building.x + 2, y: building.y + 2 + windowRow * 4, width: 1.5, height: 1.5, class: 'terrain-detail city-window' }));
            if (building.w >= 7) g.append(svg('rect', { x: building.x + building.w - 3.5, y: building.y + 2 + windowRow * 4, width: 1.5, height: 1.5, class: 'terrain-detail city-window' }));
          }
        }
        board.append(g);
      } else if (land === 'rough') {
        const g = svg('g', { class: 'terrain-detail' });
        g.append(svg('polygon', { points: `${c.x - 12},${c.y + 5} ${c.x - 6},${c.y - 8} ${c.x},${c.y + 5}`, class: 'terrain-detail rock' }));
        g.append(svg('polygon', { points: `${c.x + 1},${c.y + 6} ${c.x + 8},${c.y - 5} ${c.x + 13},${c.y + 6}`, class: 'terrain-detail rock' }));
        board.append(g);
      }
    }
    if ($('overlay-objectives')?.checked) {
      for (const u of view.units.filter(unit => unit.alive && E.INSTALLATIONS.includes(unit.type) && unit.q !== null)) {
        const c = center(u.q, u.r);
        const marker = svg('text', { x: c.x, y: c.y - 14, class: 'objective-marker', 'aria-label': 'Objective' });
        marker.textContent = '◆';
        board.append(marker);
      }
    }
    for (let r = 0; r < E.HEIGHT; r++) for (let q = 0; q < E.WIDTH; q++) {
      const c = center(q, r), items = view.units.filter(u => u.q === q && u.r === r);
      if (!items.length) continue;
      for (const side of ['terran', 'humanoid']) {
        const sideUnits = items.filter(u => u.side === side);
        if (!sideUnits.length) continue;
        const g = svg('g', { class: 'counter' });
        const x = c.x - 14;
        const y = c.y + (side === 'terran' ? -13 : 1);
        const visibleTypes = new Map();
        let hiddenCount = 0;
        for (const u of sideUnits) {
          if (u.hidden) hiddenCount++;
          else visibleTypes.set(u.type, (visibleTypes.get(u.type) || 0) + 1);
        }
        const status = unitStatus(sideUnits.find(u => u.stunned || u.damage || u.moved) || sideUnits[0]);
        const selectedUnit = sideUnits.some(u => u.id === selected);
        const selectedShooterCount = view.phase === 'ranged'
          ? sideUnits.filter(u => u.side === view.side && attackSelection.has(u.id)).length
          : 0;
        const hasSelectedShooter = view.phase === 'ranged'
          && sideUnits.some(u => attackSelection.has(u.id));
        const fill = side === 'terran' ? '#315c7c' : '#873f38';
        const redStatus = ['status-stunned', 'status-heavy', 'status-wounded', 'status-killed'].includes(status.className);
        const stroke = status.className === 'status-moved' ? '#d9e6ef' : redStatus ? '#df6a61' : '#f2e7c8';
        const rect = svg('rect', { x, y, width: 28, height: 12, rx: 3, fill, stroke, 'stroke-width': redStatus || status.className === 'status-moved' ? '1.4' : '.8' });
        const counterClasses = [];
        if (redStatus) counterClasses.push('damage-counter');
        if (selectedUnit) counterClasses.push('selected-counter');
        if (counterClasses.length) rect.setAttribute('class', counterClasses.join(' '));
        if (status.className === 'status-moved') rect.setAttribute('stroke-dasharray', '2 2');
        if (hasSelectedShooter && selectedShooterCount) {
          const highlight = svg('rect', {
            x: x - 2, y: y - 2, width: 32, height: 16, rx: 5,
            fill: 'none', stroke: '#a7ffcf', 'stroke-width': '2',
            class: 'ranged-shooter-counter',
          });
          highlight.setAttribute('aria-label', `Selected ranged shooter${selectedShooterCount === 1 ? '' : 's'}: ${selectedShooterCount}`);
          highlight.setAttribute('role', 'img');
          g.append(highlight);
        }
        g.append(rect);
        const glyphX = x + 5, glyphY = y + 7;
        const typeSymbol = visibleTypes.size === 1 ? ({ command: '◆', scout: '◆', marauder: '▰', warrior: '▲', worker: '●', heavyBeam: '╳', heavyMissile: '╳', fort: '▥' }[visibleTypes.keys().next().value] || '•') : '▦';
        g.append(svg('text', { x: glyphX, y: glyphY, class: 'stack-glyph' }));
        const glyph = g.lastChild; glyph.textContent = typeSymbol;
        const count = svg('text', { x: x + 20, y: glyphY });
        count.textContent = String(sideUnits.length);
        g.append(count);
        if (hiddenCount) {
          const hidden = svg('text', { x: x + 26, y: glyphY, class: 'concealment-glyph' });
          hidden.textContent = '?';
          g.append(hidden);
        }
        if ($('overlay-squads')?.checked) {
          const squads = [...new Set(sideUnits.filter(u => u.squad).map(u => u.squad))].sort();
          if (squads.length) {
            const squadLabel = svg('text', { x: x + 2, y: y - 2, class: 'squad-marker' });
            squadLabel.textContent = squads.join('/');
            g.append(squadLabel);
          }
        }
        if (side === view.side) {
          const ready = view.phase === 'combat' ? engagements.get(`${q},${r}`)?.ready ?? 0 :
            sideUnits.filter(u => !u.moved && !u.stunned && !['wounded', 'killed', 'heavy'].includes(u.damage)).length;
          const fraction = svg('text', { x: x + 14, y: y + 11, class: 'stack-ready' });
          fraction.textContent = `${ready}/${sideUnits.length}`;
          g.append(fraction);
        }
        board.append(g);
      }
    }
    return [...engagements.values()];
  }
  function unitLabel(u) {
    if (u.squad && u.unitId) return `${u.squad}${u.unitId}`;
    return u.id.match(/(\d+)$/)?.[1] || u.id;
  }
  function unitNumber(u) { return unitLabel(u); }
  function compactUnitName(u) {
    if (u.hidden) return u.sheltered ? 'Protected counter' : 'Concealed counter';
    return `${E.TYPES[u.type].label} #${unitNumber(u)}`;
  }
  function squadOrder(a, b) {
    return a.squad.localeCompare(b.squad) || Number(a.unitId) - Number(b.unitId);
  }
  function renderForceRoster(view) {
    const panel = $('force-panel-content');
    if (!panel) return;
    panel.replaceChildren();
    $('force-panel-title').textContent = state.phase === 'setup' ? 'Deployment roster' : 'Force roster';
    if (thinking || isComputerTurn()) {
      panel.append(text('p', 'Computer acting. Force details are held private.', 'panel-intro'));
      return;
    }
    if (state.phase === 'finished') {
      panel.append(text('p', 'Final force state', 'panel-intro'));
    }
    if (state.phase === 'setup') {
      addUnits(panel, view.units.filter(u => u.side === 'humanoid'), view);
    } else if (view.side === 'terran') {
      if (state.phase === 'movement' || E.isDropPhase(view)) {
        addUnits(panel, view.units.filter(u => u.side === 'terran' && (E.isDropPhase(view) || isMobile(u))), view);
      } else {
        addUnits(panel, view.units.filter(u => u.side === 'terran'), view);
      }
    } else {
    }
  }
  function addUnits(panel, units, view) {
    const list = text('div', '', 'unit-list');
    if (view.side === 'terran' && units.some(u => u.squad)) {
      const otherUnits = units.filter(u => !u.squad);
      const squadTabs = text('div', '', 'squad-tabs');
      const presentSquads = [...new Set(units.filter(u => u.squad).map(u => u.squad))].sort();
      if (!presentSquads.includes(activeSquad)) activeSquad = presentSquads[0];
      for (const squad of presentSquads) {
        const squadUnits = units.filter(u => u.squad === squad);
        const ready = squadUnits.filter(u => !u.moved && !u.stunned && !['wounded', 'killed', 'heavy'].includes(u.damage)).length;
        const tab = button(`${squad} ${ready}/${squadUnits.length}`, () => { activeSquad = squad; render(); }, `squad-tab${activeSquad === squad ? ' active' : ''}`);
        tab.title = `Squad ${squad}: ${ready} ready of ${squadUnits.length}`;
        tab.addEventListener('mouseenter', () => {
          document.querySelectorAll('.unit-button[data-unit-id]').forEach(item => {
            const unit = state.units.find(u => u.id === item.dataset.unitId);
            item.classList.toggle('hex-inspected', !!unit && unit.squad === squad);
          });
        });
        squadTabs.append(tab);
      }
      panel.append(squadTabs);
      units = units.filter(u => u.squad === activeSquad).sort(squadOrder);
      const sectionGroups = new Map();
      for (const u of units) {
        const key = u.squad ? `Squad ${u.squad}` : 'Unsectioned';
        if (!sectionGroups.has(key)) sectionGroups.set(key, []);
        sectionGroups.get(key).push(u);
      }
      for (const [heading, group] of sectionGroups) {
        const row = text('div', '', 'unit-row');
        row.append(text('strong', heading));
        for (const u of group) {
          const status = unitStatus(u);
          const item = button(`${status.icon ? `${status.icon} ` : ''}${E.TYPES[u.type].label} ${unitLabel(u)} · ${basicValues(u)} · ${status.label}${u.q === null ? ' · unplaced' : ''}`,
            () => { selected = u.id; if (u.q !== null) selectedHex = { q: u.q, r: u.r }; render(); },
            `unit-button unit-mini ${status.className}${selected === u.id ? ' active' : ''}`);
          item.dataset.unitId = u.id;
          item.addEventListener('mouseenter', () => { if (u.q !== null) { hoveredHex = { q: u.q, r: u.r }; highlightHexUnits(u.q, u.r); } });
          item.addEventListener('mouseleave', () => { hoveredHex = null; highlightHexUnits(-1, -1); });
          row.append(item);
        }
        list.append(row);
      }
      if (!units.length) list.append(text('p', 'No counters available.', 'muted small'));
      panel.append(list);
      if (otherUnits.length) addUnits(panel, otherUnits, view);
      return;
    }
    const ordered = view.side === 'terran'
      ? [...units].sort((a, b) => ({ command: 0, scout: 1, marauder: 2 }[a.type] ?? 99) - ({ command: 0, scout: 1, marauder: 2 }[b.type] ?? 99))
      : units;
    const groups = new Map();
    for (const u of ordered) {
      const key = u.hidden ? (u.sheltered ? 'protected' : 'concealed') : E.INSTALLATIONS.includes(u.type) ? 'installation' : u.type;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(u);
    }
    for (const [keyLabel, group] of groups) {
      const first = group[0];
      const row = text('div', '', 'unit-row');
      const heading = keyLabel === 'installation' ? 'Installation' : compactUnitName(first).replace(/ #[A-F]?\d+$/, '');
      row.append(text('strong', heading));
      for (const u of group) {
        const status = unitStatus(u);
        const item = button(`${status.icon ? `${status.icon} ` : ''}${compactUnitName(u)} · ${basicValues(u)} · ${status.label}${u.q === null ? ' · unplaced' : ''}`,
          () => { selected = u.id; if (u.q !== null) selectedHex = { q: u.q, r: u.r }; render(); },
          `unit-button unit-mini ${status.className}${selected === u.id ? ' active' : ''}`);
        item.dataset.unitId = u.id;
        row.append(item);
      }
      list.append(row);
    }
    if (!units.length) list.append(text('p', 'No counters available.', 'muted small'));
    panel.append(list);
  }
  function renderSetup(panel, view) {
    panel.append(text('p', 'Choose a counter, then click a hex to place or reposition it. Select a placed unit to shelter it in a strongpoint. A suggested setup replaces your current deployment.', 'panel-intro'));
    const controls = text('div', '', 'panel-buttons');
    controls.append(button('Use suggested setup', () => perform(() => {
      const draft = structuredClone(state);
      for (const u of draft.units.filter(v => v.side === 'humanoid')) {
        u.q = null; u.r = null; u.sheltered = false; u.shelterRevealed = false;
      }
      for (const action of AI.setup(E.playerView(draft, 'humanoid'))) {
        if (action.type === 'place') E.setupPlace(draft, action.id, action.q, action.r);
        else E.shelter(draft, action.id, true);
      }
      state = draft; selected = null; selectedHex = null;
    })));
    const current = view.units.find(u => u.id === selected);
    if (current && ['warrior', 'worker'].includes(current.type) && current.q !== null) {
      controls.append(button(current.sheltered ? 'Leave strongpoint' : 'Enter strongpoint',
        () => perform(() => E.shelter(state, current.id, !current.sheltered))));
    }
    panel.append(controls);
    const unplaced = view.units.filter(u => u.side === 'humanoid' && u.q === null).length;
    panel.append(text('p', `${unplaced} counters remaining to place`, 'muted small'));
  }
  function selectUnit(u) {
    selected = u.id;
    selectedHex = u.q === null ? null : { q: u.q, r: u.r };
    groupSelection.clear();
    groupDestination = null;
    if (state.phase === 'movement') {
      activeSquad = u.squad || activeSquad;
      revealMovementUnit = true;
    }
  }
  function selectMovementHex(units) {
    selectUnit(units[0]);
  }
  function eligibleMovementUnits(view) {
    const eligible = view.units.filter(u => u.side === view.side && isMobile(u) &&
      !u.moved && !u.stunned && !['wounded', 'killed', 'heavy'].includes(u.damage));
    return view.side === 'terran' ? eligible.sort(squadOrder) : eligible;
  }
  function selectMovementUnit(view, direction) {
    if (thinking || isComputerTurn() || state.phase !== 'movement') return;
    const eligible = eligibleMovementUnits(view);
    if (!eligible.length) { showError('No eligible unit remains.'); return; }
    const index = eligible.findIndex(u => u.id === selected);
    const nextIndex = index < 0 ? (direction > 0 ? 0 : eligible.length - 1) :
      (index + direction + eligible.length) % eligible.length;
    selectUnit(eligible[nextIndex]);
    render();
  }
  function commonGroupDestinations(view, units) {
    if (units.length < 2) return new Map();
    const firstType = units[0].type;
    if (units.some(u => u.side !== view.side || u.type !== firstType || u.moved || u.stunned ||
      ['wounded', 'killed', 'heavy'].includes(u.damage))) return new Map();
    const maps = units.map(u => reachableSteps(view, u));
    const common = new Map();
    for (const [key, entry] of maps[0]) {
      if (maps.every(map => map.has(key))) {
        const destination = { q: Number(key.split(',')[0]), r: Number(key.split(',')[1]) };
        const otherAtDestination = view.units.filter(u =>
          u.alive && u.q === destination.q && u.r === destination.r &&
          !units.some(selectedUnit => selectedUnit.id === u.id));
        if (units[0].side === 'humanoid' &&
          otherAtDestination.filter(u => ['warrior', 'worker'].includes(u.type)).length +
            units.length > 6) continue;
        common.set(key, units.map(u => ({
          id: u.id,
          name: name(u),
          cost: maps.find(map => map.has(key)).get(key).cost / 2,
          path: maps.find(map => map.has(key)).get(key).path,
        })));
      }
    }
    return common;
  }
  function completeMovement(unit) {
    if (autoSelectNext) {
      const eligible = eligibleMovementUnits(currentView());
      const index = eligible.findIndex(u => u.id === unit.id);
      const next = eligible[index + 1] || eligible[0];
      if (next && next.id !== unit.id) selectUnit(next);
      else selected = null;
    }
    unit.moved = true;
    if (state.currentMove === unit.id) state.currentMove = null;
  }
  function holdPosition() {
    if (thinking || isComputerTurn() || handoff || state.phase !== 'movement') return;
    const eligible = eligibleMovementUnits(currentView());
    const index = eligible.findIndex(u => u.id === selected);
    if (index < 0) { showError('Select a ready unit to hold position.'); return; }
    if (eligible[index].q === null) { showError('Deploy this unit before holding position.'); return; }
    perform(() => completeMovement(state.units.find(u => u.id === selected)));
  }
  function renderMovement(panel, view) {
    if (E.isDropPhase(view)) {
      const troops = view.units.filter(u => u.side === 'terran');
      const pending = troops.filter(u => u.q === null);
      if (!pending.some(u => u.squad === dropSquad)) dropSquad = pending.map(u => u.squad).sort()[0] || null;
      panel.append(text('h4', 'Squad drop', 'subheading'));
      panel.append(text('p', dropSquad ? `Squad ${dropSquad}: select a start hex, choose a direction and review the drift area before dropping.` : 'All squads dropped. Finish movement to end the Terran segment.', 'muted small'));
      const squads = text('div', '', 'panel-buttons squad-drop-tabs');
      for (const squad of [...new Set(troops.map(u => u.squad))].sort()) {
        const dropped = !pending.some(u => u.squad === squad);
        const label = dropped ? `Squad ${squad} · dropped` : `Squad ${squad}`;
        const tab = button(label, () => perform(() => { dropSquad = squad; }), `${dropSquad === squad ? 'primary ' : ''}${dropped ? 'dropped-squad' : ''}`);
        tab.disabled = dropped;
        squads.append(tab);
      }
      panel.append(squads);
      const directions = text('div', '', 'panel-buttons drop-directions');
      const arrowLabels = ['→', '↘', '↙', '←', '↖', '↗'];
      for (let i = 0; i < 6; i++) directions.append(button(arrowLabels[i], () => perform(() => {
        dropDirection = i;
      }), `drop-arrow${dropDirection === i ? ' primary' : ''}`));
      if (dropSquad) panel.append(directions);
      if (dropStart && dropSquad) {
        const plan = E.planMiDrop(state, dropStart, dropDirection);
        panel.append(text('p', plan.valid ? 'Section launch line valid; drift area previewed.' : 'Launch line or drift is outside eligible terrain.', plan.valid ? 'muted small' : 'error'));
        if (plan.valid) panel.append(button('Drop section', () => perform(() => {
          E.dropMiGroup(state, dropStart, dropDirection, dropSquad);
          dropStart = null; dropDirection = 0; selectedHex = null;
        }), 'primary'));
      }
      return;
    }
    const help = text('p', '', 'panel-intro');
    help.title = 'Movement: choose a unit, then click any green reachable hex. Changing units completes the previous unit\'s movement.';
    panel.append(help);
    const current = view.units.find(u => u.id === selected);
    if (current && isMobile(current)) {
      panel.append(text('p', `${name(current)}: ${(E.TYPES[current.type].move * 2 - current.spent) / 2} movement points remaining`, 'muted small'));
      if (current.side === 'humanoid' && ['warrior', 'worker'].includes(current.type) && current.q !== null) {
        const controls = text('div', '', 'panel-buttons');
        controls.append(button(current.sheltered ? 'Leave strongpoint' : 'Enter strongpoint',
          () => perform(() => E.shelter(state, current.id, !current.sheltered))));
        panel.append(controls);
      }
    }
    const movementControls = text('div', '', 'panel-buttons movement-controls');
    const auto = document.createElement('label');
    auto.className = 'check-row';
    const autoInput = document.createElement('input');
    autoInput.type = 'checkbox';
    autoInput.checked = autoSelectNext;
    autoInput.addEventListener('change', () => { autoSelectNext = autoInput.checked; });
    auto.title = 'Clicking a destination ends this unit’s movement and selects the next ready unit in roster order.';
    auto.append(autoInput, text('span', 'Auto-select next'));
    movementControls.append(auto);
    movementControls.append(button('Previous unit', () => selectMovementUnit(view, -1)));
    movementControls.append(button('Next unit', () => selectMovementUnit(view, 1)));
    movementControls.append(button('Hold position', holdPosition));
    movementControls.append(button('Undo move', () => { if (selected) perform(() => E.undoMove(state, selected)); }));
    movementControls.append(button('Locate selected', () => {
      const unit = currentView().units.find(u => u.id === selected);
      if (unit?.q !== null) { selectedHex = { q: unit.q, r: unit.r }; render(); }
    }));
    panel.append(movementControls);
    if (current?.q !== null && current) {
      const stackUnits = view.units.filter(u => u.side === view.side && u.q === current.q && u.r === current.r &&
        isMobile(u) && !u.moved && !u.stunned && !['wounded', 'killed', 'heavy'].includes(u.damage));
      if (stackUnits.length > 1) {
        panel.append(text('h4', 'Compatible group preview', 'subheading'));
        const groupRows = text('div', '', 'panel-buttons');
        for (const u of stackUnits) {
          const row = document.createElement('label');
          row.className = 'check-row';
          const input = document.createElement('input');
          input.type = 'checkbox';
          input.checked = groupSelection.has(u.id);
          input.addEventListener('change', () => {
            if (input.checked) groupSelection.add(u.id); else groupSelection.delete(u.id);
            groupDestination = null;
            render();
          });
          row.append(input, text('span', `${name(u)} · ${E.TYPES[u.type].move - u.spent / 2} MP`));
          groupRows.append(row);
        }
        panel.append(groupRows);
        const units = [...groupSelection].map(id => view.units.find(u => u.id === id)).filter(Boolean);
        const common = commonGroupDestinations(view, units);
        if (units.length >= 2) {
          if (common.size) {
            panel.append(text('p', 'Common destinations (preview only):', 'muted small'));
            const destinations = text('div', '', 'panel-buttons');
            for (const [key] of common) {
              const [q, r] = key.split(',').map(Number);
              destinations.append(button(`Hex ${q + 1}, ${r + 1}`, () => {
                groupDestination = { q, r };
                inspectedHex = { q, r };
                render();
              }, groupDestination?.q === q && groupDestination.r === r ? 'primary' : ''));
            }
            panel.append(destinations);
          } else panel.append(text('p', 'No compatible common destination.', 'muted small'));
        } else panel.append(text('p', 'Choose at least two compatible units.', 'muted small'));
        if (groupDestination && units.length >= 2) {
          const sequence = common.get(`${groupDestination.q},${groupDestination.r}`);
          if (sequence) {
            panel.append(text('h4', 'Individual move sequence', 'subheading'));
            sequence.forEach((step, index) => panel.append(text('p',
              `${index + 1}. ${step.name} · ${step.cost} MP`, 'muted small')));
            panel.append(button('Move group in sequence', () => perform(() => {
              for (const step of sequence) {
                const unit = state.units.find(u => u.id === step.id);
                if (!unit || unit.moved) continue;
                for (const next of step.path) E.move(state, step.id, next.q, next.r);
                unit.moved = true;
              }
              state.currentMove = null;
              groupDestination = null;
              groupSelection.clear();
              if (autoSelectNext) completeMovement(state.units.find(u => u.id === sequence.at(-1).id));
              else selected = null;
            }), 'primary'));
          }
        }
      }
    }
    if (revealMovementUnit) {
      revealMovementUnit = false;
      const card = $('force-panel-content').querySelector('.unit-button.active');
      if (card && window.matchMedia('(min-width: 901px)').matches) {
        $('unit-details').scrollIntoView({ block: 'nearest' });
        card.scrollIntoView({ block: 'nearest' });
      }
    }
  }
  function checkbox(panel, label, ids, selection, onChange, selectedClass) {
    const row = document.createElement('label');
    row.className = 'check-row';
    if (selectedClass) row.classList.toggle(selectedClass, ids.every(id => selection.has(id)));
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.checked = ids.every(id => selection.has(id));
    input.addEventListener('change', () => {
      for (const id of ids) input.checked ? selection.add(id) : selection.delete(id);
      if (selectedClass) row.classList.toggle(selectedClass, ids.every(id => selection.has(id)));
      onChange?.();
      updateCombatPreview();
      updateRangedPreview();
    });
    row.append(input, text('span', label));
    panel.append(row);
  }
  function updateCombatPreview() {
    const panel = $('combat-preview');
    if (!panel) return;
    panel.replaceChildren(text('h4', 'Before you roll'));
    const roll = $('roll-attack');
    roll.disabled = true;
    if (!attackSelection.size || !defenseSelection.size) {
      panel.setAttribute('title', 'Select attackers and defenders to see odds and possible outcomes.');
      panel.append(text('p', 'No preview'));
      return;
    }
    let preview;
    try {
      preview = E.combatPreview(currentView(), [...attackSelection], [...defenseSelection]);
    } catch (error) {
      panel.append(text('p', error.message));
      return;
    }
    roll.disabled = false;
    panel.setAttribute('title', 'Odds are calculated from selected attack and defense strengths. Terrain modifies the die result. Hovering shows the explanation; no die has been rolled.');
    showCombatOutcomes(panel, preview);
  }
  function showCombatOutcomes(panel, preview) {
    panel.append(text('p', `Attack ${preview.strength} · Defense ${preview.defense} · Odds ${preview.odds}`));
    panel.append(text('p', `Terrain modifier: ${preview.modifier >= 0 ? '+' : ''}${preview.modifier}`));
    const counts = new Map();
    for (const { result } of preview.rolls) counts.set(result, (counts.get(result) || 0) + 1);
    const summary = [...counts].sort((a, b) => b[1] - a[1]).map(([result, count]) => `${E.RESULT_LABELS[result]}: ${count}/6 (${(count / 6 * 100).toFixed(1)}%)`).join(' · ');
    panel.append(text('p', summary));
    const table = document.createElement('table');
    const header = document.createElement('tr');
    header.append(text('th', 'Die roll'), text('th', 'Defender result'));
    table.append(header);
    for (const { die, result } of preview.rolls) {
      const row = document.createElement('tr');
      row.append(text('td', String(die)), text('td', E.RESULT_LABELS[result]));
      table.append(row);
    }
    panel.append(table);
  }
  function updateRangedPreview() {
    const panel = $('ranged-preview');
    if (!panel) return;
    panel.replaceChildren(text('h4', 'Ranged preview'));
    const roll = $('roll-ranged');
    if (roll) roll.disabled = true;
    if (!attackSelection.size || !rangedHex) {
      panel.append(text('p', 'Select weapons and one target hex.'));
      return;
    }
    let preview;
    try {
      preview = E.rangedPreview(currentView(), [...attackSelection], rangedHex);
    } catch (error) {
      panel.append(text('p', error.message));
      return;
    }
    if (roll) roll.disabled = false;
    panel.title = 'Combined fire applies at full strength to each target. Each result uses a separate roll.';
    for (const outcome of preview.outcomes) {
      panel.append(text('h4', rangedTargetLabel(outcome.group)));
      if (outcome.hidden) panel.append(text('p', `Attack ${preview.strength} · Defense and odds concealed`));
      else showCombatOutcomes(panel, outcome);
    }
  }
  function rangedTargetLabel(group) {
    const u = group[0];
    const label = u.sheltered ? `Strongpoint garrison (${group.length})` : name(u);
    return u.side === state.side ? `Friendly fire: ${label}` : label;
  }
  function renderRanged(panel, view) {
    const help = text('p', '', 'panel-intro');
    help.title = 'Ranged phase: select a heavy weapon and one hex of targets within range. Each weapon fires at one target hex per phase.';
    panel.append(help);
    const attackers = view.units.filter(u => E.canFire(u, view.side));
    panel.append(text('h4', 'Ranged weapons', 'subheading'));
    for (const u of attackers) {
      const weapon = E.rangedWeaponStrength(u);
      const eligibleTargets = E.rangedTargets(view, [u]);
      checkbox(panel, `${name(u)} · ${u.q === null ? 'off board' : `${u.q + 1},${u.r + 1}`} · range ${weapon.range} · attack ${weapon.attack}${eligibleTargets.length ? '' : ' · no eligible target'}`, [u.id], attackSelection, () => {
        refreshTargets();
        renderBoard(view);
      }, 'ranged-shooter');
    }
    if (!attackers.length) panel.append(text('p', 'No eligible ranged weapons.', 'muted small'));
    panel.append(text('h4', 'Targets · choose one hex', 'subheading'));
    const targets = document.createElement('div');
    panel.append(targets);
    function refreshTargets() {
      targets.replaceChildren();
      const selectedWeapons = attackers.filter(u => attackSelection.has(u.id));
      const hexes = selectedWeapons.length ? E.rangedTargets(view, selectedWeapons) : [];
      if (!hexes.some(h => h.q === rangedHex?.q && h.r === rangedHex.r)) rangedHex = null;
      for (const { q, r, groups } of hexes) {
        const row = text('label', '', 'check-row ranged-hex');
        const input = document.createElement('input');
        input.type = 'radio';
        input.name = 'ranged-hex';
        input.checked = rangedHex?.q === q && rangedHex.r === r;
        input.addEventListener('change', () => {
          rangedHex = { q, r };
          renderBoard(view);
          updateRangedPreview();
        });
        const contents = document.createElement('span');
        contents.append(text('strong', `Hex ${q + 1}, ${r + 1}`));
        for (const group of groups) {
          const u = group[0];
          const defense = u.sheltered ? 9 : u.hidden ? '?' : E.TYPES[u.type].defense;
          contents.append(text('span', `${rangedTargetLabel(group)} · DFN ${defense}`, u.side === view.side ? 'friendly-fire' : 'muted'));
        }
        row.append(input, contents);
        targets.append(row);
      }
      if (!hexes.length) targets.append(text('p', selectedWeapons.length
        ? 'No target hex is reachable by all selected weapons.' : 'Select a weapon to see eligible targets.', 'muted small'));
    }
    refreshTargets();
    const actions = text('div', '', 'panel-buttons');
    const roll = button('Roll ranged attack', () => perform(() => {
      E.rangedAttack(state, [...attackSelection], rangedHex, rollDie);
      attackSelection.clear(); rangedHex = null;
    }), 'primary');
    roll.id = 'roll-ranged';
    actions.append(roll);
    const preview = text('section', '', 'ranged-preview combat-preview');
    preview.id = 'ranged-preview';
    preview.setAttribute('aria-live', 'polite');
    panel.append(actions, preview);
    updateRangedPreview();
  }
  function renderCombat(panel, view) {
    const help = text('p', '', 'panel-intro');
    help.title = 'Combat: select a red outlined hex, choose attackers and defenders, then roll. Protected defenders are selected as a group.';
    panel.append(help);
    const contextHex = inspectedHex || selectedHex;
    if (!contextHex) { panel.append(text('p', 'Select a hex to inspect it.', 'muted small')); return; }
    const here = view.units.filter(u => u.q === contextHex.q && u.r === contextHex.r);
    const { attackers, defenders } = combatChoices(here, view.side);
    if (!attackers.length || !defenders.length) {
      panel.append(text('h4', `Hex ${contextHex.q + 1}, ${contextHex.r + 1}`, 'subheading'));
      return;
    }
    panel.append(text('h4', 'Attackers', 'subheading'));
    for (const u of attackers) checkbox(panel, `${name(u)} · attack ${E.TYPES[u.type].attack}`, [u.id], attackSelection);
    panel.append(text('h4', 'Defenders', 'subheading'));
    const protectedUnits = defenders.filter(u => u.sheltered);
    if (protectedUnits.length) checkbox(panel, `Strongpoint garrison (${protectedUnits.length} counters) · defense 9`,
      protectedUnits.map(u => u.id), defenseSelection);
    for (const u of defenders.filter(u => !u.sheltered)) {
      checkbox(panel, `${name(u)} · defense ${E.TYPES[u.type].defense}`, [u.id], defenseSelection);
    }
    const actions = text('div', '', 'panel-buttons');
    const roll = button('Roll and attack', () => perform(() => {
      E.attack(state, [...attackSelection], [...defenseSelection], Math.floor(Math.random() * 6) + 1);
      attackSelection.clear(); defenseSelection.clear();
    }), 'primary');
    roll.id = 'roll-attack';
    actions.append(roll);
    const preview = text('section', '', 'combat-preview');
    preview.id = 'combat-preview';
    preview.setAttribute('aria-live', 'polite');
    panel.append(actions);
    panel.append(preview);
    panel.append(text('h4', `Hex ${contextHex.q + 1}, ${contextHex.r + 1}`, 'subheading'));
    addUnits(panel, here, view);
    updateCombatPreview();
  }
  function render() {
    $('welcome').hidden = !!state;
    $('game').hidden = !state;
    $('handoff').hidden = !handoff;
    if (!state) return;
    $('handoff-title').textContent = `${sideName(state.side)} player`;
    if ($('scenario-header')) $('scenario-header').textContent = E.SCENARIOS[state.scenario].label;
    const rulesTitle = $('rules-title');
    const rulesSummary = $('rules-scenario-summary');
    if (rulesTitle) rulesTitle.textContent = `${E.SCENARIOS[state.scenario].label}: how to play`;
    if (rulesSummary) {
      rulesSummary.replaceChildren();
      rulesSummary.append(text('p', state.surfaceWarfare ? E.SCENARIOS[state.scenario].setupLabel : 'Legacy game: Terrans enter from the southern edge.'));
      rulesSummary.append(text('p', E.SCENARIOS[state.scenario].victoryLabel));
      if (state.surfaceWarfare) rulesSummary.append(text('p', 'Drops end the first Terran segment without attacks. For ranged fire, choose one or more weapons and one hex in their common range. Each affected unit faces the combined strength separately. Terrans cannot fire on friendly survivors. Humanoids can, with friendly fire. Each hex may be fired on once per ranged phase.'));
    }
    const view = currentView();
    $('status').textContent = state.phase === 'finished' ? `${sideName(state.winner)} victory` :
      `Turn ${state.turn} / ${E.SCENARIOS[state.scenario].turnLimit} · ${sideName(state.side)} ${state.phase}`;
    const help = {
      setup: 'Place every Humanoid counter before the Terrans enter.',
      movement: 'Move selected units, then continue to combat.',
      ranged: 'Resolve optional ranged attacks, then continue to close combat.',
      combat: 'Resolve any optional attacks, then end the segment.',
      finished: 'The operation is complete.',
    };
    $('phase-help').textContent = '';
    $('phase-help').title = thinking ? 'Computer is taking its turn.' : help[state.phase];
    $('board-help').textContent = '';
    $('board-help').title = state.phase === 'setup' ? 'Select a counter in the command panel, then click a destination.' :
      state.phase === 'movement' ? 'Green outlines show every reachable step for the selected unit. Click once to move automatically.' : 'Red outlines show hexes with eligible attacks. Click a hex to inspect it.';
    $('next-phase').textContent = state.phase === 'setup' ? 'Finish setup' :
      state.phase === 'movement' ? 'Finish movement' : state.phase === 'ranged' ? 'End ranged phase' : state.phase === 'combat' ? 'End segment' : 'Game complete';
    $('next-phase').disabled = thinking || isComputerTurn() || state.phase === 'finished';
    const phaseProgress = $('phase-progress');
    if (phaseProgress) {
      const phases = state.surfaceWarfare ? ['setup', 'movement', 'ranged', 'combat'] : ['setup', 'movement', 'combat'];
      const index = phases.indexOf(state.phase);
      phaseProgress.textContent = state.phase === 'finished' ? 'Complete' : `Phase ${index + 1}/${phases.length}`;
    }
    $('save').disabled = thinking;
    $('combat-result').hidden = !state.log.length;
    $('combat-result').textContent = state.log.at(-1) || '';
    const engagements = renderBoard(view);
    renderForceRoster(view);
    if (hoveredHex) updateHexInspector(view, hoveredHex.q, hoveredHex.r);
    else if (inspectedHex) updateHexInspector(view, inspectedHex.q, inspectedHex.r);
    else if (selectedHex) updateHexInspector(view, selectedHex.q, selectedHex.r);
    else {
      const inspector = $('hex-inspector');
      if (inspector) inspector.replaceChildren(text('h4', 'Hex inspection'), text('p', 'Hover over or select a hex.', 'muted small'));
    }
    const panel = $('panel');
    panel.replaceChildren();
    $('panel-title').textContent = state.phase === 'setup' ? 'Deployment' : state.phase === 'finished' ? 'Final result' :
      state.phase === 'movement' ? 'Movement' : state.phase === 'ranged' ? 'Ranged weapons' : 'Close combat';
    if (aiError) {
      panel.append(text('p', `Computer turn failed: ${aiError}`, 'error'));
      panel.append(button('Retry computer turn', () => { aiError = ''; scheduleComputer(); }));
    } else if (thinking || isComputerTurn()) {
      panel.append(text('p', 'The computer is planning its orders.', 'panel-intro'));
    } else {
      if (state.phase !== 'finished') unitDetails(panel, view);
      if (state.phase === 'setup') renderSetup(panel, view);
      else if (state.phase === 'movement') renderMovement(panel, view);
      else if (state.phase === 'ranged') renderRanged(panel, view);
      else if (state.phase === 'combat') renderCombat(panel, view);
      else if (state.scenario === 'three') {
        const { installations, casualties, occupied } = E.scenarioThreeObjectives(state);
        panel.append(text('h3', `Winner: ${sideName(state.winner)}`, 'winner-result'));
        const reason = casualties >= 25 ? 'Terran casualty limit reached.' :
          !installations ? 'All critical installations destroyed.' :
          occupied ? 'Humanoids still occupy city or spaceport hexes.' : 'All city and spaceport hexes clear.';
        panel.append(text('p', reason, 'panel-intro'));
        panel.append(text('p', `Turn ${state.turn} · Installations remaining: ${installations} · Terran casualties: ${casualties}/25`, 'muted small'));
      } else {
        panel.append(text('h3', `Winner: ${sideName(state.winner)}`, 'winner-result'));
        const score = E.scoring(state);
        const { terran, humanoid } = E.scoreDetails(state);
        function addScore(side, categories) {
          const card = text('section', '', `score-card ${side}`);
          const heading = text('h4', `${sideName(side)}: `);
          heading.append(text('strong', `${score[side]} points`));
          const breakdown = text('dl', '', 'score-breakdown');
          for (const [label, value] of Object.entries(categories)) {
            const item = document.createElement('div');
            item.append(text('dt', label), text('dd', String(value)));
            breakdown.append(item);
          }
          card.append(heading, breakdown);
          panel.append(card);
        }
        addScore('terran', { Warriors: terran.warriors, Workers: terran.workers, Installations: terran.installations });
        addScore('humanoid', { 'Heavy damage': humanoid.heavyDamage, Casualties: humanoid.casualties, Installations: humanoid.installations });
        panel.append(text('p', 'A tie favors the Humanoids.', 'muted small'));
      }
    }
    const statusRow = $('unit-status-row');
    if (statusRow) statusRow.hidden = isComputerTurn();
    if (statusRow && !statusRow.hidden) {
      statusRow.replaceChildren();
      const own = view.units.filter(u => u.side === view.side);
      const counts = new Map();
      for (const u of own) {
        const status = unitStatus(u);
        counts.set(status.label, (counts.get(status.label) || 0) + 1);
      }
      let ready = counts.get('Ready') || 0;
      if (state.phase === 'ranged') ready = own.filter(u => E.canFire(u, view.side)).length;
      if (state.phase === 'combat') ready = engagements.reduce((sum, hex) => sum + hex.ready, 0);
      const moved = counts.get('Moved') || 0;
      const disabled = [...counts].filter(([label]) => ['Stunned', 'Heavy', 'Wounded', 'Killed'].includes(label)).reduce((sum, [, count]) => sum + count, 0);
      statusRow.append(text('span', `${ready} ready`, 'status-token status-ready'));
      statusRow.append(text('span', `${moved} moved`, 'status-token status-moved'));
      statusRow.append(text('span', `${disabled} disabled`, 'status-token status-stunned'));
      if (state.phase === 'movement' && !E.isDropPhase(view)) statusRow.append(button('Next available unit', () => selectMovementUnit(view, 1)));
      if (state.phase === 'combat') {
        statusRow.append(text('span', `${engagements.length} remaining engagement${engagements.length === 1 ? '' : 's'}`, 'status-token'));
        const next = button('Next engagement', () => {
          const contextHex = inspectedHex || selectedHex;
          const index = engagements.findIndex(hex => hex.q === contextHex?.q && hex.r === contextHex?.r);
          const hex = engagements[(index + 1) % engagements.length];
          onHex(hex.q, hex.r);
        });
        next.disabled = !engagements.length;
        statusRow.append(next);
      }
    }
    const log = $('log'); log.replaceChildren();
    for (const entry of state.log.slice(-30)) log.append(text('li', entry));
    if (!state.log.length) log.append(text('li', 'No combat yet.'));
  }
  function scheduleComputer() {
    if (!state || !isComputerTurn() || thinking || aiError || handoff) return;
    thinking = true;
    const scheduledEpoch = epoch;
    render();
    setTimeout(async () => {
      if (scheduledEpoch !== epoch || !state) return;
      try {
        const side = state.side;
        if (state.phase === 'setup') {
          for (const action of AI.setup(E.playerView(state, side))) {
            if (action.type === 'place') E.setupPlace(state, action.id, action.q, action.r);
            else E.shelter(state, action.id, true);
          }
          E.finishSetup(state);
        } else {
          if (E.isDropPhase(state)) {
            for (const order of AI.drops(E.playerView(state, side))) {
              E.dropMiGroup(state, order.start, order.direction, order.squad);
            }
            E.finishMovement(state);
          } else if (state.phase === 'movement') {
            const own = E.playerView(state, side).units.filter(u => u.side === side && isMobile(u));
            for (const u of own) {
              for (const hex of AI.movement(E.playerView(state, side), u.id)) {
                selected = u.id; selectedHex = { q: hex.q, r: hex.r }; activeSquad = u.squad || activeSquad;
                E.move(state, u.id, hex.q, hex.r);
                render();
                await new Promise(resolve => setTimeout(resolve, 140));
              }
            }
            E.finishMovement(state);
            render();
          }
          if (state.phase === 'ranged') {
            const view = E.playerView(state, side);
            for (const weapon of view.units.filter(u => E.canFire(u, side))) {
              if (state.phase === 'finished') break;
              const current = E.playerView(state, side);
              const shooter = current.units.find(u => u.id === weapon.id);
              if (!shooter || !E.canFire(shooter, side)) continue;
              const target = E.rangedTargets(current, [shooter]).find(hex => hex.groups.every(([u]) => u.side !== side));
              if (!target) continue;
              const ids = current.units.filter(u => E.canFire(u, side) && E.inWeaponRange(u, target)).map(u => u.id);
              E.rangedAttack(state, ids, target, rollDie);
              selected = shooter.id; selectedHex = { q: target.q, r: target.r };
              render();
              await new Promise(resolve => setTimeout(resolve, 650));
            }
            if (state.phase === 'ranged') E.finishRanged(state);
          }
          for (const group of state.phase === 'combat' ? AI.attacks(E.playerView(state, side)) : []) {
            E.attack(state, group.attackers, group.defenders, Math.floor(Math.random() * 6) + 1);
            if (state.phase === 'finished') break;
            selectedHex = group.attackers[0] ? { q: state.units.find(u => u.id === group.attackers[0])?.q, r: state.units.find(u => u.id === group.attackers[0])?.r } : null;
            render();
            await new Promise(resolve => setTimeout(resolve, 650));
          }
          if (state.phase === 'combat') E.finishCombat(state);
        }
        selected = null; selectedHex = null;
      } catch (error) {
        aiError = error instanceof Error ? error.message : String(error);
      }
      thinking = false;
      render();
      scheduleComputer();
    }, 40);
  }
  function validSave(value) {
    if (value?.firedHexes !== undefined && (!Array.isArray(value.firedHexes) ||
        value.firedHexes.some(key => typeof key !== 'string' || !/^(?:[0-9]|1[0-3]),(?:[0-9]|1[0-3])$/.test(key)))) return false;
    if (!value || typeof value !== 'object' || value.version !== 1 || !['hotseat', 'pve'].includes(value.mode) ||
        !['terran', 'humanoid'].includes(value.humanSide) || !['terran', 'humanoid'].includes(value.side) ||
        !['setup', 'movement', 'ranged', 'combat', 'finished'].includes(value.phase) ||
        !Number.isInteger(value.turn) || value.turn < 1 || value.turn > 12 ||
        !Array.isArray(value.units) || typeof value.surfaceWarfare !== 'boolean' ||
        !['one', 'three'].includes(value.scenario) || !Array.isArray(value.log) ||
        value.log.some(entry => typeof entry !== 'string') || !value.turnStart || typeof value.turnStart !== 'object' || Array.isArray(value.turnStart) ||
        (value.currentMove !== null && typeof value.currentMove !== 'string') ||
        !(value.winner === null || ['terran', 'humanoid'].includes(value.winner))) return false;
    if ((value.scenario === 'three' && !value.surfaceWarfare) ||
        (value.phase === 'setup' && (value.side !== 'humanoid' || value.turn !== 1)) ||
        (value.phase === 'finished') !== (value.winner !== null) ||
        (value.currentMove !== null && value.phase !== 'movement')) return false;
    const expected = { command: 1, marauder: 7, scout: 1, warrior: 12, worker: 6, fort: 6, decoy: 4, power: 2, comm: 3, water: 1 };
    if (value.scenario === 'one') Object.assign(expected, { heavyBeam: 1, heavyMissile: 2 });
    if (value.scenario === 'three') Object.assign(expected, { command: 6, marauder: 42, scout: 6, heavyBeam: 1, heavyMissile: 2 });
    const ids = new Set();
    for (const u of value.units) {
      if (!u || !Object.hasOwn(expected, u.type) || --expected[u.type] < 0 ||
          typeof u.id !== 'string' || ids.has(u.id) || u.side !== E.TYPES[u.type].side ||
          !['alive', 'concealed', 'sheltered', 'shelterRevealed', 'stunned', 'moved', 'attacked', 'defended'].every(k => typeof u[k] === 'boolean') ||
          ![null, 'heavy', 'wounded', 'killed'].includes(u.damage) || !Number.isInteger(u.spent) || u.spent < 0 ||
          !((u.q === null && u.r === null) || (Number.isInteger(u.q) && u.q >= 0 && u.q < E.WIDTH &&
          Number.isInteger(u.r) && u.r >= 0 && u.r < E.HEIGHT))) return false;
      ids.add(u.id);
    }
    if (Object.values(expected).some(n => n !== 0) || value.units.length !== ids.size || (value.currentMove !== null && !ids.has(value.currentMove))) return false;
    return Object.entries(value.turnStart).every(([id, pos]) => ids.has(id) && pos &&
      Number.isInteger(pos.q) && pos.q >= 0 && pos.q < E.WIDTH && Number.isInteger(pos.r) && pos.r >= 0 && pos.r < E.HEIGHT);
  }
  function save() {
    const blob = new Blob([JSON.stringify(state, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url; link.download = 'starship-troopers-save.json'; link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  async function load(event) {
    const file = event.target.files[0];
    event.target.value = '';
    if (!file) return;
    try {
      const loaded = JSON.parse(await file.text());
      if (!validSave(loaded)) throw new Error('This is not a valid Scenario One save file.');
      loaded.firedHexes ??= loaded.phase === 'ranged' ? [...new Set(loaded.units.filter(u => u.defended && u.q !== null).map(u => `${u.q},${u.r}`))] : [];
      if (loaded.units.some(u => u.side === 'terran' && !u.squad)) E.assignTerranSquads(loaded.units);
      E.checkScenarioOneEarlyEnd(loaded, true);
      E.checkScenarioThreeVictory(loaded);
      epoch++; state = loaded; selected = null; selectedHex = null; inspectedHex = null; hoveredHex = null; thinking = false; aiError = '';
      dropStart = null; dropDirection = 0; dropSquad = null;
      autoSelectNext = false;
      attackSelection.clear(); defenseSelection.clear(); rangedHex = null;
      groupSelection.clear(); groupDestination = null; boardView = null; previousBoardView = null;
      handoff = state.mode === 'hotseat' && state.phase !== 'finished';
      showError(''); render(); scheduleComputer();
    } catch (error) {
      if (state) showError(`Could not load save: ${error.message}`);
      else alert(`Could not load save: ${error.message}`);
    }
  }
  $('zoom-in')?.addEventListener('click', () => { zoomBoard(0.8); });
  $('zoom-out')?.addEventListener('click', () => { zoomBoard(1.25); });
  $('fit-battlefield')?.addEventListener('click', () => {
    if (boardView) previousBoardView = { ...boardView };
    fitBoardView();
    setBoardView(boardView);
  });
  $('center-selected')?.addEventListener('click', () => {
    const unit = currentView().units.find(u => u.id === selected);
    if (!unit || unit.q === null) { showError('Select a unit on the battlefield to center it.'); return; }
    if (!boardView) fitBoardView();
    previousBoardView = { ...boardView };
    const c = center(unit.q, unit.r);
    setBoardView({ ...boardView, x: c.x - boardView.width / 2, y: c.y - boardView.height / 2 });
  });
  $('return-view')?.addEventListener('click', () => {
    if (!previousBoardView) { fitBoardView(); return; }
    const restore = { ...previousBoardView };
    previousBoardView = boardView ? { ...boardView } : null;
    setBoardView(restore);
  });
  $('board')?.addEventListener('wheel', event => {
    if (!state) return;
    event.preventDefault();
    zoomBoard(event.deltaY < 0 ? 0.85 : 1.15, { x: event.clientX, y: event.clientY });
  }, { passive: false });
  for (const id of ['overlay-ready', 'overlay-objectives', 'overlay-squads', 'overlay-damage']) {
    $(id)?.addEventListener('change', () => render());
  }
  $('hotseat').addEventListener('click', () => start('hotseat', 'terran'));
  $('pve-terran').addEventListener('click', () => start('pve', 'terran'));
  $('pve-humanoid').addEventListener('click', () => start('pve', 'humanoid'));
  $('next-phase').addEventListener('click', () => perform(nextPhase));
  $('undo-move').addEventListener('click', () => {
    if (selected) perform(() => E.undoMove(state, selected));
  });
  $('next-unit').addEventListener('click', () => selectMovementUnit(currentView(), 1));
  $('continue').addEventListener('click', () => { handoff = false; render(); scheduleComputer(); });
  $('save').addEventListener('click', save);
  $('rules-open').addEventListener('click', () => $('rules-dialog').showModal());
  $('load-start').addEventListener('change', load);
  $('load-game').addEventListener('change', load);
  $('new-game').addEventListener('click', () => {
    if (confirm('Leave this game? Unsaved progress will be lost.')) {
      epoch++; state = null; handoff = false; thinking = false; aiError = ''; showError(''); render();
    }
  });
  document.addEventListener('contextmenu', event => {
    if (!state || !event.target.closest('#board, #panel')) return;
    event.preventDefault();
    selected = null;
    selectedHex = null; inspectedHex = null;
    attackSelection.clear();
    defenseSelection.clear();
    rangedHex = null;
    groupSelection.clear(); groupDestination = null;
    render();
  });
  document.addEventListener('keydown', event => {
    if (!state || event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
    if (event.target.closest('input, textarea, select, button, dialog')) return;
    const key = event.key.toLowerCase();
    if (key === 'escape') {
      dropStart = null;
      selected = null; selectedHex = null; inspectedHex = null; attackSelection.clear(); defenseSelection.clear(); rangedHex = null;
      groupSelection.clear(); groupDestination = null; render();
    } else if (E.isDropPhase(state) && [' ', 's', 'u'].includes(key)) {
      return;
    } else if (state.phase === 'movement' && key === ' ') {
      event.preventDefault();
      selectMovementUnit(currentView(), event.shiftKey ? -1 : 1);
    } else if (state.phase === 'movement' && key === 's') {
      holdPosition();
    } else if (state.phase === 'movement' && key === 'u') {
      if (selected) perform(() => E.undoMove(state, selected));
    } else if (key === 'f') {
      const unit = currentView().units.find(u => u.id === selected);
      if (unit?.q !== null) { selectedHex = { q: unit.q, r: unit.r }; render(); }
    } else if (/^[1-6]$/.test(key) && document.querySelector('.squad-tab') && !isComputerTurn() && !handoff) {
      const squad = String.fromCharCode(64 + Number(key));
      if (state.units.some(u => u.side === state.side && u.squad === squad)) {
        activeSquad = squad;
        render();
      }
    }
  });
})();
