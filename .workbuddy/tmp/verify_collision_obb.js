// 验证：车-车碰撞用 OBB（旋转矩形 SAT）——①斜车不误碰 ②碰撞后零重叠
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
const r = {};

function rectOf(car) {
    return { x: car.x, y: car.y, hw: car.width / 2, hh: car.height / 2, angle: car.heading + Math.PI / 2 };
}

// 场景 1：玩家斜 45°、AI 在其左下方对角 45° 方向（斜向距离 29px）——
// 旧逻辑用旋转外接 AABB：x/y 轴重叠约 1.8px 会误碰；但车身实际没碰到 → OBB 应不碰撞
const p1 = new PlayerCar(1000, 1000);
p1.heading = Math.PI / 4;
const a1 = new AIVehicle(1000 - 0.7071 * 29, 1000 - 0.7071 * 29, 'north');
r.scene1_no_false_hit = cs.checkAICollision(p1, [a1]) === false;

// 场景 2：玩家横车（heading 0）与 AI 竖车十字重叠 → 应碰撞 + 分离后零重叠
const p2 = new PlayerCar(1000, 1000);
p2.heading = 0;
const a2 = new AIVehicle(1005, 1000, 'north');
const hit2 = cs.checkAICollision(p2, [a2], 1 / 60);
r.scene2_hit = hit2 === true;
r.scene2_zero_overlap = obbOverlap(rectOf(p2), rectOf(a2)) === null;
r.scene2_pos = { p: [Math.round(p2.x), Math.round(p2.y)], a: [Math.round(a2.x), Math.round(a2.y)] };

// 场景 3：正面追尾（同向）→ 应碰撞 + 分离后零重叠
const p3 = new PlayerCar(1000, 1000);
p3.heading = -Math.PI / 2;
const a3 = new AIVehicle(1000, 1010, 'north');
const hit3 = cs.checkAICollision(p3, [a3], 1 / 60);
r.scene3_hit = hit3 === true;
r.scene3_zero_overlap = obbOverlap(rectOf(p3), rectOf(a3)) === null;

// 场景 4：斜 30° 玩家擦过 AI（中心距 30px，肯定没碰）→ 不碰撞
const p4 = new PlayerCar(1000, 1000);
p4.heading = Math.PI / 6;
const a4 = new AIVehicle(1030, 1000, 'north');
r.scene4_far_no_hit = cs.checkAICollision(p4, [a4]) === false;

r.allPass = r.scene1_no_false_hit && r.scene2_hit && r.scene2_zero_overlap &&
            r.scene3_hit && r.scene3_zero_overlap && r.scene4_far_no_hit;
console.log(JSON.stringify(r, null, 1));
