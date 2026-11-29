// 验证：绿灯转弯后，目标方向红灯 → 车继续通过路口不停车
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'map.js', 'traffic.js', 'player.js', 'ai.js', 'collision.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { CityMap, TrafficLightSystem, PlayerCar, AIVehicle, CollisionSystem, TILE_SIZE };';
const sandbox = { console, Math, Date, performance: { now: () => Date.now() } };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { CityMap, TrafficLightSystem, AIVehicle, TILE_SIZE } = sandbox.__G;

const DT = 1 / 60;
const map = new CityMap();
const lights = new TrafficLightSystem();

// 场景 A：路口 (4,4)，west 车驶入；south 方向永远红灯，其他方向绿灯
// 车应在绿灯下进入路口并转弯，转弯后（方向=south）即使 south 红灯也继续通过
lights.getLightState = (c, r, d) => (d === 'south' ? 'red' : 'green');

const tile = map.getTile(4, 4);
const cx = tile.x + TILE_SIZE / 2;  // 900
const cy = tile.y + TILE_SIZE / 2;  // 900

const carA = new AIVehicle(cx + 200, cy, 'west');  // 从东侧驶入
carA.speed = 80;
const carsA = [carA];

let turnedA = false;
let stoppedInIntersectionA = false;
let minYAfterTurn = 9999;
let waitInIntersection = false;
let elapsed = 0;

for (let i = 0; i < 12 * 60; i++) {
    elapsed = i / 60;
    lights.update(DT, elapsed);
    carA.update(DT, lights, carsA, map, null);
    if (carA.direction !== 'west' && !turnedA) turnedA = true;
    // 转弯后（direction=south）是否在路口格内停下等红灯
    if (turnedA && carA.stopped && carA.waitingForLight &&
        carA.x > tile.x && carA.x < tile.x + TILE_SIZE &&
        carA.y > tile.y && carA.y < tile.y + TILE_SIZE) {
        stoppedInIntersectionA = true;
    }
    if (turnedA && carA.y < minYAfterTurn) minYAfterTurn = carA.y;
    if (turnedA && carA.y > tile.y + TILE_SIZE) break;  // 已驶出路口
}

// 场景 B：进入路口后灯变红——车在 1.2s 时已越过停止线（车头过线），此后灯红，应继续通过
const carB = new AIVehicle(6 * TILE_SIZE + 100 - 160, 2 * TILE_SIZE + 100, 'east');
carB.speed = 80;
const tileB = map.getTile(6, 2);
const carsB = [carB];
// 重新设置灯：0-1.2s 全绿，之后全红（车在 1.2s 时车头已越过停止线进入路口）
const lightsB = new TrafficLightSystem();
let tB = 0;
lightsB.getLightState = () => (tB < 1.2 ? 'green' : 'red');

// 场景 B：车已进入路口（转弯完成、仍在路口格内）后灯变红，应继续驶出当前路口；
// 在下一个独立路口遇红灯停车属于正确行为，不算失败
let stoppedInCurB = false;
let exitedCurB = false;
for (let i = 0; i < 10 * 60; i++) {
    tB = i / 60;
    lightsB.update(DT, tB);
    carB.update(DT, lightsB, carsB, map, null);
    const inCur = carB.x > tileB.x && carB.x < tileB.x + TILE_SIZE &&
                  carB.y > tileB.y && carB.y < tileB.y + TILE_SIZE;
    if (inCur && carB.stopped && carB.waitingForLight) stoppedInCurB = true;
    if (!inCur && carB.x > 6 * TILE_SIZE - 50 && carB.x < 6 * TILE_SIZE + 50) {
        // 已驶出当前路口进入垂直道路（转弯后 x 在垂直带内）
        exitedCurB = true;
        break;
    }
}

console.log(JSON.stringify({
    scenarioA: {
        turned: turnedA,
        finalDir: carA.direction,
        finalPos: { x: Math.round(carA.x), y: Math.round(carA.y) },
        stoppedInIntersection: stoppedInIntersectionA,
        note: (turnedA && !stoppedInIntersectionA)
            ? '绿灯转弯后目标方向红灯：车继续通过，未在路口内停车 ✓'
            : '转弯后仍在路口内等红灯 ✗'
    },
    scenarioB: {
        exitedCurrent: exitedCurB,
        stoppedInCurrentIntersection: stoppedInCurB,
        finalX: Math.round(carB.x), finalY: Math.round(carB.y),
        note: (!stoppedInCurB && exitedCurB)
            ? '进入路口后灯变红：车继续驶出当前路口，未停在路口内 ✓'
            : (stoppedInCurB ? '在路口内停车等灯 ✗' : '未驶出当前路口 ✗')
    }
}, null, 1));
