(function (root) {
  'use strict';
  const E = root.GameEngine || (typeof require === 'function' && require('./engine.js'));
  const key = (q, r) => `${q},${r}`;
  const byDistance = (a, b) => a.distance - b.distance || a.q - b.q || a.r - b.r;

  function setup(view) {
    if (view.phase !== 'setup' || view.side !== 'humanoid') throw new Error('AI setup is not available.');
    const candidates = [];
    for (let q = 0; q < E.WIDTH; q++) {
      for (let r = 0; r < E.HEIGHT; r++) {
        const distance = Math.min(...[{ q: 6, r: 3 }, { q: 7, r: 3 }, { q: 6, r: 4 }].map(c => E.distance(c, { q, r })));
        if (distance <= 18 && !['city', 'rough'].includes(E.terrain(q, r))) candidates.push({ q, r, distance });
      }
    }
    candidates.sort(byDistance);
    const actions = [], forts = [];
    for (const u of view.units.filter(u => u.side === 'humanoid' && u.type === 'fort')) {
      const hex = candidates.shift();
      forts.push(hex);
      actions.push({ type: 'place', id: u.id, ...hex });
    }
    let warriorIndex = 0;
    for (const u of view.units.filter(u => u.side === 'humanoid' && u.type !== 'fort')) {
      const hex = u.type === 'warrior' ? forts[Math.floor(warriorIndex++ / 2) % forts.length] : candidates.shift();
      actions.push({ type: 'place', id: u.id, ...hex });
      if (u.type === 'warrior') actions.push({ type: 'shelter', id: u.id });
    }
    return actions;
  }
  function drops(view) {
    if (!E.isDropPhase(view)) return [];
    const squads = new Set(view.units.filter(u => u.side === view.side && u.q === null).map(u => u.squad));
    const orders = [];
    for (let r = E.HEIGHT - 2; r >= 0 && orders.length < squads.size; r--) {
      const start = { q: 2, r };
      if (E.planMiDrop(view, start, 0).valid) orders.push({ start, direction: 0 });
    }
    if (orders.length !== squads.size) throw new Error('No legal launch line for every squad.');
    return [...squads].sort().map((squad, i) => ({ squad, ...orders[i] }));
  }
  function movement(view, id) {
    if (E.isDropPhase(view)) return [];
    const u = view.units.find(item => item.id === id);
    if (!u || u.side !== view.side || !E.MOBILE.includes(u.type) || u.stunned ||
        ['wounded', 'killed'].includes(u.damage) || u.moved ||
        (u.side === 'humanoid' && ['worker', 'decoy'].includes(u.type))) return [];
    const enemies = view.units.filter(v => v.side !== u.side && v.q !== null);
    let targets;
    if (u.side === 'terran') {
      const objectives = enemies.filter(v => v.hidden || E.INSTALLATIONS.includes(v.type));
      targets = objectives.length ? objectives : enemies.filter(v => E.COMBATANTS.includes(v.type));
    } else {
      targets = enemies.filter(v => E.COMBATANTS.includes(v.type) && !['wounded', 'killed'].includes(v.damage));
    }
    if (!targets.length || (u.q !== null && targets.some(v => v.q === u.q && v.r === u.r))) return [];
    const budget = E.TYPES[u.type].move * 2 - u.spent;
    const visited = new Map(), queue = [];
    function offer(q, r, cost, path) {
      if (q < 0 || q >= E.WIDTH || r < 0 || r >= E.HEIGHT || cost > budget) return;
      const name = key(q, r);
      if (visited.has(name) && visited.get(name).cost <= cost) return;
      const entry = { q, r, cost, path };
      visited.set(name, entry); queue.push(entry);
    }
    if (u.q === null) {
      for (let q = 0; q < E.WIDTH; q++) offer(q, E.HEIGHT - 1, E.moveCost(u.type, null, { q, r: E.HEIGHT - 1 }), [{ q, r: E.HEIGHT - 1 }]);
    } else {
      offer(u.q, u.r, 0, []);
    }
    while (queue.length) {
      queue.sort((a, b) => a.cost - b.cost);
      const here = queue.shift();
      if (visited.get(key(here.q, here.r)) !== here) continue;
      for (const [dq, dr] of E.DIRECTIONS) {
        const next = { q: here.q + dq, r: here.r + dr };
        offer(next.q, next.r, here.cost + E.moveCost(u.type, here, next), [...here.path, next]);
      }
    }
    const choices = [...visited.values()].filter(hex => {
      if (!hex.path.length) return u.q !== null;
      if (u.side !== 'humanoid') return true;
      return view.units.filter(v => v.side === 'humanoid' && ['warrior', 'worker'].includes(v.type) &&
        v.id !== u.id && v.q === hex.q && v.r === hex.r).length < 6;
    }).map(hex => ({ ...hex, distance: Math.min(...targets.map(t => E.distance(hex, t))) }));
    choices.sort(byDistance);
    return choices.length ? choices[0].path : [];
  }
  function attacks(view) {
    const groups = new Map();
    for (const u of view.units) {
      if (!E.canCloseAttack(u, view.side)) continue;
      const name = key(u.q, u.r);
      if (!groups.has(name)) groups.set(name, []);
      groups.get(name).push(u);
    }
    const result = [];
    for (const attackers of groups.values()) {
      const a = attackers[0];
      const enemies = view.units.filter(u => u.side !== view.side && u.q === a.q && u.r === a.r &&
        !u.defended && (u.sheltered || E.COMBATANTS.includes(u.type)));
      const protectedUnits = enemies.filter(u => u.sheltered);
      const defenders = protectedUnits.length ? protectedUnits : enemies.filter(u => !u.sheltered);
      if (!defenders.length) continue;
      const attack = attackers.reduce((n, u) => n + E.TYPES[u.type].attack, 0);
      const defense = protectedUnits.length ? 9 : defenders.reduce((n, u) => n + E.TYPES[u.type].defense, 0);
      if (E.oddsColumn(attack, defense) >= 0) result.push({ attackers: attackers.map(u => u.id), defenders: defenders.map(u => u.id) });
    }
    return result;
  }
  const api = { setup, drops, movement, attacks };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GameAI = api;
})(globalThis);
