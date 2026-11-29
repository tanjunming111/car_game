// 验证：停车场入口缺口带（水平路人行道中央 x=100±35）内不应有树
const fs = require('fs'); const vm = require('vm'); const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'map.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { CityMap, TILE_SIZE };';
const sandbox = { console, Math, Date, performance: { now: () => Date.now() } };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { CityMap, TILE_SIZE } = sandbox.__G;

let totalTrees = 0, totalProblems = 0, runs = 20;
for (let run = 0; run < runs; run++) {
    const map = new CityMap();
    for (const tree of map.trees) {
        totalTrees++;
        const col = Math.floor(tree.x / TILE_SIZE);
        const row = Math.floor(tree.y / TILE_SIZE);
        const tile = map.getTile(col, row);
        if (!tile || row % 2 !== 0) continue;  // 只看水平路旁的树
        const localY = tree.y - row * TILE_SIZE;
        const neighbor = (localY < TILE_SIZE / 2) ? map.getTile(col, row - 1) : map.getTile(col, row + 1);
        if (neighbor && neighbor.type === 'parking') {
            const localX = tree.x - col * TILE_SIZE;
            if (Math.abs(localX - TILE_SIZE / 2) < 35) totalProblems++;
        }
    }
}
console.log(JSON.stringify({ runs, totalTrees, totalProblems, allPass: totalProblems === 0 }, null, 1));
