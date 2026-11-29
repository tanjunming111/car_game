// 验证：玩家连续顶撞 AI 车 120 帧，每一帧分离后都零重叠（顶车推回不再造成重叠）
const fs = require('fs'); const vm = require('vm'); const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'player.js', 'ai.js', 'collision.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { PlayerCar, AIVehicle, CollisionSystem, obbOverlap };';
const sandbox = { console, Math, Date, performance: { now: () => Date.now() } };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { PlayerCar, AIVehicle, CollisionSystem, obbOverlap } = sandbox.__G;
const cs = new CollisionSystem();
const DT = 1 / 60;

function rectOf(car) {
    return { x: car.x, y: car.y, hw: car.width / 2, hh: car.height / 2, angle: car.heading + Math.PI / 2 };
}

const player = new PlayerCar(1000, 1000);
player.heading = -Math.PI / 2;          // 朝上
const ai = new AIVehicle(1000, 1015, 'north');   // AI 在玩家前方 15px（正面追尾重叠）
let overlaps = 0, hits = 0, minGap = Infinity;
for (let i = 0; i < 120; i++) {
    // 玩家持续前进（模拟顶着 AI 行驶）
    player.speed = 60;
    player.x += Math.cos(player.heading) * player.speed * DT;
    player.y += Math.sin(player.heading) * player.speed * DT;
    if (cs.checkAICollision(player, [ai], DT)) hits++;
    if (obbOverlap(rectOf(player), rectOf(ai)) !== null) overlaps++;
    const gap = Math.abs(player.y - ai.y) - player.height / 2 - ai.height / 2;
    if (gap < minGap) minGap = gap;
}
const r = {
    hits,
    frames_with_overlap: overlaps,
    min_gap_px: +minGap.toFixed(1),
    zero_overlap_all_frames: overlaps === 0 && hits > 0
};
r.allPass = r.zero_overlap_all_frames;
console.log(JSON.stringify(r, null, 1));
