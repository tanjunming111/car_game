// 验证：只有停车场可进入，公园/球场从道路被挡停
const fs = require('fs'); const vm = require('vm'); const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'map.js', 'player.js', 'collision.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { CityMap, PlayerCar, CollisionSystem, TILE_SIZE };';
const sandbox = { console, Math, Date, performance: { now: () => Date.now() } };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { CityMap, PlayerCar, CollisionSystem, TILE_SIZE } = sandbox.__G;
const DT = 1 / 60;
const map = new CityMap();
const collision = new CollisionSystem();

// 玩家放在设施正下方水平路（入口外 y=bottom+30），朝上开车 5 秒
function tryEnter(facility) {
    const bottom = facility.y + TILE_SIZE;
    const player = new PlayerCar(facility.x + TILE_SIZE / 2, bottom + 30);
    player.heading = -Math.PI / 2;
    const input = { isDown: (k) => k === 'w' || k === 'j', wasPressed: () => false };
    for (let i = 0; i < 60 * 5; i++) {
        player.update(input, DT);
        collision.checkMapCollision(player, map);
    }
    // 从下方越过了设施下边缘 = 允许进入（被挡则停在 bottom+13 附近）
    return { entered: player.y < bottom, y: Math.round(player.y), bottom };
}

const results = {};
const park = map.facilities.find(f => f.type === 'park');
const court = map.facilities.find(f => f.type === 'court');
const parking = map.facilities.find(f => f.type === 'parking');
results.park = tryEnter(park); results.park.ok = !results.park.entered;
results.court = tryEnter(court); results.court.ok = !results.court.entered;
results.parking = tryEnter(parking); results.parking.ok = results.parking.entered;
results.allPass = results.park.ok && results.court.ok && results.parking.ok;
console.log(JSON.stringify(results, null, 1));
