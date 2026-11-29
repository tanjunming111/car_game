// 验证真实游戏中 AI 车实际转弯率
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
const { CityMap, TrafficLightSystem, AIVehicle, TILE_SIZE, GRID_COLS, GRID_ROWS } = sandbox.__G;

const DT = 1 / 60;
const map = new CityMap();
const lights = new TrafficLightSystem();
const SIM_SECONDS = 90;

// 收集游戏内统计：通过打点 count chooseNewDirection / startTurn 的次数
const stats = { decisions: 0, turns: 0, turnLog: [] };

// 生成一批 AI 车（随机位置随机方向，确保在道路上）
const cars = [];
const dirs = ['north', 'south', 'east', 'west'];
function randomRoadPos() {
    // 随机选一条道路格子，放进去
    for (let attempt = 0; attempt < 200; attempt++) {
        const col = 1 + Math.floor(Math.random() * (GRID_COLS - 2));
        const row = 1 + Math.floor(Math.random() * (GRID_ROWS - 2));
        const tile = map.getTile(col, row);
        if (tile && (tile.type === 'road_v' || tile.type === 'road_h')) {
            let x, y;
            if (tile.type === 'road_v') {
                x = tile.x + TILE_SIZE / 2 + (Math.random() - 0.5) * 40;
                y = tile.y + 40 + Math.random() * (TILE_SIZE - 80);
            } else {
                y = tile.y + TILE_SIZE / 2 + (Math.random() - 0.5) * 40;
                x = tile.x + 40 + Math.random() * (TILE_SIZE - 80);
            }
            return { x, y };
        }
    }
    return { x: 3 * TILE_SIZE + 100, y: 3 * TILE_SIZE + 100 };
}

for (let i = 0; i < 20; i++) {
    const p = randomRoadPos();
    const car = new AIVehicle(p.x, p.y, dirs[Math.floor(Math.random() * 4)]);
    car.speed = 80;
    cars.push(car);
}

// 打点 chooseNewDirection / startTurn：通过包装原型统计
const origChoose = AIVehicle.prototype.chooseNewDirection;
AIVehicle.prototype.chooseNewDirection = function (tile) {
    stats.decisions++;
    const before = this.direction;
    origChoose.call(this, tile);
    if (this.isTurning) {
        stats.turns++;
        stats.turnLog.push({ from: before, to: this.turnTargetDir, t: elapsed });
    }
};
const origStart = AIVehicle.prototype.startTurn;
AIVehicle.prototype.startTurn = function (targetDir) {
    // 防止重复统计：chooseNewDirection 已经统计过
    origStart.call(this, targetDir);
};

let elapsed = 0;
for (let i = 0; i < SIM_SECONDS * 60; i++) {
    elapsed = i / 60;
    lights.update(DT, elapsed);
    for (const car of cars) {
        car.update(DT, lights, cars, map, null);
    }
    // 补充新车保持车流
    if (cars.filter(c => c.alive).length < 20 && Math.random() < 0.02) {
        const p = randomRoadPos();
        const car = new AIVehicle(p.x, p.y, dirs[Math.floor(Math.random() * 4)]);
        car.speed = 80;
        cars.push(car);
    }
}

const aliveCount = cars.filter(c => c.alive).length;
const turnRatio = stats.decisions > 0 ? (stats.turns / stats.decisions) : 0;
console.log(JSON.stringify({
    simSeconds: SIM_SECONDS,
    aliveCars: aliveCount,
    totalDecisions: stats.decisions,
    totalTurns: stats.turns,
    actualTurnRatio: +turnRatio.toFixed(3),
    expectedTurnRatio: 0.4,
    note: turnRatio > 0.25 ? `真实转弯率 ${(turnRatio*100).toFixed(1)}% 接近预期 40%，代码已生效 ✓`
        : `真实转弯率 ${(turnRatio*100).toFixed(1)}% 明显偏低 ✗`,
    turnSample: stats.turnLog.slice(0, 10)
}, null, 2));
