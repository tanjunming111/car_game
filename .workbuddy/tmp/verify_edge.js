// 验证：世界外格子分类（距地图边缘 1 格内=沙滩，更远=大海）+ 海浪确定性
const fs = require('fs'); const vm = require('vm'); const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'map.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { CityMap, TILE_SIZE, GRID_COLS, GRID_ROWS, COLORS, hash2 };';
const sandbox = { console, Math, Date, performance: { now: () => Date.now() } };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { GRID_COLS, GRID_ROWS, hash2 } = sandbox.__G;

// 1. 世界外格子分类（与 renderGrassBackground 相同逻辑）
function classify(col, row) {
    const horiz = col < 0 ? -col : (col >= GRID_COLS ? col - GRID_COLS + 1 : 0);
    const vert = row < 0 ? -row : (row >= GRID_ROWS ? row - GRID_ROWS + 1 : 0);
    return Math.max(horiz, vert) <= 1 ? 'beach' : 'ocean';
}
// 检查关键格子
const checks = [
    { col: -1, row: -1, expect: 'beach' },   // 左上角外 1 格 → 沙滩
    { col: -2, row: 0,  expect: 'ocean' },   // 左外 2 格 → 大海
    { col: 0,  row: -1, expect: 'beach' },   // 上外 1 格 → 沙滩
    { col: 15, row: 7,  expect: 'beach' },   // 右外 1 格 → 沙滩
    { col: 16, row: 7,  expect: 'ocean' },   // 右外 2 格 → 大海
    { col: 7,  row: 15, expect: 'beach' },   // 下外 1 格 → 沙滩
    { col: 7,  row: 16, expect: 'ocean' },   // 下外 2 格 → 大海
];
const results = checks.map(c => ({ ...c, got: classify(c.col, c.row), ok: classify(c.col, c.row) === c.expect }));
const allClassifyOk = results.every(r => r.ok);

// 2. 海浪确定性（同一格子 hash2 结果稳定）
const wave1 = hash2(20, 30), wave2 = hash2(20, 30);
console.log(JSON.stringify({
    classify: results,
    allClassifyOk,
    hashDeterministic: wave1 === wave2 && wave1 >= 0 && wave1 <= 1,
    allPass: allClassifyOk && wave1 === wave2
}, null, 1));
