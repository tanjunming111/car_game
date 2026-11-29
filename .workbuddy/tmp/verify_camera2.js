// 验证双视角相机（含 zoom 缩放）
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

// 1. 默认：zoom=1、rotation=0
cam.follow(player, DT);
r.center_zoom = +cam.zoom.toFixed(3);

// 2. 切车身中心（heading=0）：目标 zoom 2.5、目标旋转 -π/2，平滑过渡
cam.toggleMode();
player.heading = 0;
cam.follow(player, DT);
r.smooth_zoom_first = +cam.zoom.toFixed(3);
for (let i = 0; i < 180; i++) cam.follow(player, DT);
r.car_zoom = +cam.zoom.toFixed(3);
r.car_rotation = +cam.rotation.toFixed(3);
r.screen_angle = +normalizeAngle(player.heading + cam.rotation).toFixed(3);
r.zoom_ok = Math.abs(cam.zoom - 4) < 0.05;
r.rot_ok = Math.abs(normalizeAngle(player.heading + cam.rotation) - (-Math.PI / 2)) < 0.05;
r.smooth_ok = cam.zoom > 1 && cam.zoom < 2.5;   // 单帧后未到位（平滑）

// 3. getViewBounds：车身中心下可视世界范围 = 屏幕/zoom
const vb = cam.getViewBounds();
r.view_w = Math.round(vb.w);
r.view_h = Math.round(vb.h);
// 旋转 -90° 后外接宽高交换：w=800/2.5=320、h=1280/2.5=512
r.bounds_ok = Math.abs(vb.w - 800 / 4) < 2 && Math.abs(vb.h - 1280 / 4) < 2;

// 4. 切回中心：zoom 回 1、rotation 回 0
cam.toggleMode();
for (let i = 0; i < 180; i++) cam.follow(player, DT);
r.back_zoom = +cam.zoom.toFixed(3);
r.back_rotation = +cam.rotation.toFixed(3);
r.back_ok = Math.abs(cam.zoom - 1) < 0.05 && Math.abs(cam.rotation) < 0.05;

r.allPass = r.zoom_ok && r.rot_ok && r.smooth_ok && r.bounds_ok && r.back_ok;
console.log(JSON.stringify(r, null, 1));
