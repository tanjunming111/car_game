// 验证：① 左转无瞬移（转弯完成时横向位移≈0）② 被撞偏离后自适应回车道中心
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
const GRID_COLS = 11, GRID_ROWS = 11;
const DT = 1 / 60;
const map = new CityMap();
const lights = new TrafficLightSystem();
lights.getLightState = () => 'green';  // 全绿灯，排除红灯干扰
const laneOffset = 45;

// ---- 场景 A：左转无瞬移 ----
// 路口 (4,4)，west 车驶入强制 left（west → south 为左转：options[1]）
// 记录转弯期间每帧横向位移和转弯完成瞬间的横向跳变
const tileA = map.getTile(4, 4);
const carA = new AIVehicle(tileA.x + TILE_SIZE + 100, tileA.y + TILE_SIZE / 2, 'west');
carA.speed = 80;
const carsA = [carA];

// 强制左转：patch startTurn 强制目标 south
const origStart = AIVehicle.prototype.startTurn;
AIVehicle.prototype.startTurn = function (targetDir) {
    origStart.call(this, targetDir);
};
// 记录转弯期间的横向移动
let turning = false;
let maxFrameShift = 0;       // 转弯期间单帧横向位移最大值（不含转弯完成帧）
let turnCompleteShift = 0;   // 转弯完成瞬间的横向跳变
let turnStarted = false;
let prevX = carA.x, prevY = carA.y;
let turnComplete = false;
let totalLateral = 0;

// patch chooseNewDirection 强制左转（west→south）
const origChoose = AIVehicle.prototype.chooseNewDirection;
AIVehicle.prototype.chooseNewDirection = function (tile) {
    // 强制左转：west 的 options[1] = south
    const options = this.direction === 'west' ? ['west', 'south', 'north'] : [this.direction, this.direction, this.direction];
    this.startTurn(options[1]);
};

for (let i = 0; i < 8 * 60; i++) {
    const wasTurning = carA.isTurning;
    carA.update(DT, lights, carsA, map, null);
    const nowTurning = carA.isTurning;
    if (nowTurning) {
        turning = true;
        // 转弯期间横向位移（相对行驶方向）
        const shift = Math.abs(carA.x - prevX) + Math.abs(carA.y - prevY);
        totalLateral += shift;
        // 转弯旋转期间（未完成），单帧总位移不应突变
        if (i > 0) {
            const frameMove = Math.abs(carA.x - prevX) + Math.abs(carA.y - prevY);
            if (frameMove > maxFrameShift) maxFrameShift = frameMove;
        }
    }
    if (wasTurning && !nowTurning && turning) {
        // 转弯刚完成：检查本帧横向位移（应 ≈ 正常行驶，无跳变）
        const frameMove = Math.abs(carA.x - prevX) + Math.abs(carA.y - prevY);
        turnCompleteShift = frameMove;
        turnComplete = true;
        break;
    }
    prevX = carA.x; prevY = carA.y;
}

// ---- 场景 B：被撞偏离后自适应回正 ----
// north 车正常行驶在车道中心 x = 6*200+100+45 = 1345，手动偏移 12px（带内）模拟被撞
const carB = new AIVehicle(6 * TILE_SIZE + 100 + laneOffset + 12, 9 * TILE_SIZE + 100, 'north');
carB.speed = 60;
const carsB = [carB];
let recTime = -1;
let recPositions = [];
for (let i = 0; i < 8 * 60; i++) {
    carB.update(DT, lights, carsB, map, null);
    if (i % 30 === 0) recPositions.push({
        t: +(i / 60).toFixed(1),
        x: +carB.x.toFixed(1), y: +carB.y.toFixed(1),
        dir: carB.direction, stopped: carB.stopped,
        turning: carB.isTurning, offRoad: carB.offRoad
    });
}
const finalErr = Math.abs(carB.x - (6 * TILE_SIZE + 100 + laneOffset));

console.log(JSON.stringify({
    scenarioA_turnNoTeleport: {
        turned: turnComplete,
        finalDir: carA.direction,
        maxFrameMoveDuringTurn: +maxFrameShift.toFixed(2),
        shiftAtComplete: +turnCompleteShift.toFixed(2),
        note: (turnComplete && turnCompleteShift < 5)
            ? `左转完成瞬间位移 ${turnCompleteShift.toFixed(1)}px（<5px），无瞬移 ✓`
            : '转弯完成仍有明显瞬移 ✗'
    },
    scenarioB_autoCenter: {
        finalErr: +finalErr.toFixed(1),
        samples: recPositions.slice(0, 10),
        note: finalErr < 3
            ? `被撞偏后自动回归车道中心（最终偏差 ${finalErr.toFixed(1)}px）✓`
            : `未完全回归车道中心（偏差 ${finalErr.toFixed(1)}px）✗`
    }
}, null, 1));
