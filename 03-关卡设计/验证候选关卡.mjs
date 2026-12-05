import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// 默认复核最新版本，历史 --config / --generate 行为保留。
const latestDirectory=path.dirname(fileURLToPath(import.meta.url));
const latestArgument=process.argv.indexOf('--config');
const latestRequested=latestArgument>=0?path.resolve(process.argv[latestArgument+1]??''):path.join(latestDirectory,'V1.3-20关候选配置.json');
if(!process.argv.includes('--generate')&&fs.existsSync(latestRequested)&&JSON.parse(fs.readFileSync(latestRequested,'utf8')).version==='1.3'){
  const {validateCurrent}=await import('./验证加难关卡V1.3.mjs');
  console.log(JSON.stringify(validateCurrent(latestRequested),null,2));
  process.exit(0);
}

// 策划工具：构造并验证候选关卡的见证解，不是客户端或真人难度模型。
const outputDir = path.dirname(fileURLToPath(import.meta.url));
const cats = {
  A: { name: '面条', shape: 'I4', tags: [], preference: 'quiet' },
  B: { name: '喇叭', shape: 'L4', tags: ['noisy'], preference: null },
  C: { name: '蛋挞', shape: 'O4', tags: [], preference: 'sun' },
  D: { name: '糯米', shape: 'L3', tags: [], preference: 'buddy', partner: 'E' },
  E: { name: '芝麻', shape: 'I3', tags: [], preference: null },
  F: { name: '团团', shape: 'I2', tags: [], preference: null },
  G: { name: '奶盖', shape: 'L4', tags: [], preference: null },
  H: { name: '豆包', shape: 'O4', tags: [], preference: null },
};
const shapes = {
  I2: [[0, 0], [1, 0]], I3: [[0, 0], [1, 0], [2, 0]],
  I4: [[0, 0], [1, 0], [2, 0], [3, 0]],
  L3: [[0, 0], [0, 1], [1, 1]],
  L4: [[0, 0], [0, 1], [0, 2], [1, 2]],
  O4: [[0, 0], [1, 0], [0, 1], [1, 1]],
};
const specs = [
  ['F', 2, 1, 'none', '认识拿起与放下', '只处理一只短猫，明确棋盘边界'],
  ['FH', 3, 2, 'none', '比较大小与方向', '两只猫争用边角，开始查看朝向'],
  ['FGH', 4, 3, 'none', '引入转角体型', '第三只猫和转角轮廓要求先观察再放'],
  ['FGC', 4, 3, 'broad', '认识晒太阳', '保留三猫规模，增加一个可见的位置要求'],
  ['FGHC', 4, 4, 'broad', '为晒太阳的猫预留空间', '四只猫竞争大块完整空间'],
  ['FGHC', 4, 4, 'tight', '更准确地安排阳光位置', '阳光可用区收窄，要求明确预留位置'],
  ['FGAB', 5, 4, 'none', '认识安静与吵闹', '相邻关系同时约束两只猫，四猫规模保持'],
  ['FGAB', 5, 4, 'none', '为安静猫保留隔离空间', '改变区域轮廓，增加容易提前占用的关键边角'],
  ['FCAB', 5, 4, 'broad', '阳光与安静同时成立', '在四猫规模下组合两种已学偏好'],
  ['FCHAB', 5, 4, 'tight', '处理中型布局的空间竞争', '第五只猫加入，阳光与隔离空间都需预留'],
  ['ABGDE', 5, 5, 'none', '认识伙伴共边', '五猫规模与18格面积保持，引入指定伙伴关系'],
  ['ABCDE', 5, 5, 'broad', '第一次同时满足三类偏好', '五猫规模不变，将中性猫换成阳光猫'],
  ['ABCDEF', 5, 5, 'broad', '安排第六只猫', '增加短猫，最后空位与整体布局开始相互影响'],
  ['ABCDEF', 5, 5, 'tight', '更早锁定阳光位置', '相同六猫规模下收窄阳光选择'],
  ['ABCDEF', 5, 5, 'tight', '处理边缘凹口', '候选可用区采用不规则边缘，练习先摆难放体型'],
  ['ABCDEF', 5, 5, 'tight', '比较相似的转角摆法', '同类轮廓的局部可行摆法可能影响后续空间'],
  ['ABCDEF', 5, 5, 'tight', '同时为隔离和伙伴留位置', '两项相邻关系同时占用边缘与通用空间'],
  ['ABCDEF', 5, 5, 'tight', '检查只剩小空位的局面', '布局组合提高，鼓励发现需要回调已有猫的局面'],
  ['ABCDEG', 5, 5, 'tight', '把短条换成大转角', '仍为六只猫，面积从20增加到22格，转角选择更重要'],
  ['ABCDEG', 5, 5, 'tight', '首章综合挑战', '组合六猫、三类偏好与不规则区域，校准为首章最高目标难度'],
];
const key = ([x, y]) => `${x},${y}`;
const compareCells = (a, b) => a[1] - b[1] || a[0] - b[0];
const normalize = cells => {
  const x0 = Math.min(...cells.map(c => c[0]));
  const y0 = Math.min(...cells.map(c => c[1]));
  return cells.map(([x, y]) => [x - x0, y - y0]).sort(compareCells);
};
function rotations(base) {
  const result = []; const seen = new Set(); let cells = base;
  for (let i = 0; i < 4; i++) {
    cells = normalize(cells); const serial = JSON.stringify(cells);
    if (!seen.has(serial)) { seen.add(serial); result.push({ rotation: 90 * i, cells }); }
    cells = cells.map(([x, y]) => [-y, x]);
  }
  return result;
}
const adjacent = (a, b) => a.some(([x, y]) => b.some(([u, v]) => Math.abs(x - u) + Math.abs(y - v) === 1));
function random(seed) {
  let state = seed >>> 0;
  return () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 2 ** 32; };
}
function shuffled(values, rng) {
  const result = [...values];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1)); [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function connected(cells) {
  const unseen = new Set(cells.map(key)); const queue = [cells[0]];
  unseen.delete(key(cells[0]));
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const next of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (unseen.delete(key(next))) queue.push(next);
    }
  }
  return unseen.size === 0;
}
function noInteriorHoles(cells, width, height) {
  const occupied = new Set(cells.map(key)); const visited = new Set(['-1,-1']); const queue = [[-1, -1]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const p of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) {
      if (p[0] < -1 || p[0] > width || p[1] < -1 || p[1] > height || occupied.has(key(p)) || visited.has(key(p))) continue;
      visited.add(key(p)); queue.push(p);
    }
  }
  for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) {
    if (!occupied.has(key([x, y])) && !visited.has(key([x, y]))) return false;
  }
  return true;
}
function verify(level) {
  const occupied = new Set(); const available = new Set(level.availableCells.map(key));
  for (const id of level.catIds) {
    const piece = level.witness[id];
    if (!rotations(shapes[cats[id].shape]).some(r => JSON.stringify(r.cells) === JSON.stringify(normalize(piece)))) throw Error(`L${level.id} ${id}: illegal shape`);
    for (const cell of piece) {
      if (!available.has(key(cell)) || occupied.has(key(cell))) throw Error(`L${level.id}: overlap or outside`);
      occupied.add(key(cell));
    }
  }
  if (occupied.size !== available.size || available.size !== level.availableCells.length) throw Error(`L${level.id}: area mismatch`);
  if (!connected(level.availableCells) || !noInteriorHoles(level.availableCells, level.width, level.height)) throw Error(`L${level.id}: board topology`);
  const checks = { fullCoverage: true, shapeRotationOnly: true, noOverlap: true, connectedBoard: true, noInteriorHoles: true };
  if (level.catIds.includes('A')) {
    checks.quiet = level.catIds.filter(id => cats[id].tags.includes('noisy')).every(id => !adjacent(level.witness.A, level.witness[id]));
  }
  if (level.catIds.includes('C')) {
    const sun = new Set(level.sunCells.map(key));
    checks.sun = level.witness.C.filter(cell => sun.has(key(cell))).length >= 2;
  }
  if (level.catIds.includes('D')) checks.buddy = level.catIds.includes('E') && adjacent(level.witness.D, level.witness.E);
  if (!Object.values(checks).every(Boolean)) throw Error(`L${level.id}: unmet preference`);
  return checks;
}
const signatures = new Set();
function construct(spec, index) {
  const [ids, maxWidth, maxHeight, sunMode, lesson, increment] = spec;
  const rng = random(20261205 + index * 997); const idsArray = [...ids];
  const poses = {};
  for (const id of idsArray) {
    poses[id] = [];
    for (const shape of rotations(shapes[cats[id].shape])) {
      const w = Math.max(...shape.cells.map(c => c[0])) + 1; const h = Math.max(...shape.cells.map(c => c[1])) + 1;
      for (let y = 0; y <= maxHeight - h; y++) for (let x = 0; x <= maxWidth - w; x++) {
        poses[id].push(shape.cells.map(([u, v]) => [u + x, v + y]));
      }
    }
  }
  for (let attempt = 0; attempt < 120000; attempt++) {
    const placed = {}; const occupied = new Set(); let failed = false;
    // 大块优先能提高构造效率，但不把这个搜索策略当作玩家行为。
    const order = idsArray.toSorted((a, b) => shapes[cats[b].shape].length - shapes[cats[a].shape].length);
    for (const id of order) {
      const candidate = shuffled(poses[id], rng).find(cells => {
        if (cells.some(cell => occupied.has(key(cell)))) return false;
        if (id === 'A' && placed.B && adjacent(cells, placed.B)) return false;
        if (id === 'B' && placed.A && adjacent(cells, placed.A)) return false;
        if (id === 'D' && placed.E && !adjacent(cells, placed.E)) return false;
        if (id === 'E' && placed.D && !adjacent(cells, placed.D)) return false;
        return true;
      });
      if (!candidate) { failed = true; break; }
      placed[id] = candidate; candidate.forEach(cell => occupied.add(key(cell)));
    }
    if (failed) continue;
    const all = Object.values(placed).flat();
    const minX = Math.min(...all.map(c => c[0])); const minY = Math.min(...all.map(c => c[1]));
    const witness = Object.fromEntries(Object.entries(placed).map(([id, cells]) => [id, cells.map(([x, y]) => [x - minX, y - minY]).sort(compareCells)]));
    const board = Object.values(witness).flat().sort(compareCells);
    const width = Math.max(...board.map(c => c[0])) + 1; const height = Math.max(...board.map(c => c[1])) + 1;
    if (!connected(board) || !noInteriorHoles(board, width, height)) continue;
    if (index === 0 && (width !== 2 || height !== 1)) continue;
    if (index === 1 && (width !== 3 || height !== 2)) continue;
    if (index >= 14 && board.length === width * height) continue;
    if (witness.C && witness.C.filter(c => c[1] <= 1).length < 2) continue;
    let sunCells = [];
    if (sunMode === 'broad') sunCells = board.filter(c => c[1] <= 1);
    if (sunMode === 'tight') sunCells = witness.C.toSorted(compareCells).slice(0, 2);
    const signature = JSON.stringify({ ids, board, sunCells });
    if (signatures.has(signature)) continue;
    signatures.add(signature);
    const level = {
      id: index + 1, targetOrder: index + 1, status: 'solvable-candidate-not-playtested',
      lesson, intendedIncrement: increment, catIds: idsArray, width, height,
      availableCells: board, sunCells, initialPlacedCats: [], initialRotationDegrees: Object.fromEntries(idsArray.map(id => [id, 0])),
      witness, seed: 20261205 + index * 997, constructionAttempts: attempt + 1,
    };
    level.validation = verify(level);
    level.preferenceCount = ['A', 'C', 'D'].filter(id => idsArray.includes(id)).length;
    return level;
  }
  throw Error(`Unable to construct L${index + 1}`);
}
const configArgument = process.argv.indexOf('--config');
const currentConfigPath = path.join(outputDir, 'V1.2-20关候选配置.json');
const output = configArgument >= 0
  ? path.resolve(process.argv[configArgument + 1] ?? '')
  : (!process.argv.includes('--generate') && fs.existsSync(currentConfigPath)
    ? currentConfigPath : path.join(outputDir, 'V1.1-20关候选配置.json'));
