// 验证：路口四向判断（十字/丁字/L 型）
const fs = require('fs'); const vm = require('vm'); const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'map.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { CityMap, TILE_SIZE, GRID_COLS, GRID_ROWS };';
const sandbox = { console, Math, Date, performance: { now: () => Date.now() } };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { CityMap, GRID_COLS, GRID_ROWS } = sandbox.__G;
const map = new CityMap();
let cross = 0, tee = 0, l = 0;
const report = [];
for (const t of map.tiles) {
    if (t.type !== 'intersection') continue;
    const hasNorth = (map.getTile(t.col, t.row - 1) || {}).type === 'road_v';
    const hasSouth = (map.getTile(t.col, t.row + 1) || {}).type === 'road_v';
    const hasWest  = (map.getTile(t.col - 1, t.row) || {}).type === 'road_h';
    const hasEast  = (map.getTile(t.col + 1, t.row) || {}).type === 'road_h';
    const n = [hasNorth, hasSouth, hasWest, hasEast].filter(Boolean).length;
    if (n === 4) cross++;
    else if (n === 3) { tee++; report.push(`T型路口 (${t.col},${t.row})`); }
    else if (n === 2) { l++; report.push(`L型角落 (${t.col},${t.row})`); }
}
console.log(JSON.stringify({ grid: GRID_COLS + 'x' + GRID_ROWS, cross, tee, l, samples: report.slice(0, 8) }, null, 1));
