// 验证：玩家小车从道路开进停车场并停车（需求 2）
// 玩家放在停车场正下方水平路（入口外），朝上开，应能越过路缘进入停车场格子并停稳
const fs = require('fs');
const vm = require('vm');
const path = require('path');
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

// 找一个停车场（如果地图上没有，重新生成几次）
let parking = map.facilities.find(f => f.type === 'parking');
if (!parking) { console.log(JSON.stringify({ error: '地图没有停车场', facilities: map.facilities.length })); process.exit(0); }

// 玩家放在停车场正下方水平路（入口外约 30px，位于水平路格内），车头朝上
const startX = parking.x + TILE_SIZE / 2;
const startY = parking.y + TILE_SIZE + 30;
const player = new PlayerCar(startX, startY);
player.heading = -Math.PI / 2;  // 朝上（-y），驶向停车场

// 模拟输入：按住 W（前进）+ 1 档（J）
const driveInput = { isDown: (k) => k === 'w' || k === 'j', wasPressed: () => false };

// 阶段1：驾驶进入停车场
let enteredFrame = -1;
let minSpeed = 999;
for (let i = 0; i < 60 * 12; i++) {
    player.update(driveInput, DT);
    collision.checkMapCollision(player, map);
    const inParking = player.y > parking.y && player.y < parking.y + TILE_SIZE &&
                      player.x > parking.x && player.x < parking.x + TILE_SIZE;
    if (inParking && enteredFrame < 0) enteredFrame = i;
    if (enteredFrame >= 0 && player.y < parking.y + TILE_SIZE - 60) break;  // 进入足够深
}

// 阶段2：松开按键停车（目标速度 0，缓慢降速）
const stopInput = { isDown: () => false, wasPressed: () => false };
for (let i = 0; i < 60 * 4; i++) {
    player.update(stopInput, DT);
    collision.checkMapCollision(player, map);
    minSpeed = Math.min(minSpeed, Math.abs(player.speed));
}

const result = {
    parkingTile: { row: parking.row, col: parking.col, x: parking.x, y: parking.y },
    start: { x: startX, y: startY },
    enteredFrame: enteredFrame,                      // 第几帧进入停车场格子
    entered: enteredFrame >= 0,
    finalPos: { x: Math.round(player.x), y: Math.round(player.y) },
    finalSpeed: Math.round(player.speed),
    stopped: Math.abs(player.speed) < 1,
    inParkingAtEnd: player.y > parking.y && player.y < parking.y + TILE_SIZE &&
                    player.x > parking.x && player.x < parking.x + TILE_SIZE,
    note: enteredFrame >= 0
        ? '玩家从道路开进停车场并停车 ✓'
        : '玩家被路缘挡在停车场外 ✗'
};
result.allPass = result.entered && result.stopped && result.inParkingAtEnd;
console.log(JSON.stringify(result, null, 1));
