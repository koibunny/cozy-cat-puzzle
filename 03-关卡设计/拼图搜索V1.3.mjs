// 策划搜索器：验证格子规则与指定搜索策略，不模拟真人游玩。
export const key = ([x, y]) => `${x},${y}`;
export const sortCells = (a, b) => a[1] - b[1] || a[0] - b[0];
export function normalize(cells) {
  const minX = Math.min(...cells.map(c => c[0])), minY = Math.min(...cells.map(c => c[1]));
  return cells.map(([x, y]) => [x - minX, y - minY]).sort(sortCells);
}
export function rotations(base) {
  let cells = base; const result = [], seen = new Set();
  for (let i = 0; i < 4; i++) {
    cells = normalize(cells); const serial = JSON.stringify(cells);
    if (!seen.has(serial)) { seen.add(serial); result.push({ rotation: i * 90, cells }); }
    cells = cells.map(([x, y]) => [-y, x]);
  }
  return result;
}
export const adjacent = (a, b) => a.some(([x, y]) => b.some(([u, v]) => Math.abs(x - u) + Math.abs(y - v) === 1));
export function preferencesSatisfied(config, level, placed, partial = false) {
  const sun = new Set(level.sunCells.map(key));
  for (const id of level.catIds) {
    const cat = config.cats[id], cells = placed[id];
    if (!cells) { if (partial) continue; return false; }
    if (cat.preference === 'sun' && cells.filter(c => sun.has(key(c))).length < Math.ceil(config.shapes[cat.shape].length / 2)) return false;
    if (cat.preference === 'quiet') {
      for (const other of level.catIds) if (config.cats[other].tags.includes('noisy') && placed[other] && adjacent(cells, placed[other])) return false;
    }
    if (cat.preference === 'buddy') {
      if (!level.catIds.includes(cat.partner)) return false;
      if (placed[cat.partner]) { if (!adjacent(cells, placed[cat.partner])) return false; }
      else if (!partial) return false;
    }
  }
  return true;
}
export function connected(cells) {
  const unseen = new Set(cells.map(key)), queue = [cells[0]]; unseen.delete(key(cells[0]));
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i];
    for (const p of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]) if (unseen.delete(key(p))) queue.push(p);
  }
  return unseen.size === 0;
}
export function noHoles(cells, width, height) {
  const available = new Set(cells.map(key)), outside = new Set(['-1,-1']), queue = [[-1,-1]];
  for (let i = 0; i < queue.length; i++) {
    const [x,y] = queue[i];
    for (const p of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]) {
      if (p[0] < -1 || p[0] > width || p[1] < -1 || p[1] > height || available.has(key(p)) || outside.has(key(p))) continue;
      outside.add(key(p)); queue.push(p);
    }
  }
  for (let y=0;y<height;y++) for (let x=0;x<width;x++) if (!available.has(key([x,y])) && !outside.has(key([x,y]))) return false;
  return true;
}
export function verifyWitness(config, level) {
  const available = new Set(level.availableCells.map(key)), used = new Set();
  if (available.size !== level.availableCells.length || !available.size) throw Error(`L${level.id}: 重复或空棋盘`);
  if (level.width > 5 || level.height > 6 || level.availableCells.length > 26) throw Error(`L${level.id}: 超过5列6行26格范围`);
  if (new Set(level.catIds).size !== level.catIds.length || level.catIds.length > 7) throw Error(`L${level.id}: 角色范围错误`);
  for (const [x,y] of level.availableCells) if (!Number.isInteger(x) || !Number.isInteger(y) || x<0 || y<0 || x>=level.width || y>=level.height) throw Error(`L${level.id}: 棋盘坐标错误`);
  for (const cell of level.sunCells) if (!available.has(key(cell))) throw Error(`L${level.id}: 阳光越界`);
  for (const id of level.catIds) {
    const cells = level.witness[id];
    if (!cells || !rotations(config.shapes[config.cats[id].shape]).some(r => JSON.stringify(r.cells) === JSON.stringify(normalize(cells)))) throw Error(`L${level.id}: 非法体型 ${id}`);
    for (const cell of cells) { if (!available.has(key(cell)) || used.has(key(cell))) throw Error(`L${level.id}: 越界或重叠`); used.add(key(cell)); }
  }
  if (used.size !== available.size || !connected(level.availableCells) || !noHoles(level.availableCells,level.width,level.height)) throw Error(`L${level.id}: 覆盖或连通错误`);
  if (!preferencesSatisfied(config,level,level.witness)) throw Error(`L${level.id}: 无法满足全部需求`);
  return { coverage: true, rotationOnly: true, noOverlap: true, allPreferences: true, connected: true, noInteriorHoles: true };
}
export function makeSearch(config, level, requirePreferences) {
  const available = new Set(level.availableCells.map(key));
  const bit = ([x,y]) => 1 << (y*level.width+x);
  const fullMask = level.availableCells.reduce((m,c)=>m|bit(c),0);
  const poses = {}, byCell = new Map(level.availableCells.map(c=>[key(c),[]]));
  for (const id of level.catIds) {
    poses[id] = [];
    for (const r of rotations(config.shapes[config.cats[id].shape])) for (let y=0;y<level.height;y++) for (let x=0;x<level.width;x++) {
      const cells = r.cells.map(([u,v])=>[u+x,v+y]);
      if (cells.some(c=>!available.has(key(c)))) continue;
      if (requirePreferences && !preferencesSatisfied(config,level,{[id]:cells},true)) continue;
      const p={id,cells,mask:cells.reduce((m,c)=>m|bit(c),0)}; poses[id].push(p);
      for (const c of cells) byCell.get(key(c)).push(p);
    }
  }
  function solve({ limit=10000, nodeLimit=1000000, fixed=null, collectWitnesses=false }={}) {
    let solutions=0,nodes=0,deadEnds=0,stopped=false,firstWitness=null,firstSolutionNodes=null;
    const witnesses=collectWitnesses?[]:undefined;
    function dfs(mask,remaining,placed) {
      if (stopped) return;
      if (++nodes > nodeLimit) { stopped=true;return; }
      if (!remaining.length) {
        if (mask !== fullMask || (requirePreferences && !preferencesSatisfied(config,level,placed))) return;
        solutions++; if (witnesses) witnesses.push(placed);
        if (!firstWitness) {firstWitness=placed;firstSolutionNodes=nodes;}
        if (solutions>=limit) stopped=true; return;
      }
      let options=null;
      for (const c of level.availableCells) {
        if (mask & bit(c)) continue;
        const candidates=byCell.get(key(c)).filter(p=>remaining.includes(p.id) && !(mask&p.mask) && (!requirePreferences || preferencesSatisfied(config,level,{...placed,[p.id]:p.cells},true)));
        if (!candidates.length) {deadEnds++;return;}
        if (!options || candidates.length<options.length) options=candidates;
      }
      for (const p of options) { dfs(mask|p.mask,remaining.filter(id=>id!==p.id),{...placed,[p.id]:p.cells}); if(stopped)break; }
    }
    dfs(fixed?.mask??0,level.catIds.filter(id=>id!==fixed?.id),fixed?{[fixed.id]:fixed.cells}:{});
    return {solutions,exhaustive:!stopped,nodes,deadEnds,firstSolutionNodes,firstWitness,witnesses};
  }
  function firstMoveStudy() {
    let viable=0,doomed=0,unresolved=0,totalNodes=0;
    for (const p of Object.values(poses).flat()) {
      const result=solve({limit:1,nodeLimit:100000,fixed:p}); totalNodes+=result.nodes;
      if (result.solutions) viable++; else if (result.exhaustive) doomed++; else unresolved++;
    }
    return {locallyPlausibleFirstMoves:viable+doomed+unresolved,viable,doomed,unresolved,doomedRate:doomed/(viable+doomed||1),searchNodes:totalNodes};
  }
  return {solve,firstMoveStudy};
}
