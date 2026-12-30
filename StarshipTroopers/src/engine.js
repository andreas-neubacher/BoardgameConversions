(function (root) {
  'use strict';

  const WIDTH = 14;
  const HEIGHT = 14;
  const DIRECTIONS = [[1, 0], [0, 1], [-1, 1], [-1, 0], [0, -1], [1, -1]];
  const TYPES = {
    command: { side: 'terran', attack: 2, defense: 6, move: 10, label: 'Command' },
    marauder: { side: 'terran', attack: 4, defense: 6, move: 6, label: 'Marauder' },
    scout: { side: 'terran', attack: 2, defense: 3, move: 10, label: 'Scout' },
    warrior: { side: 'humanoid', attack: 2, defense: 3, move: 2, label: 'Warrior' },
    worker: { side: 'humanoid', attack: 0, defense: 1, move: 2, label: 'Worker' },
    decoy: { side: 'humanoid', move: 2, label: 'Decoy' },
    fort: { side: 'humanoid', label: 'Strongpoint' },
    power: { side: 'humanoid', points: 5, label: 'Power source' },
    comm: { side: 'humanoid', points: 7, label: 'Communications' },
    water: { side: 'humanoid', points: 15, label: 'Water supply' },
    heavyBeam: { side: 'humanoid', attack: 9, defense: 3, move: 2, range: 6, ranged: true, label: 'Heavy beam weapon' },
    heavyMissile: { side: 'humanoid', attack: 12, defense: 3, move: 2, range: 10, ranged: true, label: 'Heavy missile weapon' },
  };
  const INSTALLATIONS = ['power', 'comm', 'water'];
  const MOBILE = ['command', 'marauder', 'scout', 'warrior', 'worker', 'decoy', 'heavyBeam', 'heavyMissile'];
  const COMBATANTS = ['command', 'marauder', 'scout', 'warrior', 'worker', 'heavyBeam', 'heavyMissile'];
  const TERRAN_TABLE = [
    'MMMMM MDD', 'MMMMMDDD', 'MMM MDDDE', 'MMMD DDEE',
    'MMDD EEEE', 'MMD EEEEE', 'DD EEEEEE', 'DE EEEEEE',
  ].map(row => row.replaceAll(' ', '').split(''));
  const ALIEN_TABLE = [
    'MMMMMMSL', 'MMMMMSLH', 'MMMM SLHH',
    'MMMSL HWW', 'MMSL HHWK', 'MSLHHWKK', 'SLHWWKKK', 'LH WKKKKK',
  ].map(row => row.replaceAll(' ', '').split(''));
  const COLUMNS = [1 / 3, 1 / 2, 1, 2, 3, 4, 5, 6];
  const ARACHNID_RULES = Object.freeze({
    provisionalMap: Object.freeze({ width: WIDTH * 2, height: HEIGHT * 2 }),
    complexSize: 7,
    combatBrainsPerComplex: 5,
    primaryLength: 10,
    secondaryLengths: Object.freeze([5, 3]),
  });
  const SCENARIOS = {
    one: { id: 'one', label: 'Scenario One', turnLimit: 12, entry: 'drop', surfaceWarfare: true, ranged: true,
      setupLabel: 'Humanoid setup near the city; Terran Squad A drops on turn one.',
      victoryLabel: 'Standard Scenario One installation, warrior and worker scoring.' },
    three: { id: 'three', label: 'Scenario Three', turnLimit: 12, entry: 'drop', surfaceWarfare: true, ranged: true,
      setupLabel: 'Humanoid surface setup; Terrans drop in eligible non-rough hexes during turn one.',
      victoryLabel: 'Terrans win by destroying every installation or clearing all city and spaceport hexes at the end of turn 12. Humanoids win at 25 Terran casualties (heavy, wounded or killed) or if neither objective is met.' },
  };

  function fail(message) { throw new Error(message); }
  function at(unit, q, r) { return unit.alive && unit.q === q && unit.r === r; }
  function sameHex(a, b) { return a.q === b.q && a.r === b.r; }
  function inside(q, r) { return Number.isInteger(q) && Number.isInteger(r) && q >= 0 && q < WIDTH && r >= 0 && r < HEIGHT; }
  function distance(a, b) {
    const dq = a.q - b.q, dr = a.r - b.r;
    return (Math.abs(dq) + Math.abs(dr) + Math.abs(dq + dr)) / 2;
  }
  function terrain(q, r) {
    if ((q === 6 && r === 3) || (q === 7 && r === 3) || (q === 6 && r === 4)) return 'city';
    if ((q >= 1 && q <= 3 && r >= 3 && r <= 7) || (q >= 10 && r >= 5 && r <= 9)) return 'rough';
    if ((q >= 9 && r <= 2) || (q <= 2 && r >= 10)) return 'barren';
    return 'savanna';
  }
  function road(q, r) { return q === 6 || (r === 7 && q >= 3 && q <= 10); }
  function key(q, r) { return `${q},${r}`; }
  function insideMap(map, q, r) {
    return Number.isInteger(q) && Number.isInteger(r) && q >= 0 && q < map.width && r >= 0 && r < map.height;
  }
  function copy(value) { return JSON.parse(JSON.stringify(value)); }
  function createArachnidSetup(options = {}) {
    const width = options.width ?? ARACHNID_RULES.provisionalMap.width;
    const height = options.height ?? ARACHNID_RULES.provisionalMap.height;
    if (!Number.isInteger(width) || !Number.isInteger(height) || width <= WIDTH || height <= HEIGHT) {
      fail('The provisional Arachnid map must be larger than the Humanoid map.');
    }
    return {
      playable: false,
      provisional: true,
      map: { width, height, provisional: true },
      complexes: [],
      tunnels: [],
      damagedTunnelHexes: [],
      phase: null,
      turn: null,
      pendingRepairs: [],
      listeningDevices: [],
      listeningReports: [],
      capabilities: { tunnelRepair: true, tunnelConstruction: true, hngUnrepairableWreckage: false },
      engineers: [],
      population: [],
      activatedHng: [],
      breaches: [],
    };
  }
  function complexCells(id, origin, layout = 'circular', direction = 0, linearRoles = null) {
    if (!origin || !Number.isInteger(origin.q) || !Number.isInteger(origin.r)) fail('Choose a valid complex origin.');
    if (!Number.isInteger(direction) || direction < 0 || direction >= DIRECTIONS.length) fail('Choose a hex direction.');
    const cells = [];
    if (layout === 'circular') {
      cells.push({ id: `${id}:queen`, role: 'queen', q: origin.q, r: origin.r });
      cells.push({
        id: `${id}:master`, role: 'masterBrain',
        q: origin.q + DIRECTIONS[direction][0], r: origin.r + DIRECTIONS[direction][1],
      });
      for (let offset = 1; offset <= 5; offset++) {
        const [dq, dr] = DIRECTIONS[(direction + offset) % DIRECTIONS.length];
        cells.push({ id: `${id}:brain-${offset}`, role: 'combatBrain', q: origin.q + dq, r: origin.r + dr });
      }
    } else if (layout === 'linear') {
      const roles = linearRoles || [
        'combatBrain', 'combatBrain', 'combatBrain', 'combatBrain',
        'queen', 'masterBrain', 'combatBrain',
      ];
      const counts = roles.reduce((result, role) => {
        result[role] = (result[role] || 0) + 1;
        return result;
      }, {});
      if (roles.length !== ARACHNID_RULES.complexSize || counts.queen !== 1 ||
          counts.masterBrain !== 1 || counts.combatBrain !== ARACHNID_RULES.combatBrainsPerComplex) {
        fail('A linear complex needs one Queen, one Master Brain and five Combat Brains in any order.');
      }
      const [dq, dr] = DIRECTIONS[direction];
      roles.forEach((role, i) => cells.push({
        id: role === 'queen' ? `${id}:queen` : role === 'masterBrain' ? `${id}:master` : `${id}:brain-${i + 1}`,
        role, q: origin.q + dq * i, r: origin.r + dr * i,
      }));
    } else {
      fail('A complex must be circular or linear.');
    }
    return cells.map(cell => ({ ...cell, complexId: id }));
  }
  function arachnidCell(setup, id) {
    for (const complex of setup.complexes) {
      const found = complex.cells.find(cell => cell.id === id);
      if (found) return found;
    }
    fail('That Arachnid cell does not exist.');
  }
  function placeArachnidComplex(setup, id, origin, layout = 'circular', direction = 0, linearRoles = null) {
    if (!id || setup.complexes.some(complex => complex.id === id)) fail('Choose a unique complex identifier.');
    const cells = complexCells(id, origin, layout, direction, linearRoles);
    if (cells.some(cell => !insideMap(setup.map, cell.q, cell.r))) fail('The complex is outside the Arachnid map.');
    const occupied = new Set(setup.complexes.flatMap(complex => complex.cells.map(cell => key(cell.q, cell.r))));
    if (cells.some(cell => occupied.has(key(cell.q, cell.r)))) fail('Arachnid complexes cannot overlap.');
    if (cells.some(cell => setup.tunnels.some(tunnel => tunnel.path.some(hex => sameHex(cell, hex))))) {
      fail('An Arachnid complex cannot be placed on an existing tunnel.');
    }
    const complex = { id, layout, origin: { ...origin }, direction, cells };
    setup.complexes.push(complex);
    return complex;
  }
  function hexStep(from, to) {
    const dq = to.q - from.q, dr = to.r - from.r;
    let step = null, steps = null;
    for (const candidate of DIRECTIONS) {
      if (!candidate[0] && !candidate[1]) continue;
      if (dq * candidate[1] === dr * candidate[0] &&
          Math.sign(dq) === Math.sign(candidate[0]) && Math.sign(dr) === Math.sign(candidate[1])) {
        const divisor = candidate[0] ? dq / candidate[0] : dr / candidate[1];
        if (Number.isInteger(divisor) && divisor > 0) { step = candidate; steps = divisor; break; }
      }
      if (!dq && candidate[0] === 0 && dr / candidate[1] > 0 && Number.isInteger(dr / candidate[1])) {
        step = candidate; steps = dr / candidate[1]; break;
      }
      if (!dr && candidate[1] === 0 && dq / candidate[0] > 0 && Number.isInteger(dq / candidate[0])) {
        step = candidate; steps = dq / candidate[0]; break;
      }
    }
    if (!step) fail('Tunnel segments must follow one straight hex row.');
    return Array.from({ length: steps }, (_, i) => ({
      q: from.q + step[0] * (i + 1), r: from.r + step[1] * (i + 1),
    }));
  }
  function tunnelPath(from, to) {
    const path = [{ q: from.q, r: from.r }, ...hexStep(from, to)];
    return path;
  }
  function combatBrainOwner(setup, brainId) {
    const brain = arachnidCell(setup, brainId);
    if (brain.role !== 'combatBrain') fail('Only a Combat Brain cell owns a tunnel system.');
    return brain.complexId;
  }
  function assertTunnelPlacement(setup, ownerBrainId, path) {
    if (path.some(hex => !insideMap(setup.map, hex.q, hex.r))) fail('The tunnel leaves the Arachnid map.');
    const otherCell = setup.complexes.flatMap(complex => complex.cells).find(cell =>
      cell.id !== ownerBrainId && path.some(hex => sameHex(cell, hex)));
    if (otherCell) fail('A tunnel cannot pass through another complex cell.');
    const pathKeys = new Set(path.map(hex => key(hex.q, hex.r)));
    const collision = setup.tunnels.find(tunnel => tunnel.ownerBrainId !== ownerBrainId &&
      tunnel.path.some(hex => pathKeys.has(key(hex.q, hex.r))));
    if (collision) fail('Tunnel systems belonging to different Combat Brain cells cannot intersect.');
  }
  function addPrimaryTunnel(setup, brainId, end) {
    combatBrainOwner(setup, brainId);
    if (setup.tunnels.some(tunnel => tunnel.ownerBrainId === brainId && tunnel.kind === 'primary')) {
      fail('A Combat Brain cell has exactly one primary tunnel segment.');
    }
    const brain = arachnidCell(setup, brainId);
    const path = tunnelPath(brain, end);
    if (path.length - 1 !== ARACHNID_RULES.primaryLength) {
      fail('A primary tunnel segment must be ten hexes long.');
    }
    assertTunnelPlacement(setup, brainId, path);
    const tunnel = {
      id: `${brainId}:primary`, kind: 'primary', ownerBrainId: brainId,
      complexId: brain.complexId, path,
    };
    setup.tunnels.push(tunnel);
    return tunnel;
  }
  function addSecondaryTunnel(setup, brainId, start, end) {
    combatBrainOwner(setup, brainId);
    const owned = setup.tunnels.filter(tunnel => tunnel.ownerBrainId === brainId);
    const primary = owned.find(tunnel => tunnel.kind === 'primary');
    if (!primary) fail('Add the primary tunnel segment before secondary segments.');
    const secondary = owned.filter(tunnel => tunnel.kind === 'secondary');
    const path = tunnelPath(start, end);
    const length = path.length;
    if (!ARACHNID_RULES.secondaryLengths.includes(length)) {
      fail('Secondary tunnel segments must be either five or three hexes long.');
    }
    const brain = arachnidCell(setup, brainId);
    if (path.some(hex => sameHex(hex, brain))) {
      fail('Secondary tunnel segments cannot connect directly to the parent Combat Brain.');
    }
    const countAtLength = secondary.filter(tunnel => tunnel.length === length).length;
    if ((length === 5 && countAtLength >= 1) || (length === 3 && countAtLength >= 2)) {
      fail('A system permits one five-hex and up to two three-hex secondary segments.');
    }
    const ownedHexes = new Set(owned.flatMap(tunnel => tunnel.path.map(hex => key(hex.q, hex.r))));
    if (!path.some(hex => ownedHexes.has(key(hex.q, hex.r)))) {
      fail('A secondary tunnel must intersect its Combat Brain tunnel system.');
    }
    assertTunnelPlacement(setup, brainId, path);
    const tunnel = {
      id: `${brainId}:secondary-${secondary.length + 1}`, kind: 'secondary',
      ownerBrainId: brainId, complexId: arachnidCell(setup, brainId).complexId, length, path,
    };
    setup.tunnels.push(tunnel);
    return tunnel;
  }
  function setupArachnidEngineer(setup, id, brainId, position) {
    const brain = arachnidCell(setup, brainId);
    if (brain.role !== 'combatBrain') fail('An Engineer must be assigned to a Combat Brain cell.');
    if (brain.destroyed) fail('A destroyed Combat Brain cannot receive an Engineer.');
    if (!id || setup.engineers.some(engineer => engineer.id === id) ||
        setup.population.some(unit => unit.id === id)) fail('Choose a unique Arachnid unit identifier.');
    if (setup.engineers.some(engineer => engineer.brainId === brainId)) {
      fail('A Combat Brain may be assigned at most one Engineer.');
    }
    if (!position || !reachableArachnidTunnelHexes(setup, brainId).some(hex => sameHex(hex, position))) {
      fail('An Engineer must start on an intact connected tunnel hex.');
    }
    const engineer = {
      id, type: 'engineer', brainId, complexId: brain.complexId,
      q: position.q, r: position.r, underground: true, alive: true,
      specialAction: null, specialActionTurn: null,
    };
    setup.engineers.push(engineer);
    return engineer;
  }
  function addArachnidPopulation(setup, brainId, force = {}) {
    const brain = arachnidCell(setup, brainId);
    if (brain.role !== 'combatBrain') fail('Population may be assigned only to a Combat Brain.');
    if (brain.destroyed) fail('Destroyed Combat Brains cannot receive population.');
    const allowed = ['warrior', 'worker', 'heavyWeapon'];
    if (Object.keys(force).some(type => !allowed.includes(type))) fail('Unknown Arachnid population type.');
    for (const type of allowed) {
      if (force[type] !== undefined && (!Number.isInteger(force[type]) || force[type] < 0)) {
        fail('Arachnid population counts must be non-negative integers.');
      }
    }
    const planned = [];
    for (const type of allowed) {
      const sameType = setup.population.filter(unit => unit.brainId === brainId && unit.type === type).length;
      for (let index = 0; index < (force[type] || 0); index++) {
        const id = `${brainId}:${type}:${sameType + index + 1}`;
        if (setup.engineers.some(engineer => engineer.id === id) ||
            setup.population.some(unit => unit.id === id)) {
          fail('Arachnid population and Engineer identifiers must be unique.');
        }
        planned.push({
          id, type, side: 'arachnid',
          brainId, complexId: brain.complexId, alive: true, damage: null, stunned: false,
          location: 'brain', underground: true, q: brain.q, r: brain.r,
        });
      }
    }
    const added = planned;
    setup.population.push(...added);
    return added.map(copy);
  }
  function resolveCombatBrainDestruction(setup, brainId) {
    const brain = arachnidCell(setup, brainId);
    if (brain.role !== 'combatBrain') fail('Only a Combat Brain may be resolved as destroyed here.');
    const firstResolution = brain.destroyed !== true;
    brain.destroyed = true;
    const destroyedTypes = ['warrior', 'worker', 'heavyWeapon'];
    const newlyKilled = [];
    for (const unit of setup.population.filter(item =>
      item.brainId === brainId && destroyedTypes.includes(item.type) && item.alive)) {
      unit.alive = false;
      newlyKilled.push(unit.id);
    }
    return {
      brainId,
      firstResolution,
      destroyedPopulation: newlyKilled,
    };
  }
  function resolveActivatedHng(setup, hex) {
    if (!insideMap(setup.map, hex.q, hex.r)) fail('Choose an on-map HNG activation hex.');
    const primary = setup.tunnels.find(tunnel => tunnel.kind === 'primary' &&
      tunnel.intact !== false && tunnel.path[1] && sameHex(tunnel.path[1], hex) &&
      distance(arachnidCell(setup, tunnel.ownerBrainId), hex) === 1);
    const tunnelOwners = setup.tunnels.filter(tunnel =>
      tunnel.ownerBrainId && intactTunnelHexes(tunnel).some(candidate => sameHex(candidate, hex)))
      .map(tunnel => tunnel.ownerBrainId);
    if (!tunnelOwners.length || isArachnidTunnelHexDestroyed(setup, hex)) {
      fail('HNG effects require a valid intact tunnel hex.');
    }
    if (setup.activatedHng.some(record => sameHex(record, hex))) {
      return { q: hex.q, r: hex.r, firstActivation: false, killed: [], brainDestroyed: null };
    }
    setup.activatedHng.push({ q: hex.q, r: hex.r });
    const killed = [];
    for (const engineer of setup.engineers.filter(item =>
      item.alive && item.underground && sameHex(item, hex))) {
      engineer.alive = false;
      killed.push(engineer.id);
    }
    for (const unit of setup.population.filter(item =>
      item.alive && item.location === 'tunnel' && ['warrior', 'worker'].includes(item.type) &&
      sameHex(item, hex))) {
      unit.alive = false;
      killed.push(unit.id);
    }
    let brainDestroyed = null;
    if (primary && !isArachnidTunnelHexDestroyed(setup, hex)) {
      const result = resolveCombatBrainDestruction(setup, primary.ownerBrainId);
      if (result.firstResolution) {
        brainDestroyed = primary.ownerBrainId;
        killed.push(...result.destroyedPopulation);
      }
      for (const ownedEngineer of setup.engineers.filter(item =>
        item.brainId === primary.ownerBrainId && item.alive)) {
        ownedEngineer.alive = false;
        if (!killed.includes(ownedEngineer.id)) killed.push(ownedEngineer.id);
      }
    }
    return { q: hex.q, r: hex.r, firstActivation: true, killed: [...new Set(killed)], brainDestroyed };
  }
  function beginArachnidSpecialFunctionPhase(setup, turn) {
    if (!Number.isInteger(turn) || turn < 1) fail('Arachnid special phases require an explicit positive turn.');
    if (setup.phase === 'arachnid-special') fail('The Arachnid special function phase is already active.');
    if (setup.turn !== null && turn <= setup.turn) {
      fail('An Arachnid special function phase cannot repeat or move backwards in turn order.');
    }
    setup.turn = turn;
    setup.phase = 'arachnid-special';
    for (const engineer of setup.engineers) {
      if (engineer.specialActionTurn !== turn) {
        engineer.specialActionTurn = turn;
        engineer.specialAction = null;
        engineer.specialActions = [];
      }
      engineer.specialPhaseStart = { q: engineer.q, r: engineer.r };
    }
    return { turn, phase: setup.phase };
  }
  function activeArachnidSpecialFunctionPhase(setup) {
    if (setup.phase !== 'arachnid-special' || !Number.isInteger(setup.turn)) {
      fail('This action requires the active Arachnid special function phase.');
    }
  }
  function reserveEngineerSpecialAction(setup, engineer, action) {
    activeArachnidSpecialFunctionPhase(setup);
    if (engineer.specialActionTurn !== setup.turn) {
      engineer.specialActionTurn = setup.turn;
      engineer.specialAction = null;
    }
    const actions = engineer.specialActions || (engineer.specialAction ? [engineer.specialAction] : []);
    if (action === 'repair' && actions.length) {
      fail('An Engineer cannot perform another special function action in this phase.');
    }
    if (actions.includes('repair')) {
      fail('An Engineer cannot perform another special function action in this phase.');
    }
    if (action === 'construction' && actions.includes('construction')) {
      fail('An Engineer may construct at most one tunnel segment in a special phase.');
    }
    engineer.specialActions = [...actions, action];
    engineer.specialAction = action;
  }
  function intactTunnelHexes(tunnel) {
    if (tunnel.intact === false) return [];
    return tunnel.kind === 'primary' ? tunnel.path.slice(1) : [...tunnel.path];
  }
  function isArachnidTunnelHexDestroyed(setup, hex) {
    return (setup.damagedTunnelHexes || []).some(damaged => sameHex(damaged, hex));
  }
  function intactTunnelNetworkHexes(setup, ownerBrainId = null) {
    const seen = new Map();
    for (const tunnel of setup.tunnels.filter(item =>
      item.intact !== false && (!ownerBrainId || item.ownerBrainId === ownerBrainId))) {
      for (const hex of intactTunnelHexes(tunnel)) {
        if (!isArachnidTunnelHexDestroyed(setup, hex)) seen.set(key(hex.q, hex.r), hex);
      }
    }
    return [...seen.values()];
  }
  function groundListeningDistance(setup, origin) {
    if (!origin || !insideMap(setup.map, origin.q, origin.r)) {
      fail('Ground Listening requires a valid on-map origin.');
    }
    const nearest = intactTunnelNetworkHexes(setup)
      .map(hex => distance(origin, hex))
      .filter(range => range <= 4)
      .reduce((minimum, range) => Math.min(minimum, range), Infinity);
    return Number.isFinite(nearest) ? { detected: true, distance: nearest } : { detected: false };
  }
  function activateGroundListeningDevice(setup, unit, turn, authorization) {
    if (!authorization || authorization.unitId !== unit?.id || authorization.turn !== turn ||
        authorization.allowed !== true) {
      fail('Ground Listening activation requires explicit unit and turn authorization.');
    }
    if (!Number.isInteger(turn) || turn < 1) fail('Ground Listening activation requires an explicit turn.');
    if (setup.turn !== null && turn <= setup.turn) {
      fail('Ground Listening cannot be activated during or after the Arachnid special phase for that turn.');
    }
    if (!unit || unit.side !== 'terran' || !['command', 'marauder', 'scout'].includes(unit.type) ||
        !functional(unit) || unit.hasListeningDevice !== true ||
        !insideMap(setup.map, unit.q, unit.r)) {
      fail('Only a functional on-map Mobile Infantry unit carrying one Listening Device may activate it.');
    }
    if ((setup.listeningDevices || []).some(device =>
      device.unitId === unit.id && device.turn === turn && device.active)) {
      fail('A Listening Device may be activated only once per unit per turn.');
    }
    const device = {
      id: `${unit.id}:ld:${turn}:${setup.listeningDevices.length}`,
      unitId: unit.id, q: unit.q, r: unit.r, turn, active: true,
    };
    setup.listeningDevices.push(device);
    return { ...groundListeningDistance(setup, device), deviceId: device.id, turn };
  }
  function groundListeningChangeReports(setup, turn) {
    if (setup.phase !== null || setup.turn !== turn) {
      fail('Ground Listening monitoring reports are generated only by phase completion.');
    }
    const changes = [];
    for (const repair of setup.pendingRepairs.filter(item =>
      item.turn === turn && item.phase === 'completed')) {
      changes.push({ kind: 'repair', hexes: [{ q: repair.q, r: repair.r }] });
    }
    for (const tunnel of setup.tunnels.filter(item =>
      item.kind === 'constructed' && item.constructedTurn === turn)) {
      const newHexes = (tunnel.newHexes || tunnel.path.slice(1));
      changes.push({ kind: 'construction', id: tunnel.id, hexes: newHexes });
    }
    for (const device of setup.listeningDevices.filter(item => item.active && item.turn === turn)) {
      for (const change of changes) {
        const nearest = change.hexes.map(hex => distance(device, hex)).reduce(
          (minimum, range) => Math.min(minimum, range), Infinity
        );
        if (nearest > 4) continue;
        const report = {
          deviceId: device.id, turn, kind: change.kind, detected: true, distance: nearest,
          changeId: change.id || `${change.kind}:${change.hexes.map(hex => key(hex.q, hex.r)).join('|')}`,
        };
        if (!setup.listeningReports.some(existing =>
          existing.deviceId === report.deviceId && existing.turn === report.turn &&
          existing.changeId === report.changeId)) {
          setup.listeningReports.push(report);
        }
      }
    }
    return setup.listeningReports.filter(report => report.turn === turn).map(report => {
      const { changeId, ...publicReport } = report;
      return publicReport;
    });
  }
  function addTunnelEdges(neighbors, tunnel, destroyed) {
    const hexes = intactTunnelHexes(tunnel).filter(hex => !destroyed(hex));
    for (const hex of hexes) {
      const hexKey = key(hex.q, hex.r);
      if (!neighbors.has(hexKey)) neighbors.set(hexKey, new Set());
    }
    for (let i = 1; i < hexes.length; i++) {
      if (distance(hexes[i - 1], hexes[i]) !== 1) continue;
      const from = key(hexes[i - 1].q, hexes[i - 1].r), to = key(hexes[i].q, hexes[i].r);
      neighbors.get(from).add(to);
      neighbors.get(to).add(from);
    }
  }
  function arachnidTunnelEdgeExists(setup, ownerBrainId, from, to) {
    return setup.tunnels.some(tunnel => tunnel.ownerBrainId === ownerBrainId &&
      intactTunnelHexes(tunnel).some((hex, index, path) =>
        (sameHex(hex, from) && path[index + 1] && sameHex(path[index + 1], to)) ||
        (sameHex(hex, to) && path[index + 1] && sameHex(path[index + 1], from))));
  }
  function reachableArachnidTunnelHexes(setup, brainId) {
    combatBrainOwner(setup, brainId);
    const brain = arachnidCell(setup, brainId);
    const owned = setup.tunnels.filter(tunnel => tunnel.ownerBrainId === brainId && tunnel.intact !== false);
    const neighbors = new Map();
    const connect = (from, to) => {
      const fromKey = key(from.q, from.r), toKey = key(to.q, to.r);
      if (!neighbors.has(fromKey)) neighbors.set(fromKey, new Set());
      if (!neighbors.has(toKey)) neighbors.set(toKey, new Set());
      neighbors.get(fromKey).add(toKey);
      neighbors.get(toKey).add(fromKey);
    };
    for (const tunnel of owned) {
      addTunnelEdges(neighbors, tunnel, hex => isArachnidTunnelHexDestroyed(setup, hex));
      const hexes = intactTunnelHexes(tunnel);
      const first = hexes.find(hex => !isArachnidTunnelHexDestroyed(setup, hex));
      if (tunnel.kind === 'primary' && first && distance(brain, first) === 1) connect(brain, first);
    }
    const startKey = key(brain.q, brain.r);
    const pending = [startKey];
    const visited = new Set([startKey]);
    while (pending.length) {
      const current = pending.shift();
      for (const next of neighbors.get(current) || []) {
        if (!visited.has(next)) {
          visited.add(next);
          pending.push(next);
        }
      }
    }
    return [...visited]
      .filter(hexKey => hexKey !== startKey)
      .map(hexKey => {
        const [q, r] = hexKey.split(',').map(Number);
        return { q, r };
      })
      .sort((left, right) => left.q - right.q || left.r - right.r);
  }
  function reachableEngineerTunnelHexes(setup, engineer) {
    const ownedKeys = new Set(intactTunnelNetworkHexes(setup, engineer.brainId)
      .map(hex => key(hex.q, hex.r)));
    const adjacentKeys = new Map();
    for (const tunnel of setup.tunnels.filter(item =>
      item.ownerBrainId === engineer.brainId && item.intact !== false)) {
      addTunnelEdges(adjacentKeys, tunnel, hex => isArachnidTunnelHexDestroyed(setup, hex));
    }
    const start = key(engineer.q, engineer.r);
    if (!ownedKeys.has(start)) return [];
    const pending = [start], visited = new Set([start]);
    while (pending.length) {
      for (const next of adjacentKeys.get(pending.shift()) || []) {
        if (!visited.has(next)) {
          visited.add(next);
          pending.push(next);
        }
      }
    }
    return [...visited].map(hexKey => {
      const [q, r] = hexKey.split(',').map(Number);
      return { q, r };
    }).sort((left, right) => left.q - right.q || left.r - right.r);
  }
  function destroyArachnidTunnelHex(setup, hex) {
    if (!insideMap(setup.map, hex.q, hex.r)) fail('Choose a tunnel hex on the Arachnid map.');
    const tunnelHexes = setup.tunnels.flatMap(tunnel =>
      intactTunnelHexes(tunnel).map(candidate => ({ tunnel, candidate })));
    const matches = tunnelHexes.filter(({ candidate }) => sameHex(candidate, hex));
    if (!matches.length) fail('There is no tunnel hex at that location.');
    if (!isArachnidTunnelHexDestroyed(setup, hex)) {
      setup.damagedTunnelHexes = setup.damagedTunnelHexes || [];
      setup.damagedTunnelHexes.push({ q: hex.q, r: hex.r });
    }
    for (const engineer of setup.engineers || []) {
      if (sameHex(engineer, hex) && engineer.alive) engineer.alive = false;
    }
    for (const unit of setup.population || []) {
      if (unit.alive && unit.location === 'tunnel' && sameHex(unit, hex)) unit.alive = false;
    }
    setup.breaches = (setup.breaches || []).filter(breach => !sameHex(breach, hex));
    return { q: hex.q, r: hex.r, destroyed: true, segmentCount: matches.length };
  }
  function beginArachnidTunnelRepair(setup, engineerId, target) {
    activeArachnidSpecialFunctionPhase(setup);
    const engineer = setup.engineers.find(item => item.id === engineerId);
    if (!engineer || !engineer.alive) fail('That Engineer is not available for repair.');
    if (engineer.specialActionTurn === setup.turn && engineer.specialAction) {
      fail('An Engineer cannot perform another special function action in this phase.');
    }
    if (!target || !isArachnidTunnelHexDestroyed(setup, target)) {
      fail('Choose a destroyed tunnel hex to repair.');
    }
    const owners = setup.tunnels.filter(tunnel =>
      intactTunnelHexes(tunnel).some(hex => sameHex(hex, target))).map(tunnel => tunnel.ownerBrainId);
    if (!owners.includes(engineer.brainId)) fail('An Engineer may repair only its parent tunnel system.');
    if (!arachnidTunnelEdgeExists(setup, engineer.brainId, engineer, target)) {
      fail('The Engineer and target must share an actual same-system tunnel edge.');
    }
    if (!engineer.specialPhaseStart || !sameHex(engineer, engineer.specialPhaseStart)) {
      fail('The Engineer must be in its start-of-phase tunnel hex to initiate repair.');
    }
    if (!reachableEngineerTunnelHexes(setup, engineer).some(hex => sameHex(hex, engineer))) {
      fail('The Engineer must start repair on an intact connected tunnel hex.');
    }
    reserveEngineerSpecialAction(setup, engineer, 'repair');
    const repair = { engineerId, brainId: engineer.brainId, q: target.q, r: target.r,
      startQ: engineer.q, startR: engineer.r, turn: setup.turn, phase: 'started' };
    setup.pendingRepairs.push(repair);
    return { ...repair };
  }
  function constructArachnidTunnel(setup, engineerId, direction, length) {
    activeArachnidSpecialFunctionPhase(setup);
    if (!Number.isInteger(direction) || direction < 0 || direction >= DIRECTIONS.length) {
      fail('Choose a valid tunnel construction direction.');
    }
    if (![1, 2].includes(length)) fail('An Engineer constructs a new straight tunnel segment of one or two hexes.');
    const engineer = setup.engineers.find(item => item.id === engineerId);
    if (!engineer || !engineer.alive) fail('That Engineer is not available for construction.');
    if (!engineer.underground) fail('Only an underground Engineer may construct a tunnel.');
    if (!engineer.specialPhaseStart || !sameHex(engineer, engineer.specialPhaseStart)) {
      fail('Construction must start from the Engineer position at the start of the special phase.');
    }
    if (!reachableEngineerTunnelHexes(setup, engineer).some(hex => sameHex(hex, engineer))) {
      fail('The Engineer must construct from an intact occupied tunnel hex.');
    }
    const [dq, dr] = DIRECTIONS[direction];
    const added = Array.from({ length }, (_, index) => ({
      q: engineer.q + dq * (index + 1), r: engineer.r + dr * (index + 1),
    }));
    const path = [{ q: engineer.q, r: engineer.r }, ...added];
    if (added.some(hex => isArachnidTunnelHexDestroyed(setup, hex))) {
      fail('Construction cannot use a destroyed tunnel hex; repair that hex first.');
    }
    const existingOwnHexes = new Set(setup.tunnels
      .filter(tunnel => tunnel.ownerBrainId === engineer.brainId)
      .flatMap(tunnel => intactTunnelHexes(tunnel))
      .map(hex => key(hex.q, hex.r)));
    const newHexes = added.filter(hex => !existingOwnHexes.has(key(hex.q, hex.r)));
    if (!newHexes.length) {
      fail('Construction must add at least one new tunnel hex.');
    }
    if (added.some(hex => setup.complexes.some(complex =>
      complex.cells.some(cell => sameHex(cell, hex))))) {
      fail('Construction cannot connect to a Brain or Queen complex cell.');
    }
    assertTunnelPlacement(setup, engineer.brainId, path);
    reserveEngineerSpecialAction(setup, engineer, 'construction');
    const constructed = {
      id: `${engineer.id}:constructed-${setup.turn}`,
      kind: 'constructed', ownerBrainId: engineer.brainId, complexId: engineer.complexId,
      length, path, newHexes, constructedTurn: setup.turn,
    };
    setup.tunnels.push(constructed);
    return copy(constructed);
  }
  function finishArachnidSpecialFunctionPhase(setup) {
    activeArachnidSpecialFunctionPhase(setup);
    const interrupted = [];
    for (const repair of setup.pendingRepairs.filter(item => item.turn === setup.turn && item.phase === 'started')) {
      const engineer = setup.engineers.find(item => item.id === repair.engineerId);
      const start = { q: repair.startQ, r: repair.startR };
      const valid = engineer && engineer.alive && sameHex(engineer, start) &&
        !isArachnidTunnelHexDestroyed(setup, start) &&
        isArachnidTunnelHexDestroyed(setup, repair) &&
        arachnidTunnelEdgeExists(setup, repair.brainId, start, repair);
      if (valid) {
        setup.damagedTunnelHexes = setup.damagedTunnelHexes.filter(hex => !sameHex(hex, repair));
        repair.phase = 'completed';
      } else {
        repair.phase = 'interrupted';
        interrupted.push({ q: repair.q, r: repair.r });
      }
    }
    setup.phase = null;
    for (const engineer of setup.engineers) engineer.specialPhaseStart = null;
    const listeningReports = groundListeningChangeReports(setup, setup.turn);
    return { turn: setup.turn, phase: setup.phase, interrupted, listeningReports, repaired: setup.pendingRepairs
      .filter(item => item.turn === setup.turn && item.phase === 'completed')
      .map(item => ({ q: item.q, r: item.r })) };
  }
  function isArachnidTunnelHexIsolated(setup, brainId, hex) {
    combatBrainOwner(setup, brainId);
    const belongs = setup.tunnels.some(tunnel => tunnel.ownerBrainId === brainId &&
      intactTunnelHexes(tunnel).some(candidate => sameHex(candidate, hex)));
    if (!belongs) fail('That tunnel hex does not belong to the requested Combat Brain system.');
    if (isArachnidTunnelHexDestroyed(setup, hex)) fail('That tunnel hex is destroyed, not intact but isolated.');
    return !reachableArachnidTunnelHexes(setup, brainId).some(candidate => sameHex(candidate, hex));
  }
  function moveArachnidEngineer(setup, engineerId, destination) {
    if (setup.phase === 'arachnid-special') {
      fail('Engineers cannot move during the Arachnid special function phase.');
    }
    const engineer = setup.engineers.find(item => item.id === engineerId);
    if (!engineer || !engineer.alive) fail('That Engineer is not available.');
    if (!engineer.underground) fail('A surfaced Engineer cannot use tunnel movement.');
    const reachable = reachableEngineerTunnelHexes(setup, engineer);
    if (!reachable.some(hex => sameHex(hex, destination))) {
      fail('An Engineer can move only through its connected intact parent tunnel system.');
    }
    engineer.q = destination.q; engineer.r = destination.r;
    return engineer;
  }
  function createArachnidBreach(setup, engineerId, disclose = false) {
    activeArachnidSpecialFunctionPhase(setup);
    const engineer = setup.engineers.find(item => item.id === engineerId);
    if (!engineer || !engineer.alive) fail('That Engineer is not available.');
    if (!engineer.underground) fail('Only an underground Engineer may create a breach.');
    const reachable = reachableEngineerTunnelHexes(setup, engineer);
    if (!reachable.some(hex => sameHex(hex, engineer))) fail('An Engineer must occupy an intact tunnel hex to breach.');
    if (setup.breaches.some(breach => sameHex(breach, engineer))) fail('This tunnel hex already contains a breach.');
    reserveEngineerSpecialAction(setup, engineer, 'breach');
    const breach = { q: engineer.q, r: engineer.r, revealed: disclose === true };
    setup.breaches.push(breach);
    return { ...breach };
  }
  function revealArachnidBreach(setup, hex, event) {
    const breach = setup.breaches.find(item => sameHex(item, hex));
    if (!breach) fail('There is no breach in that hex.');
    if (!event || !['terran-passage', 'arachnid-passage', 'special-talent'].includes(event.type)) {
      fail('Choose a source-verified breach reveal trigger.');
    }
    if (event.type === 'terran-passage') {
      const unit = event.unit;
      if (!unit || unit.side !== 'terran' || unit.alive === false || unit.stunned ||
          ![event.from, event.to].some(position => position && sameHex(position, breach)) ||
          !functional(unit)) {
        fail('A functional Terran must enter or pass through the breach hex.');
      }
    }
    if (event.type === 'arachnid-passage') {
      if (!event.unit || event.unit.side !== 'arachnid' ||
          ![event.from, event.to].some(position => position && sameHex(position, breach))) {
        fail('An Arachnid unit must enter or exit the breach hex.');
      }
    }
    if (event.type === 'special-talent' &&
        (!event.specialTalent || !event.unit || event.unit.side !== 'terran' ||
          event.unit.alive === false || event.unit.stunned ||
          !functional(event.unit) || !insideMap(setup.map, event.unit.q, event.unit.r) ||
          distance(event.unit, breach) > 10)) {
      fail('A Special Talent must be within ten hexes of the breach.');
    }
    breach.revealed = true;
    return { q: breach.q, r: breach.r };
  }
  function validateArachnidSetup(setup) {
    for (const complex of setup.complexes) {
      const brains = complex.cells.filter(cell => cell.role === 'combatBrain');
      if (complex.cells.length !== ARACHNID_RULES.complexSize ||
          brains.length !== ARACHNID_RULES.combatBrainsPerComplex ||
          complex.cells.filter(cell => cell.role === 'queen').length !== 1 ||
          complex.cells.filter(cell => cell.role === 'masterBrain').length !== 1) {
        fail('Every Arachnid complex must have one Queen, one Master Brain and five Combat Brain cells.');
      }
      for (const brain of brains) {
        const owned = setup.tunnels.filter(tunnel => tunnel.ownerBrainId === brain.id);
        const primary = owned.filter(tunnel => tunnel.kind === 'primary');
        const secondary = owned.filter(tunnel => tunnel.kind === 'secondary');
        if (primary.length !== 1 || primary[0].path.length - 1 !== ARACHNID_RULES.primaryLength) {
          fail('Every Combat Brain must have one ten-hex primary tunnel segment.');
        }
        const lengths = secondary.map(tunnel => tunnel.length).sort();
        const fiveCount = lengths.filter(length => length === 5).length;
        const threeCount = lengths.filter(length => length === 3).length;
        if (lengths.some(length => !ARACHNID_RULES.secondaryLengths.includes(length)) ||
            fiveCount > 1 || threeCount > 2) {
          fail('Secondary tunnels allow one five-hex and up to two three-hex segments.');
        }
      }
    }
    return true;
  }
  function arachnidPlayerView(setup, side, revealed = {}) {
    if (side === 'arachnid') return copy(setup);
    if (side !== 'terran') fail('Arachnid private views are available only to Terrans and Arachnids.');
    const cellHexes = new Set((revealed.cellHexes || []).map(hex => key(hex.q, hex.r)));
    const tunnelHexes = new Set((revealed.tunnelHexes || []).map(hex => key(hex.q, hex.r)));
    const sortHexes = (left, right) => left.q - right.q || left.r - right.r;
    const uniqueAuthorized = (authorized) => {
      return [...authorized]
      .map(hexKey => {
        const [q, r] = hexKey.split(',').map(Number);
        return { q, r };
      })
      .sort(sortHexes);
    };
    const disclosedCells = uniqueAuthorized(cellHexes);
    const disclosedTunnelHexes = uniqueAuthorized(tunnelHexes);
    return {
      playable: false,
      provisional: true,
      map: { ...setup.map },
      cells: disclosedCells,
      tunnelHexes: disclosedTunnelHexes,
      breaches: [...(setup.breaches || [])]
        .filter(breach => breach.revealed)
        .map(breach => ({ q: breach.q, r: breach.r }))
        .sort(sortHexes),
      hng: [...(setup.activatedHng || [])]
        .map(marker => ({ q: marker.q, r: marker.r }))
        .sort(sortHexes),
    };
  }
  function moveCost(type, from, to) {
    const side = TYPES[type].side;
    if (from && road(from.q, from.r) && road(to.q, to.r) &&
        ((from.q === 6 && to.q === 6) || (from.r === 7 && to.r === 7))) {
      return side === 'terran' ? 2 : 1;
    }
    const t = terrain(to.q, to.r);
    if (t === 'rough') return 6;
    if (t === 'city') return side === 'terran' ? 6 : 1;
    if (t === 'barren' && side === 'humanoid') return 4;
    return 2;
  }
  function makeUnit(type, n) {
    return { id: `counter-${n}`, type, side: TYPES[type].side, q: null, r: null,
      alive: true, concealed: TYPES[type].side === 'humanoid' && type !== 'fort',
      sheltered: false, shelterRevealed: false, damage: null, stunned: false, spent: 0, moved: false,
      attacked: false, defended: false, squad: null, unitId: null, equipment: [], moveHistory: [] };
  }
  function assignTerranSquads(units) {
    for (const [type, perSquad, firstNumber] of [['command', 1, 1], ['scout', 1, 2], ['marauder', 7, 3]]) {
      units.filter(u => u.type === type).forEach((u, i) => {
        u.squad = String.fromCharCode(65 + Math.floor(i / perSquad));
        u.unitId = firstNumber + i % perSquad;
      });
    }
  }
  function newGame(mode, humanSide, scenario = 'one', surfaceWarfare = false) {
    if (!['hotseat', 'pve'].includes(mode)) fail('Invalid game mode.');
    if (!['terran', 'humanoid'].includes(humanSide)) fail('Invalid player side.');
    if (typeof scenario === 'boolean') { surfaceWarfare = scenario; scenario = 'one'; }
    if (!Object.hasOwn(SCENARIOS, scenario)) fail('Invalid scenario.');
    const scenarioRules = SCENARIOS[scenario];
    const variant = surfaceWarfare || scenarioRules.surfaceWarfare;
    const units = [];
    const forces = {
      command: 1, marauder: 7, scout: 1, warrior: 12, worker: 6,
      fort: 6, decoy: 4, power: 2, comm: 3, water: 1,
    };
    if (scenario === 'one') {
      forces.heavyBeam = 1;
      forces.heavyMissile = 2;
    }
    if (scenario === 'three') {
      forces.command = 6;
      forces.marauder = 42;
      forces.scout = 6;
      forces.heavyBeam = 1;
      forces.heavyMissile = 2;
    }
    for (const [type, count] of Object.entries(forces)) {
      for (let i = 1; i <= count; i++) units.push(makeUnit(type, units.length + 1));
    }
    assignTerranSquads(units);
    const marauders = units.filter(u => u.type === 'marauder');
    if (scenario === 'one') {
      ['NUC', 'NUC', 'HE', 'HE', 'HE'].forEach((item, i) => marauders[i % marauders.length].equipment.push(item));
      for (let i = 0; i < 6; i++) marauders[(i + 3) % marauders.length].equipment.push('DAP');
      for (let i = 0; i < 3; i++) marauders[(i + 5) % marauders.length].equipment.push('DAR');
    }
    if (scenario === 'three') {
      for (let section = 0; section < 6; section++) {
        const sectionMarauders = marauders.slice(section * 7, section * 7 + 7);
        ['HE', 'HE', 'DAR', 'DAP', 'DAP'].forEach((item, i) => sectionMarauders[i].equipment.push(item));
      }
    }
    const ids = units.map(u => u.id);
    for (let i = ids.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [ids[i], ids[j]] = [ids[j], ids[i]];
    }
    units.forEach((u, i) => { u.id = ids[i]; });
    return { version: 1, mode, humanSide, scenario, surfaceWarfare: variant, turn: 1, side: 'humanoid', phase: 'setup',
      units, currentMove: null, turnStart: {}, firedHexes: [], log: [], winner: null };
  }
  function unit(state, id) {
    const found = state.units.find(item => item.id === id);
    if (!found || !found.alive) fail('That counter is not available.');
    return found;
  }
  function unitsAt(state, q, r) { return state.units.filter(u => at(u, q, r)); }
  function functional(u) { return u.alive && !u.stunned && !['wounded', 'killed'].includes(u.damage); }
  function stacking(state, q, r) {
    return unitsAt(state, q, r).filter(u => ['warrior', 'worker'].includes(u.type)).length;
  }
  function setupPlace(state, id, q, r) {
    if (state.phase !== 'setup' || !inside(q, r)) fail('Choose a board hex during setup.');
    const u = unit(state, id);
    if (u.side !== 'humanoid') fail('Only Humanoid counters are placed during setup.');
    if (distance({ q, r }, { q: 6, r: 3 }) > 18 &&
        distance({ q, r }, { q: 7, r: 3 }) > 18 &&
        distance({ q, r }, { q: 6, r: 4 }) > 18) fail('Setup must be within 18 hexes of a city hex.');
    const here = unitsAt(state, q, r).filter(other => other.id !== id);
    if (u.type === 'fort' && (terrain(q, r) === 'city' || here.some(v => v.type === 'fort' || INSTALLATIONS.includes(v.type)))) {
      fail('A strongpoint cannot share a hex with another strongpoint or installation, or be placed in a city.');
    }
    if (INSTALLATIONS.includes(u.type) && (['city', 'rough'].includes(terrain(q, r)) || here.some(v => v.type === 'fort'))) {
      fail('Installations cannot be placed in city, rough, or strongpoint hexes.');
    }
    if (['warrior', 'worker'].includes(u.type) && here.filter(v => ['warrior', 'worker'].includes(v.type)).length >= 6) {
      fail('At most six Humanoid units may occupy a hex.');
    }
    if (u.type === 'fort' && u.q !== null) {
      for (const v of unitsAt(state, u.q, u.r)) { v.sheltered = false; v.shelterRevealed = false; }
    }
    u.q = q; u.r = r; u.sheltered = false; u.shelterRevealed = false;
  }
  function shelter(state, id, enabled) {
    const u = unit(state, id);
    if (state.side !== 'humanoid' || !['setup', 'movement'].includes(state.phase) ||
        !['warrior', 'worker'].includes(u.type) || u.q === null) fail('This unit cannot change strongpoint position now.');
    if (u.stunned || ['wounded', 'killed'].includes(u.damage)) fail('This unit cannot move.');
    if (state.phase === 'movement' && u.moved && state.currentMove !== id) fail('That unit has already finished moving.');
    const here = unitsAt(state, u.q, u.r);
    if (enabled && !here.some(v => v.type === 'fort')) fail('There is no strongpoint in this hex.');
    if (enabled && here.filter(v => v.sheltered && v.id !== id).length >= 4) fail('A strongpoint protects at most four units.');
    if (state.phase === 'movement' && state.currentMove !== id) {
      if (state.currentMove) state.units.find(v => v.id === state.currentMove).moved = true;
      state.currentMove = id;
    }
    u.sheltered = enabled;
    u.shelterRevealed = false;
  }
  function beginTerran(state) {
    state.side = 'terran'; state.phase = 'movement'; state.currentMove = null;
    state.turnStart = {};
    for (const u of state.units) {
      u.spent = 0; u.moved = false; u.attacked = false; u.defended = false;
      if (u.side === 'terran' && u.alive && u.q !== null) state.turnStart[u.id] = { q: u.q, r: u.r };
    }
  }
  function finishSetup(state) {
    if (state.phase !== 'setup') fail('Setup is already complete.');
    if (state.units.some(u => u.side === 'humanoid' && u.q === null)) fail('Place every Humanoid counter before starting.');
    beginTerran(state);
  }
  function move(state, id, q, r) {
    if (state.phase !== 'movement' || !inside(q, r)) fail('Choose a valid destination during movement.');
    const u = unit(state, id);
    if (u.side !== state.side || !MOBILE.includes(u.type) || !functional(u)) fail('This counter cannot move now.');
    if (u.moved && state.currentMove !== id) fail('That unit has already finished moving.');
    const from = u.q === null ? null : { q: u.q, r: u.r };
    if (isDropPhase(state)) fail('Deploy the squad using the initial drop.');
    if (from === null && (u.side !== 'terran' || state.turn !== 1 || r !== HEIGHT - 1)) {
      fail('Terran units enter along the southern edge in turn one.');
    }
    if (from && distance(from, { q, r }) !== 1) fail('Move one adjacent hex at a time.');
    const cost = moveCost(u.type, from, { q, r });
    if (u.spent + cost > TYPES[u.type].move * 2) fail('That unit has insufficient movement points.');
    if (state.currentMove && state.currentMove !== id) state.units.find(v => v.id === state.currentMove).moved = true;
    state.currentMove = id;
    u.moveHistory = u.moveHistory || [];
    u.moveHistory.push({ q: u.q, r: u.r, spent: u.spent, moved: u.moved, sheltered: u.sheltered, concealed: u.concealed });
    u.q = q; u.r = r; u.spent += cost; u.sheltered = false; u.shelterRevealed = false;
    if (u.side === 'humanoid' && unitsAt(state, q, r).some(v => v.side === 'terran' && functional(v))) {
      u.concealed = false;
      if (u.type === 'decoy') u.alive = false;
    }
  }
  function undoMove(state, id) {
    if (state.phase !== 'movement') fail('Moves can only be undone during movement.');
    const u = unit(state, id);
    if (!u.moveHistory?.length) fail('This unit has no move to undo.');
    const prior = u.moveHistory.pop();
    u.q = prior.q; u.r = prior.r; u.spent = prior.spent;
    u.moved = prior.moved; u.sheltered = prior.sheltered;
    u.concealed = prior.concealed;
    u.shelterRevealed = false;
    state.currentMove = u.moveHistory.length ? id : null;
    u.concealed = u.side === 'humanoid' ? u.concealed : u.concealed;
    return u;
  }
  function revealTerranHexes(state) {
    for (const u of state.units) {
      if (!u.alive || u.side !== 'humanoid' || u.q === null || u.type === 'fort' || u.sheltered) continue;
      if (unitsAt(state, u.q, u.r).some(v => v.side === 'terran')) {
        u.concealed = false;
        if (u.type === 'decoy') u.alive = false;
      }
    }
  }
  function finishMovement(state) {
    if (state.phase !== 'movement') fail('This is not the movement phase.');
    if (state.side === 'terran' && state.turn === 1 && state.units.some(u => u.side === 'terran' && u.alive && u.q === null)) {
      fail('All Terran units must enter on turn one.');
    }
    for (const u of state.units) {
      if (u.alive && u.q !== null && stacking(state, u.q, u.r) > 6) fail('A hex exceeds the Humanoid stacking limit.');
    }
    if (state.side === 'terran') revealTerranHexes(state);
    state.currentMove = null;
    if (isDropPhase(state)) {
      state.phase = 'combat';
      finishCombat(state);
      return;
    }
    state.phase = state.surfaceWarfare ? 'ranged' : 'combat';
  }
  function oddsColumn(attack, defense) {
    const ratio = attack / defense;
    let result = -1;
    for (let i = 0; i < COLUMNS.length; i++) if (ratio + 1e-10 >= COLUMNS[i]) result = i;
    return result;
  }
  const RESULT_LABELS = { M: 'Miss', D: 'Disrupted', E: 'Eliminated', S: 'Stunned', L: 'Light damage', H: 'Heavy damage', W: 'Wounded', K: 'Killed' };
  function previewUnit(state, id) {
    // Concealed counters omit alive in player views, which already exclude casualties.
    const u = state.units.find(v => v.id === id && v.alive !== false);
    if (!u) fail('That counter is not available.');
    return u;
  }
  function garrisonTarget(state, defenders) {
    if (!defenders.some(u => u.sheltered)) return false;
    const all = state.units.filter(u => u.alive !== false && sameHex(u, defenders[0]) && u.sheltered);
    if (all.length !== defenders.length || !all.every(u => defenders.includes(u))) {
      fail('Attack all protected units together, separately from units outside the strongpoint.');
    }
    return true;
  }
  function removeDefeatedStrongpoint(state, defenders) {
    const first = defenders[0];
    if (first.sheltered && defenders.every(u => !u.alive)) {
      const fort = unitsAt(state, first.q, first.r).find(u => u.type === 'fort');
      if (fort) fort.alive = false;
    }
  }
  function combatRolls(side, column, modifier) {
    const table = side === 'terran' ? TERRAN_TABLE : ALIEN_TABLE;
    return Array.from({ length: 6 }, (_, i) => {
      const die = i + 1;
      return { die, result: table[die + modifier][column] };
    });
  }
  function canCloseAttack(u, side) {
    return u.side === side && u.q !== null && COMBATANTS.includes(u.type) && u.type !== 'worker' &&
      !TYPES[u.type].ranged && !u.attacked && !u.stunned && !['heavy', 'wounded', 'killed'].includes(u.damage);
  }
  function combatPreview(state, attackerIds, defenderIds) {
    if (state.phase !== 'combat') fail('Attacks are only allowed during the combat phase.');
    if (!attackerIds.length || !defenderIds.length || new Set(attackerIds).size !== attackerIds.length ||
        new Set(defenderIds).size !== defenderIds.length) fail('Select distinct attackers and defenders.');
    const attackers = attackerIds.map(id => unit(state, id));
    const defenders = defenderIds.map(id => previewUnit(state, id));
    const hex = attackers[0];
    if (attackers.some(u => !canCloseAttack(u, state.side) || !sameHex(u, hex))) fail('An attacker is ineligible.');
    if (defenders.some(u => u.side === state.side || !(COMBATANTS.includes(u.type) || (u.hidden && u.sheltered)) || u.defended || !sameHex(u, hex))) {
      fail('A defender is ineligible or not in the same hex.');
    }
    const strength = attackers.reduce((n, u) => n + TYPES[u.type].attack, 0);
    const defense = garrisonTarget(state, defenders) ? 9 : defenders.reduce((n, u) => n + TYPES[u.type].defense, 0);
    const column = oddsColumn(strength, defense);
    if (column < 0) fail('Attack odds must be at least 1:3.');
    let modifier = 0;
    const land = terrain(hex.q, hex.r);
    if (land === 'city' || (land === 'rough' && state.side === 'terran')) modifier = -1;
    const rolls = combatRolls(state.side, column, modifier);
    return { strength, defense, column, odds: ['1:3', '1:2', '1:1', '2:1', '3:1', '4:1', '5:1', '6:1+'][column], modifier, rolls };
  }
  function attack(state, attackerIds, defenderIds, die) {
    if (!Number.isInteger(die) || die < 1 || die > 6) fail('The die must be between 1 and 6.');
    const { strength, defense, modifier, rolls } = combatPreview(state, attackerIds, defenderIds);
    const result = rolls[die - 1].result;
    const attackers = attackerIds.map(id => unit(state, id));
    const defenders = defenderIds.map(id => unit(state, id));
    const hex = attackers[0];
    for (const u of attackers) {
      u.attacked = true;
      if (u.sheltered) { u.concealed = false; u.shelterRevealed = true; }
    }
    for (const u of defenders) u.defended = true;
    applyCombatResult(state, defenders, result);
    state.log.push(`${state.side === 'terran' ? 'Terran' : 'Humanoid'} attack at ${hex.q + 1},${hex.r + 1}: ${strength}:${defense}, die ${die}${modifier ? ' - 1' : ''}, result ${RESULT_LABELS[result].toLowerCase()}.`);
    checkScenarioOneEarlyEnd(state);
    if (state.phase !== 'finished') checkScenarioThreeVictory(state);
    return { result, strength, defense, die, modifier };
  }
  function applyCombatResult(state, defenders, result) {
    for (const u of defenders) {
      if (result === 'D') u.stunned = true;
      if (result === 'E') u.alive = false;
      if (['S', 'L', 'H'].includes(result) && !['wounded', 'killed'].includes(u.damage)) u.stunned = true;
      if (result === 'H' && !['wounded', 'killed'].includes(u.damage)) u.damage = 'heavy';
      if (result === 'W' && u.damage !== 'killed') { u.damage = 'wounded'; u.stunned = false; }
      if (result === 'K') { u.damage = 'killed'; u.stunned = false; }
    }
    removeDefeatedStrongpoint(state, defenders);
  }
  function scenarioThreeObjectives(state) {
    const installations = state.units.filter(u => u.alive && INSTALLATIONS.includes(u.type)).length;
    const casualties = state.units.filter(u => u.side === 'terran' && ['heavy', 'wounded', 'killed'].includes(u.damage)).length;
    const occupied = state.units.some(u => u.alive && u.side === 'humanoid' && COMBATANTS.includes(u.type) &&
      u.q !== null && ['city', 'spaceport'].includes(terrain(u.q, u.r)));
    return { installations, casualties, occupied };
  }
  function checkScenarioOneEarlyEnd(state, allowLoad = false) {
    if (state.scenario !== 'one' || state.phase === 'setup' || state.phase === 'finished') return false;
    if (!allowLoad && !['ranged', 'combat'].includes(state.phase)) return false;
    const humanoids = state.units.filter(u => u.side === 'humanoid' && u.alive);
    const opposingThreat = humanoids.some(u =>
      u.type === 'warrior' || u.type === 'heavyBeam' || u.type === 'heavyMissile' ||
      INSTALLATIONS.includes(u.type));
    if (opposingThreat) return false;
    const score = scoring(state);
    state.winner = score.terran > score.humanoid ? 'terran' : 'humanoid';
    state.currentMove = null;
    state.phase = 'finished';
    return true;
  }
  function checkScenarioThreeVictory(state, finalTurnComplete = false) {
    if (state.scenario !== 'three' || state.phase === 'finished' || state.phase === 'setup') return false;
    const { installations, casualties, occupied } = scenarioThreeObjectives(state);
    if (casualties >= 25) state.winner = 'humanoid';
    else if (!installations) state.winner = 'terran';
    else if (finalTurnComplete) state.winner = occupied ? 'humanoid' : 'terran';
    else return false;
    state.currentMove = null;
    state.phase = 'finished';
    return true;
  }
  function finishCombat(state) {
    if (state.phase !== 'combat') fail('This is not the combat phase.');
    if (state.side === 'terran') {
      for (const u of state.units.filter(v => v.alive && v.type === 'fort')) {
        const here = unitsAt(state, u.q, u.r);
        if (!here.some(v => v.sheltered) && here.some(v => v.side === 'terran' && functional(v))) u.alive = false;
      }
      for (const u of state.units.filter(v => v.alive && INSTALLATIONS.includes(v.type))) {
        const here = unitsAt(state, u.q, u.r);
        if (!here.some(v => v.side === 'humanoid' && COMBATANTS.includes(v.type)) &&
            here.some(v => v.side === 'terran' && functional(v) && state.turnStart[v.id] &&
              state.turnStart[v.id].q === u.q && state.turnStart[v.id].r === u.r)) {
          u.alive = false;
        }
      }
      if (checkScenarioOneEarlyEnd(state)) return;
      if (checkScenarioThreeVictory(state)) return;
      for (const u of state.units.filter(v => v.side === 'terran')) u.stunned = false;
      state.side = 'humanoid'; state.phase = 'movement'; state.currentMove = null;
      for (const u of state.units) {
        u.spent = 0; u.moved = false; u.attacked = false; u.defended = false;
        if (u.alive && u.side === 'humanoid' && u.type !== 'fort' && u.q !== null &&
            !unitsAt(state, u.q, u.r).some(v => v.side === 'terran' && functional(v))) {
          u.concealed = true;
          u.shelterRevealed = false;
        }
      }
    } else {
      for (const u of state.units.filter(v => v.side === 'humanoid')) u.stunned = false;
      const lastTurn = state.turn >= SCENARIOS[state.scenario].turnLimit;
      if (checkScenarioThreeVictory(state, lastTurn)) return;
      if (lastTurn) {
        state.phase = 'finished';
        const score = scoring(state);
        state.winner = score.terran > score.humanoid ? 'terran' : 'humanoid';
      } else {
        state.turn++;
        beginTerran(state);
      }
    }
  }
  function scoreDetails(state) {
    const terran = { warriors: 0, workers: 0, installations: 0 };
    const humanoid = { heavyDamage: 0, casualties: 0, installations: 0 };
    const damagePoints = {
      command: [7, 12], marauder: [2, 5], scout: [1, 3], mi: [2, 5],
      nucRocket: [2, 5], heRocket: [2, 5], heLauncher: [2, 5],
      dap: [1, 3], dar: [1, 3],
    };
    for (const u of state.units) {
      if (u.side === 'terran' && u.damage) {
        const points = damagePoints[u.type] || [1, 3];
        if (u.damage === 'heavy') humanoid.heavyDamage += points[0];
        if (['wounded', 'killed'].includes(u.damage)) humanoid.casualties += points[1];
      }
      if (u.type === 'warrior' && !u.alive) terran.warriors++;
      if (u.type === 'worker' && !u.alive) terran.workers--;
      if (INSTALLATIONS.includes(u.type)) {
        if (u.alive) humanoid.installations += TYPES[u.type].points;
        else terran.installations += TYPES[u.type].points;
      }
    }
    return { terran, humanoid };
  }
  function scoring(state) {
    const details = scoreDetails(state);
    return {
      terran: Object.values(details.terran).reduce((sum, points) => sum + points, 0),
      humanoid: Object.values(details.humanoid).reduce((sum, points) => sum + points, 0),
    };
  }
  function playerView(state, side) {
    const view = {
      version: state.version, mode: state.mode, humanSide: state.humanSide,
      turn: state.turn, side: state.side, phase: state.phase, winner: state.winner, scenario: state.scenario,
      surfaceWarfare: state.surfaceWarfare, firedHexes: [...state.firedHexes],
      units: state.units.filter(u => u.alive && (u.q !== null || u.side === side)).map(u => {
        if (u.side !== side && u.side === 'humanoid' && (u.concealed || (u.sheltered && !u.shelterRevealed))) {
          return { id: u.id, side: u.side, q: u.q, r: u.r, hidden: true, sheltered: u.sheltered, defended: u.defended };
        }
        return { ...u };
      }).sort((a, b) => a.id.localeCompare(b.id)),
      log: [...state.log],
    };
    if (state.arachnidSetup) view.arachnidSetup = arachnidPlayerView(
      state.arachnidSetup, side, state.arachnidRevealed?.[side] || {}
    );
    return view;
  }
  function driftVector(die) {
    const index = Math.max(1, Math.min(6, Math.trunc(die))) - 1;
    const distanceByDie = [1, 1, 1, 2, 2, 3];
    const [dq, dr] = DIRECTIONS[index];
    return { dq: dq * distanceByDie[index], dr: dr * distanceByDie[index] };
  }
  function potentialDriftArea(hex) {
    const area = [];
    for (let die = 1; die <= 6; die++) {
      const drift = driftVector(die);
      const candidate = { q: hex.q + drift.dq, r: hex.r + drift.dr };
      if (inside(candidate.q, candidate.r) && terrain(candidate.q, candidate.r) !== 'rough') {
        area.push(candidate);
      }
    }
    return area;
  }
  function isDropPhase(state) {
    return state.phase === 'movement' && state.side === 'terran' && state.turn === 1 &&
      state.surfaceWarfare && SCENARIOS[state.scenario].entry === 'drop';
  }
  function planMiDrop(state, start, direction, squad = null, driftRolls = []) {
    if (!isDropPhase(state)) fail('MI units can only drop during Terran turn one movement.');
    if (!inside(start.q, start.r)) fail('Choose a valid drop start hex.');
    if (!Number.isInteger(direction) || direction < 0 || direction > 5) fail('Choose a launch direction.');
    const [dq, dr] = DIRECTIONS[direction];
    const launchLine = [];
    for (let i = 0; i < 9; i++) {
      const hex = { q: start.q + dq * i, r: start.r + dr * i };
      if (!inside(hex.q, hex.r) || terrain(hex.q, hex.r) === 'rough') return { launchLine: [], driftArea: [], valid: false };
      launchLine.push(hex);
    }
    const driftArea = [];
    launchLine.forEach(hex => {
      for (const candidate of potentialDriftArea(hex)) {
        if (!driftArea.some(v => v.q === candidate.q && v.r === candidate.r)) driftArea.push(candidate);
      }
    });
    const finalPositions = launchLine.map(hex => hex);
    return { launchLine, driftArea, finalPositions, valid: true };
  }
  function dropMiGroup(state, start, direction, squad = null, driftRolls = []) {
    const squadLetter = typeof squad === 'string' ? squad.toUpperCase() : null;
    if (!squadLetter) fail('Select a squad to drop.');
    const units = state.units.filter(u => u.side === 'terran' && ['command', 'marauder', 'scout'].includes(u.type) && u.squad === squadLetter && u.q === null);
    if (units.length !== 9) fail('Select a complete undeployed squad.');
    const plan = planMiDrop(state, start, direction, squadLetter, driftRolls);
    if (!plan.valid) fail('The launch line or drift is outside eligible surface hexes.');
    plan.launchLine.slice(0, units.length).forEach((hex, i) => {
      const die = driftRolls[i] || (1 + Math.floor(Math.random() * 6));
      const drift = driftVector(die);
      const finalHex = { q: hex.q + drift.dq, r: hex.r + drift.dr };
      const droppedHex = inside(finalHex.q, finalHex.r) && terrain(finalHex.q, finalHex.r) !== 'rough' ? finalHex : hex;
      units[i].q = droppedHex.q;
      units[i].r = droppedHex.r;
      units[i].moved = true;
    });
    state.log.push(`Terran Squad ${squadLetter} dropped: launch direction ${direction + 1}, ${units.length} counters scattered.`);
    return plan;
  }
  function finishRanged(state) {
    if (state.phase !== 'ranged') fail('This is not the ranged weapon phase.');
    state.firedHexes = [];
    for (const u of state.units) {
      u.attacked = false;
      u.defended = false;
    }
    state.phase = 'combat';
  }
  function lineBlocked(from, to) {
    if (!inside(from.q, from.r) || !inside(to.q, to.r)) return true;
    if (distance(from, to) <= 1) return false;
    // Clip the center line against the three pairs of parallel hex sides.
    // In axial coordinates a hex extends one unit along each of these normals.
    const axes = (q, r) => [2 * q + r, q + 2 * r, q - r];
    const delta = axes(to.q - from.q, to.r - from.r);
    for (let q = Math.min(from.q, to.q); q <= Math.max(from.q, to.q); q++) {
      for (let r = Math.min(from.r, to.r); r <= Math.max(from.r, to.r); r++) {
        if (sameHex(from, { q, r }) || sameHex(to, { q, r }) || !['rough', 'city', 'spaceport'].includes(terrain(q, r))) continue;
        let start = 0, end = 1;
        const intersects = axes(q - from.q, r - from.r).every((center, i) => {
          if (!delta[i]) return Math.abs(center) <= 1;
          const a = (center - 1) / delta[i], b = (center + 1) / delta[i];
          start = Math.max(start, Math.min(a, b));
          end = Math.min(end, Math.max(a, b));
          return start <= end;
        });
        if (intersects) return true;
      }
    }
    return false;
  }
  function rangedWeaponStrength(u) {
    if (u.hidden) return null;
    if (u.equipment?.includes('NUC')) return { attack: 18, range: 12, nuclear: true };
    if (u.equipment?.includes('HE')) return { attack: 9, range: 6, nuclear: false };
    if (TYPES[u.type].ranged) return { attack: TYPES[u.type].attack, range: TYPES[u.type].range || 6, nuclear: !!TYPES[u.type].nuclear };
    return null;
  }
  function canFire(u, side) {
    return u.side === side && u.alive !== false && u.q !== null && !u.attacked && !u.stunned &&
      !['heavy', 'wounded', 'killed'].includes(u.damage) && !!rangedWeaponStrength(u);
  }
  function inWeaponRange(weapon, target) {
    return !sameHex(weapon, target) && distance(weapon, target) <= rangedWeaponStrength(weapon).range && !lineBlocked(weapon, target);
  }
  function rangedTargets(view, weapons) {
    const hexes = new Map();
    for (const u of view.units) {
      if (u.alive === false || u.q === null || u.damage === 'killed') continue;
      const key = `${u.q},${u.r}`;
      if (view.firedHexes.includes(key)) continue;
      if (!hexes.has(key)) hexes.set(key, { q: u.q, r: u.r, groups: [], garrison: [] });
      const hex = hexes.get(key);
      if (u.sheltered) hex.garrison.push(u);
      else if (u.hidden || COMBATANTS.includes(u.type) || (u.side !== view.side && u.concealed)) hex.groups.push([u]);
    }
    const targets = [];
    for (const hex of hexes.values()) {
      hex.groups.sort(([a], [b]) => a.id.localeCompare(b.id));
      if (hex.garrison.length) hex.groups.push(hex.garrison);
      if (!hex.groups.some(([u]) => u.side !== view.side)) continue;
      if (view.side === 'terran' && hex.groups.some(([u]) => u.side === 'terran')) continue;
      if (weapons.every(w => inWeaponRange(w, hex))) targets.push(hex);
    }
    return targets;
  }
  function rangedPreview(state, attackerIds, hex) {
    if (state.phase !== 'ranged') fail('Ranged attacks require a ranged weapon phase.');
    if (!attackerIds.length || new Set(attackerIds).size !== attackerIds.length) fail('Select distinct ranged weapons.');
    if (!hex || !inside(hex.q, hex.r)) fail('Select one target hex.');
    const weapons = attackerIds.map(id => unit(state, id));
    if (weapons.some(u => !canFire(u, state.side))) fail('A ranged attacker is ineligible.');
    if (state.firedHexes.includes(`${hex.q},${hex.r}`)) fail('This hex has already been fired upon.');
    if (weapons.some(w => !inWeaponRange(w, hex))) fail('A weapon cannot fire into its own hex, beyond range or through blocking terrain.');
    const target = rangedTargets(state, weapons).find(t => sameHex(t, hex));
    if (!target) fail('No eligible enemy target or friendly Terran survivors in this hex.');
    const strength = weapons.reduce((n, w) => n + rangedWeaponStrength(w).attack, 0);
    const outcomes = target.groups.map(group => {
      const u = group[0];
      if (!u.sheltered && (u.hidden || !COMBATANTS.includes(u.type))) return { group, strength, hidden: true };
      const defense = u.sheltered ? 9 : TYPES[u.type].defense;
      const column = oddsColumn(strength, defense);
      if (column < 0) fail('Ranged attack odds must be at least 1:3.');
      const rolls = combatRolls(u.side === 'terran' ? 'humanoid' : 'terran', column, 0);
      return { group, strength, defense, odds: ['1:3', '1:2', '1:1', '2:1', '3:1', '4:1', '5:1', '6:1+'][column], modifier: 0, rolls };
    });
    return { strength, outcomes };
  }
  function rangedAttack(state, attackerIds, hex, rollDie) {
    const { strength, outcomes } = rangedPreview(state, attackerIds, hex);
    const results = outcomes.map(({ group, rolls, hidden }) => {
      // A face-down installation or decoy is indistinguishable from a legal target.
      if (hidden) return { group, hidden: true };
      const die = rollDie();
      if (!Number.isInteger(die) || die < 1 || die > 6) fail('The die must be between 1 and 6.');
      return { group, die, result: rolls[die - 1].result };
    });
    for (const id of attackerIds) unit(state, id).attacked = true;
    state.firedHexes.push(`${hex.q},${hex.r}`);
    const summary = results.map(({ group, die, result, hidden }, i) => {
      const u = group[0];
      const concealed = !u.sheltered && u.concealed;
      if (hidden) return `Unit ${i + 1}: concealed`;
      applyCombatResult(state, group, result);
      if (concealed && u.side !== state.side) return `Unit ${i + 1}: concealed`;
      const label = u.sheltered ? 'Garrison' : u.side === 'terran' ? `${TYPES[u.type].label} ${u.squad}${u.unitId}` : `Unit ${i + 1}`;
      return `${label}${u.side === state.side ? ' (friendly)' : ''}: ${die} ${RESULT_LABELS[result]}`;
    });
    state.log.push(`${state.side === 'terran' ? 'Terran' : 'Humanoid'} ranged attack at ${hex.q + 1},${hex.r + 1} (ATK ${strength}): ${summary.join('; ')}.`);
    checkScenarioOneEarlyEnd(state);
    if (state.phase !== 'finished') checkScenarioThreeVictory(state);
    return { strength, results };
  }
  const api = { WIDTH, HEIGHT, DIRECTIONS, TYPES, INSTALLATIONS, MOBILE, COMBATANTS,
    TERRAN_TABLE, ALIEN_TABLE, COLUMNS, terrain, road, distance, moveCost, newGame, assignTerranSquads,
    setupPlace, shelter, finishSetup, move, finishMovement, attack, finishCombat,
    scoring, scoreDetails, scenarioThreeObjectives, checkScenarioOneEarlyEnd, checkScenarioThreeVictory, playerView, unitsAt, functional, oddsColumn, combatPreview,
    canCloseAttack, canFire, inWeaponRange, rangedTargets, finishRanged, rangedPreview, rangedAttack, rangedWeaponStrength,
    isDropPhase, planMiDrop, dropMiGroup, undoMove, driftVector, potentialDriftArea, lineBlocked, SCENARIOS, RESULT_LABELS,
    ARACHNID_RULES, createArachnidSetup, complexCells, placeArachnidComplex, combatBrainOwner,
    tunnelPath, addPrimaryTunnel, addSecondaryTunnel, setupArachnidEngineer,
    addArachnidPopulation,
    resolveCombatBrainDestruction,
    resolveActivatedHng,
    beginArachnidSpecialFunctionPhase, beginArachnidTunnelRepair, finishArachnidSpecialFunctionPhase,
    constructArachnidTunnel,
    reachableArachnidTunnelHexes, reachableEngineerTunnelHexes,
    isArachnidTunnelHexDestroyed, isArachnidTunnelHexIsolated, destroyArachnidTunnelHex,
    groundListeningDistance,
    activateGroundListeningDevice,
    moveArachnidEngineer, createArachnidBreach, revealArachnidBreach,
    validateArachnidSetup, arachnidPlayerView };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.GameEngine = api;
})(globalThis);
