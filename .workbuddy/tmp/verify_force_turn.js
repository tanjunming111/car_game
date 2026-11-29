// 验证 forceTurn 演示：强制转弯的车到达路口后必定转弯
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
const { CityMap, TrafficLightSystem, AIVehicle, TILE_SIZE } = sandbox.__G;

const DT = 1 / 60;
const map = new CityMap();
const lights = new TrafficLightSystem();

// 场景：路口 (4,4) 中心，east 方向驶入（从西边来），强制转弯
const tile = map.getTile(4, 4);
const cx = tile.x + TILE_SIZE / 2;
const cy = tile.y + TILE_SIZE / 2;

// 找一辆普通车和一辆 forceTurn 车做对比，都从西侧驶入 east 方向
const demoCar = new AIVehicle(cx - 130, cy, 'east');
demoCar.speed = 80;
demoCar.forceTurn = true;

const normalCar = new AIVehicle(cx - 130 - 200, cy, 'east'); // 放远一点避免互相干扰
normalCar.speed = 80;

const cars = [demoCar, normalCar];
let demoDecided = false, normalDecided = false;
let demoTurned = null, normalTurned = null;
let demoTraj = [], normalTraj = [];

for (let i = 0; i < 10 * 60; i++) {
    lights.update(DT, i / 60);
    for (const car of cars) {
        car.update(DT, lights, cars, map, null);
    }
    // 记录轨迹（每 5 帧）
    if (i % 5 === 0) {
        demoTraj.push({ x: Math.round(demoCar.x), y: Math.round(demoCar.y), h: +demoCar.heading.toFixed(2), turning: demoCar.isTurning });
        normalTraj.push({ x: Math.round(normalCar.x), y: Math.round(normalCar.y), h: +normalCar.heading.toFixed(2), turning: normalCar.isTurning });
    }
    if (!demoDecided && (demoCar.isTurning || demoCar.turnCooldown > 0 || demoCar.direction !== 'east')) {
        demoDecided = true;
        demoTurned = { dir: demoCar.direction, target: demoCar.turnTargetDir, t: i / 60 };
    }
    if (!normalDecided && (normalCar.isTurning || normalCar.turnCooldown > 0 || normalCar.direction !== 'east')) {
        normalDecided = true;
        normalTurned = { dir: normalCar.direction, target: normalCar.turnTargetDir, t: i / 60 };
    }
    // 结束条件：都过了路口且方向已定
    if (demoDecided && normalDecided && demoCar.direction === 'east' && normalCar.direction === 'east' && i > 200) break;
    // 若 forceTurn 车已经转完弯且离开（direction 变了），再跑一会
    if (demoCar.direction !== 'east' && i > 300 && demoCar.x > cx + 50) break;
}

// 判断转弯是否发生：direction 变化 + 轨迹有弧形
const demoLeftOriginal = demoCar.direction !== 'east';
console.log(JSON.stringify({
    forceTurnCar: {
        decided: demoDecided,
        turnInfo: demoTurned,
        finalDir: demoCar.direction,
        finalPos: { x: Math.round(demoCar.x), y: Math.round(demoCar.y) },
        turned: demoLeftOriginal,
        note: demoLeftOriginal ? `forceTurn 车强制转弯成功：east → ${demoCar.direction} ✓`
            : 'forceTurn 车没有转弯 ✗'
    },
    normalCar: {
        turned: normalCar.direction !== 'east',
        finalDir: normalCar.direction,
        note: normalCar.direction !== 'east' ? `普通车也转弯了（40%概率正常现象）` : '普通车直行（60%正常）'
    },
    demoTrajSample: demoTraj.slice(0, 30)
}, null, 1));