if (process.argv.includes('--generate')) {
  if (configArgument >= 0) throw Error('--generate仅用于重建历史V1.1配置，不能与--config同时使用');
  const levels = specs.map(construct);
  const config = {
    version: '1.1', date: '2026-12-05', scope: '20关策划候选与已验证见证解；目标排序未经真人试玩验证；不是客户端集成数据',
    source: '本脚本及游戏制作策划V1.1', cats, shapes, levels,
  };
  fs.writeFileSync(output, JSON.stringify(config, null, 2) + '\n', 'utf8');
}
if (!fs.existsSync(output)) throw Error('缺少候选配置；首次构造请使用 --generate');
const config = JSON.parse(fs.readFileSync(output, 'utf8'));
if (JSON.stringify(config.cats) !== JSON.stringify(cats) || JSON.stringify(config.shapes) !== JSON.stringify(shapes)) throw Error('角色或体型定义已变化，请同步验证器');
if (config.levels.length !== 20) throw Error('候选关卡数必须为20');
for (const [index, level] of config.levels.entries()) {
  const isExpandedFinal = config.version === '1.2' && index === 19;
  if (level.id !== index + 1 || level.catIds.length > (isExpandedFinal ? 7 : 6) || level.width > 5 || level.height > (isExpandedFinal ? 6 : 5)) throw Error(`L${level.id}: 关卡范围不一致`);
  if (new Set(level.catIds).size !== level.catIds.length) throw Error(`L${level.id}: 猫ID重复`);
  if (level.availableCells.some(([x, y]) => !Number.isInteger(x) || !Number.isInteger(y) || x < 0 || x >= level.width || y < 0 || y >= level.height)) throw Error(`L${level.id}: 无效棋盘坐标`);
  if (level.sunCells.some(cell => !level.availableCells.some(p => key(p) === key(cell)))) throw Error(`L${level.id}: 阳光越界`);
  verify(level);
}
if (config.version === '1.2') {
  const previous = JSON.parse(fs.readFileSync(path.join(outputDir, 'V1.1-20关候选配置.json'), 'utf8'));
  for (let i = 0; i < 19; i++) {
    const current = config.levels[i]; const source = previous.levels[i + 1];
    for (const field of ['catIds', 'width', 'height', 'availableCells', 'sunCells', 'initialPlacedCats', 'initialRotationDegrees', 'witness']) {
      if (JSON.stringify(current[field]) !== JSON.stringify(source[field])) throw Error(`L${i + 1}: 原关卡${i + 2}的${field}意外变更`);
    }
    if (current.sourceLevelId !== i + 2) throw Error(`L${i + 1}: 迁移来源错误`);
  }
  const final = config.levels[19];
  if (final.availableCells.length !== 26 || final.catIds.length !== 7 || final.width !== 5 || final.height !== 6) throw Error('新第20关必须为26格、7猫、5列6行');
  const cornerKeys = ['0,0', '4,0', '0,5', '4,5'];
  if (final.availableCells.some(cell => cornerKeys.includes(key(cell)))) throw Error('26格棋盘四角必须不可用');
  const snapshot = final.snapshot;
  const identities = [...snapshot.placedCats, snapshot.heldCat, ...snapshot.waitingCats];
  if (new Set(identities).size !== final.catIds.length || identities.some(id => !final.catIds.includes(id))) throw Error('第20关快照猫数不一致');
  if (snapshot.placedCount !== snapshot.placedCats.length || snapshot.totalCats !== final.catIds.length) throw Error('第20关快照进度错误');
  const placed = new Set(snapshot.placedCats);
  const demandsMet = (placed.has('C') ? 1 : 0)
    + (placed.has('D') && placed.has('E') ? 1 : 0)
    + (placed.has('A') && (!placed.has('B') || !adjacent(final.witness.A, final.witness.B)) ? 1 : 0);
  if (snapshot.completedPreferences !== demandsMet || snapshot.totalPreferences !== 3) throw Error('第20关快照偏好计数错误');
}
console.log(JSON.stringify({ output, mode: process.argv.includes('--generate') ? 'generate-and-validate' : 'validate-existing', validated: config.levels.length, limits: { maxCats: Math.max(...config.levels.map(l => l.catIds.length)), maxColumns: Math.max(...config.levels.map(l => l.width)), maxRows: Math.max(...config.levels.map(l => l.height)) }, levels: config.levels.map(l => ({ id: l.id, cats: l.catIds.join(''), cells: l.availableCells.length, size: `${l.width}x${l.height}`, preferences: l.preferenceCount })) }, null, 2));
