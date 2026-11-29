// 验证双视角相机：车身中心旋转角 / 平滑过渡 / 切换回中心
const fs = require('fs'); const vm = require('vm'); const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'camera.js', 'player.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { Camera, PlayerCar, normalizeAngle };';
const sandbox = { console, Math, Date, performance: { now: () => Date.now() } };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { Camera, PlayerCar, normalizeAngle } = sandbox.__G;
const DT = 1 / 60;

const canvas = { clientWidth: 1280, clientHeight: 800 };
const cam = new Camera(canvas);
const player = new PlayerCar(100, 100);
const r = {};

// 1. 默认玩家中心视角：rotation 目标 0
cam.follow(player, DT);
r.center_initial_rotation = +cam.rotation.toFixed(3);

// 2. 切到车身中心，车头朝右（heading=0）→ 目标旋转 -π/2
cam.toggleMode();
r.mode_after_toggle = cam.mode;
player.heading = 0;
cam.follow(player, DT);
const firstRotation = cam.rotation;
// 单帧后应开始平滑过渡（尚未到位）
r.smooth_first_frame = +firstRotation.toFixed(3);
for (let i = 0; i < 120; i++) cam.follow(player, DT);
r.car_mode_stable_rotation = +cam.rotation.toFixed(3);
// 车头屏幕角度 = heading + rotation 应 ≈ -π/2（朝屏幕正上方）
r.heading_screen_angle = +normalizeAngle(player.heading + cam.rotation).toFixed(3);
r.car_ok = Math.abs(normalizeAngle(player.heading + cam.rotation) - (-Math.PI / 2)) < 0.05;
r.smooth_ok = Math.abs(firstRotation) > 0.001 && Math.abs(firstRotation - (-Math.PI / 2)) > 0.05;

// 3. 其他车头方向也验证：heading = π/2（朝下）→ 目标 -π，屏幕角度仍 -π/2
player.heading = Math.PI / 2;
for (let i = 0; i < 120; i++) cam.follow(player, DT);
r.heading_pi2_screen = +normalizeAngle(player.heading + cam.rotation).toFixed(3);
r.p2_ok = Math.abs(normalizeAngle(player.heading + cam.rotation) - (-Math.PI / 2)) < 0.05;

// 4. 切回玩家中心：rotation 平滑回 0
cam.toggleMode();
for (let i = 0; i < 120; i++) cam.follow(player, DT);
r.back_to_center_rotation = +cam.rotation.toFixed(3);
r.back_ok = Math.abs(cam.rotation) < 0.05;

r.allPass = r.car_ok && r.p2_ok && r.back_ok && r.smooth_ok;
console.log(JSON.stringify(r, null, 1));

// ---- 5. zoom 验证：车身中心 → 2.5，切回中心 → 1 ----
