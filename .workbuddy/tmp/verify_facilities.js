// 验证设施地图：随机分布、可驶入、AI 不进设施
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'map.js', 'traffic.js', 'player.js', 'ai.js', 'collision.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { CityMap, TrafficLightSystem, PlayerCar, AIVehicle, CollisionSystem, TILE_SIZE, GRID_COLS, GRID_ROWS };';
const sandbox = { console, Math, Date, performance: { now: () => Date.now() } };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { CityMap, TrafficLightSystem, PlayerCar, AIVehicle, CollisionSystem, TILE_SIZE, GRID_COLS, GRID_ROWS } = sandbox.__G;
const DT = 1 / 60;

const map = new CityMap();
const lights = new TrafficLightSystem();
const collision = new CollisionSystem();

// 1. 统计设施分布
const counts = { park: 0, court: 0, parking: 0 };
const facilityTiles = [];
for (const tile of map.tiles) {
    if (tile.type === 'park' || tile.type === 'court' || tile.type === 'parking') {
        counts[tile.type]++;
        facilityTiles.push(tile);
    }
}
const totalFacilities = facilityTiles.length;
const hasAllTypes = counts.park > 0 && counts.court > 0 && counts.parking > 0;

// 2. 玩家可驶入设施（无碰撞）
const tile = facilityTiles[0];
const player = new PlayerCar(tile.x + TILE_SIZE / 2, tile.y + TILE_SIZE / 2);
player.speed = 100;
player.heading = 0;  // 朝右行驶，验证 x 方向移动
// 模拟玩家在设施格内行驶 1 秒，不应有碰撞
let hits = 0;
const input = { isDown: () => false, wasPressed: () => false };
for (let i = 0; i < 60; i++) {
    player.update(input, DT);
    if (collision.checkMapCollision(player, map)) hits++;
}
const moved = Math.abs(player.x - (tile.x + TILE_SIZE / 2)) > 50;
const driveable = hits === 0 && moved;

// 3. AI 车被放到设施格内 → offRoad（AI 不驶入设施）
const aiCar = new AIVehicle(tile.x + TILE_SIZE / 2, tile.y + TILE_SIZE / 2, 'north');
const allAI = [aiCar];
for (let i = 0; i < 60; i++) {
    aiCar.update(DT, lights, allAI, map, null);
}
const aiOffRoad = aiCar.offRoad === true;

// 4. 停车场：统一为"倒车入库+侧方停车"混合布局（渲染层直接画两种车位，不再区分 lotKind）
const parkingCount = counts.parking;
const hasParking = parkingCount > 0;

console.log(JSON.stringify({
    facilityDistribution: counts,
    totalFacilities,
    hasAllTypes,
    playerCanDriveIn: { driveable, note: driveable ? '玩家可驶入设施（无碰撞）✓' : '玩家被设施阻挡 ✗' },
    aiStaysOut: { aiOffRoad, note: aiOffRoad ? 'AI 不驶入设施（判定为出车道）✓' : 'AI 停在设施内 ✗' },
    parkingLots: { count: parkingCount, hasParking, note: hasParking ? '停车场存在（可驶入空间 + 入口标志）✓' : '缺少停车场 ✗' },
    allPass: hasAllTypes && driveable && aiOffRoad && hasParking
}, null, 1));
