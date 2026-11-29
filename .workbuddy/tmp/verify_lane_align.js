// 验证转弯后车是否对齐到车道中心线
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'map.js', 'traffic.js', 'player.js', 'ai.js', 'collision.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { CityMap, TrafficLightSystem, PlayerCar, AIVehicle, CollisionSystem, TILE_SIZE, GRID_COLS, GRID_ROWS, LANE_WIDTH };';
const sandbox = { console, Math, Date, performance: { now: () => Date.now() } };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { CityMap, TrafficLightSystem, AIVehicle, TILE_SIZE, LANE_WIDTH } = sandbox.__G;
const GRID_COLS = 11, GRID_ROWS = 11;  // 地图 11x11（已知）

const DT = 1 / 60;
const map = new CityMap();
const lights = new TrafficLightSystem();
const laneOffset = LANE_WIDTH * 1.5;  // 45

// 生成 12 辆车随机位置方向，跑 120s，记录每次转弯完成后的横向偏差
const dirs = ['north', 'south', 'east', 'west'];
const cars = [];
function randomRoadPos() {
    for (let attempt = 0; attempt < 300; attempt++) {
        const col = 1 + Math.floor(Math.random() * (GRID_COLS - 2));
        const row = 1 + Math.floor(Math.random() * (GRID_ROWS - 2));
        const tile = map.getTile(col, row);
        if (tile && (tile.type === 'road_v' || tile.type === 'road_h')) {
            if (tile.type === 'road_v') {
                const x = tile.x + TILE_SIZE / 2 + (Math.random() < 0.5 ? laneOffset : -laneOffset);
                const y = tile.y + 40 + Math.random() * (TILE_SIZE - 80);
                return { x, y };
            } else {
                const y = tile.y + TILE_SIZE / 2 + (Math.random() < 0.5 ? laneOffset : -laneOffset);
                const x = tile.x + 40 + Math.random() * (TILE_SIZE - 80);
                return { x, y };
            }
        }
    }
    return { x: 3 * TILE_SIZE + 100, y: 3 * TILE_SIZE + 100 };
}
for (let i = 0; i < 12; i++) {
    const p = randomRoadPos();
    const car = new AIVehicle(p.x, p.y, dirs[Math.floor(Math.random() * 4)]);
    car.speed = 80;
    cars.push(car);
}

// 跟踪转弯完成事件
let turnCount = 0;
let offLane = [];
let prevDir = new Map();
cars.forEach((c, i) => prevDir.set(i, c.direction));

// 包装 startTurn 来记录
const origStart = AIVehicle.prototype.startTurn;
AIVehicle.prototype.startTurn = function (targetDir) {
    origStart.call(this, targetDir);
    this.__turnTarget = targetDir;
};

let elapsed = 0;
for (let i = 0; i < 120 * 60; i++) {
    elapsed = i / 60;
    lights.update(DT, elapsed);
    cars.forEach((car, idx) => {
        car.update(DT, lights, cars, map, null);
        // 转弯刚完成（isTurning 从 true -> false 且 direction 变化）
        if (car.__turnTarget && !car.isTurning && car.direction !== prevDir.get(idx)) {
            const col = Math.floor(car.x / TILE_SIZE);
            const row = Math.floor(car.y / TILE_SIZE);
            const cx = col * TILE_SIZE + TILE_SIZE / 2;
            const cy = row * TILE_SIZE + TILE_SIZE / 2;
            let expected, actual, axis;
            if (car.direction === 'north') { expected = cx + laneOffset; actual = car.x; axis = 'x'; }
            else if (car.direction === 'south') { expected = cx - laneOffset; actual = car.x; axis = 'x'; }
            else if (car.direction === 'east') { expected = cy + laneOffset; actual = car.y; axis = 'y'; }
            else { expected = cy - laneOffset; actual = car.y; axis = 'y'; }
            const err = Math.abs(actual - expected);
            turnCount++;
            if (err > 3) {
                offLane.push({
                    car: idx, t: +elapsed.toFixed(1), dir: car.direction,
                    axis, actual: +actual.toFixed(1), expected: +expected.toFixed(1), err: +err.toFixed(1)
                });
            }
            car.__turnTarget = null;
            prevDir.set(idx, car.direction);
        }
    });
}

console.log(JSON.stringify({
    totalTurns: turnCount,
    offLaneCount: offLane.length,
    offLaneSamples: offLane.slice(0, 10),
    note: offLane.length === 0
        ? '所有转弯完成后车辆都在车道中心线（偏差≤3px）✓'
        : `${offLane.length}/${turnCount} 次转弯后未对齐车道中心 ✗`
}, null, 1));
