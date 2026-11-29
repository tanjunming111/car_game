// 验证：AI 车被撞到逆向车道后 autoCenterLane 能拉回原车道（不再逆向行驶）
const fs = require('fs'); const vm = require('vm'); const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'map.js', 'ai.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { CityMap, AIVehicle, LANE_WIDTH, GRID_COLS, GRID_ROWS, TILE_SIZE };';
const sandbox = { console, Math, Date, performance: { now: () => Date.now() } };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { CityMap, AIVehicle, LANE_WIDTH, GRID_COLS, GRID_ROWS, TILE_SIZE } = sandbox.__G;
const DT = 1 / 60;
const map = new CityMap();
const laneOffset = LANE_WIDTH * 1.5;   // 车道中心距路中心 45px

// 找一个远离路口的 road_v 格子（偶列奇行）作为测试路段
const tileV = map.tiles.find(t => t.type === 'road_v' && t.row > 2 && t.row < GRID_ROWS - 3);
const centerX = tileV.x + TILE_SIZE / 2;
const centerY = tileV.y + TILE_SIZE / 2;

const r = {};

// 1. north 车：正常车道 = centerX+laneOffset；被撞到对向车道 centerX-laneOffset
const carN = new AIVehicle(centerX - laneOffset, centerY, 'north');
let startOff = Math.abs(carN.x - (centerX + laneOffset));   // 初始横向偏移 90px
for (let i = 0; i < 300; i++) carN.autoCenterLane(map, DT); // 5 秒
r.north = {
    initial_offset: +startOff.toFixed(1),
    final_offset: +Math.abs(carN.x - (centerX + laneOffset)).toFixed(1),
    back_to_lane: Math.abs(carN.x - (centerX + laneOffset)) < 3,
    same_lane_not_reverse: carN.direction === 'north'
};

// 2. south 车：正常车道 = centerX-laneOffset；被撞到对向 centerX+laneOffset
const carS = new AIVehicle(centerX + laneOffset, centerY, 'south');
for (let i = 0; i < 300; i++) carS.autoCenterLane(map, DT);
r.south = {
    final_offset: +Math.abs(carS.x - (centerX - laneOffset)).toFixed(1),
    back_to_lane: Math.abs(carS.x - (centerX - laneOffset)) < 3
};

// 3. east 车（横向路 road_h）：正常车道 = centerY+laneOffset；被撞到对向 centerY-laneOffset
const tileH = map.tiles.find(t => t.type === 'road_h' && t.col > 2 && t.col < GRID_COLS - 3);
const hCenterX = tileH.x + TILE_SIZE / 2;
const hCenterY = tileH.y + TILE_SIZE / 2;
const carE = new AIVehicle(hCenterX, hCenterY - laneOffset, 'east');
for (let i = 0; i < 300; i++) carE.autoCenterLane(map, DT);
r.east = {
    final_offset: +Math.abs(carE.y - (hCenterY + laneOffset)).toFixed(1),
    back_to_lane: Math.abs(carE.y - (hCenterY + laneOffset)) < 3
};

// 4. 正常行驶不误伤：车道内小偏移（如 10px）正常回归，但方向/位置不突变
const carOK = new AIVehicle(centerX + laneOffset + 10, centerY, 'north');
for (let i = 0; i < 300; i++) carOK.autoCenterLane(map, DT);
r.normal_drift = {
    final_offset: +Math.abs(carOK.x - (centerX + laneOffset)).toFixed(1),
    back_to_lane: Math.abs(carOK.x - (centerX + laneOffset)) < 3
};

r.allPass = r.north.back_to_lane && r.north.same_lane_not_reverse && r.south.back_to_lane &&
            r.east.back_to_lane && r.normal_drift.back_to_lane;
console.log(JSON.stringify(r, null, 1));
