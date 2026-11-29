// 验证相机双视角（zoom + rotation + 玩家屏幕位置，三者平滑过渡无突变）
// 车身中心：玩家屏幕位置平滑滑到 (屏幕中心x, 3/4 高度)
const fs = require('fs'); const vm = require('vm'); const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'camera.js', 'player.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { Camera, PlayerCar, normalizeAngle, CAR_VIEW_ZOOM, CAR_VIEW_Y_RATIO };';
const sandbox = { console, Math, Date, performance: { now: () => Date.now() } };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { Camera, PlayerCar, normalizeAngle, CAR_VIEW_ZOOM, CAR_VIEW_Y_RATIO } = sandbox.__G;
const DT = 1 / 60;
const W = 1280, H = 800;
const canvas = { clientWidth: W, clientHeight: H };
const cam = new Camera(canvas);
const player = new PlayerCar(1345, 1900);   // 游戏实际起点
const r = {};

// 玩家屏幕位置换算（与 begin 变换一致：screen = 中心 + zoom*R*(p - cameraCenter)）
function screenPos(p) {
    const rad = cam.rotation;
    const ccx = cam.x + W / 2, ccy = cam.y + H / 2;
    const dx = p.x - ccx, dy = p.y - ccy;
    return {
        x: W / 2 + cam.zoom * (dx * Math.cos(rad) - dy * Math.sin(rad)),
        y: H / 2 + cam.zoom * (dx * Math.sin(rad) + dy * Math.cos(rad))
    };
}

// 1. 玩家中心（zoom 1, rot 0）：玩家屏幕 (640, 400) 正中；可视范围 = 屏幕
cam.follow(player, DT);
let sp = screenPos(player);
r.center_screen = { x: Math.round(sp.x), y: Math.round(sp.y) };
r.center_screen_ok = Math.abs(sp.x - W / 2) < 1 && Math.abs(sp.y - H / 2) < 1;
let vb = cam.getViewBounds();
r.center_ok = r.center_screen_ok && Math.abs(vb.w - W) < 1 && Math.abs(vb.h - H) < 1;

// 2. 切到车身中心：逐帧追踪玩家屏幕位置，验证平滑（无瞬移 + 单调收敛）且最终到位
cam.toggleMode();
player.heading = 0;
const totalShift = H * (CAR_VIEW_Y_RATIO - 0.5);   // 全量位移 200px
// 指数衰减首帧理论位移 = 全量 × rate/60 = 200×8/60 ≈ 26.7px；无瞬移要求首帧位移 < 全量的 1/2 且逐帧递减
let prevY = screenPos(player).y;
let maxJump = 0, monoOk = true, decelOk = true, lastDelta = Infinity;
for (let i = 0; i < 300; i++) {
    cam.follow(player, DT);
    const sy = screenPos(player).y;
    const d = sy - prevY;
    maxJump = Math.max(maxJump, Math.abs(d));
    if (d < -0.5) monoOk = false;              // 应单调下滑（从 400 滑到 600）
    if (Math.abs(d) > lastDelta + 1) decelOk = false;   // 位移应逐帧递减（减速收敛）
    lastDelta = Math.abs(d);
    prevY = sy;
}
vb = cam.getViewBounds();
sp = screenPos(player);
r.smooth_posRatio_1f = +cam.posRatio.toFixed(3);       // 稳定后
r.car_zoom = +cam.zoom.toFixed(2);
r.car_rot = +cam.rotation.toFixed(2);
r.car_screen = { x: Math.round(sp.x), y: Math.round(sp.y) };
r.car_screen_ok = Math.abs(sp.x - W / 2) < 2 && Math.abs(sp.y - H * CAR_VIEW_Y_RATIO) < 2;
r.max_jump_px = +maxJump.toFixed(2);
r.no_teleport = maxJump < totalShift * 0.5;    // 无瞬移（首帧位移远小于全量）
r.smooth_ok = r.no_teleport && monoOk && decelOk;      // 无瞬移 + 单调 + 减速收敛
r.car_size_ok = Math.abs(vb.w - H / CAR_VIEW_ZOOM) < 2 && Math.abs(vb.h - W / CAR_VIEW_ZOOM) < 2;
r.car_zoom_ok = Math.abs(cam.zoom - CAR_VIEW_ZOOM) < 0.05;
r.screen_angle = +normalizeAngle(player.heading + cam.rotation).toFixed(2);
r.car_rot_ok = Math.abs(r.screen_angle + 1.571) < 0.05;
r.posRatio_ok = Math.abs(cam.posRatio - CAR_VIEW_Y_RATIO) < 0.01;

// 3. 其他车头方向（heading=π/2 朝下）玩家仍在 (640, 600)
player.heading = Math.PI / 2;
for (let i = 0; i < 300; i++) cam.follow(player, DT);
sp = screenPos(player);
r.heading_pi2_screen = { x: Math.round(sp.x), y: Math.round(sp.y) };
r.p2_ok = Math.abs(sp.x - W / 2) < 2 && Math.abs(sp.y - H * CAR_VIEW_Y_RATIO) < 2;

// 4. 切回中心：同样平滑，无突变
cam.toggleMode();
prevY = screenPos(player).y;
let maxJump2 = 0;
let lastDelta2 = Infinity, decelOk2 = true;
for (let i = 0; i < 300; i++) {
    cam.follow(player, DT);
    const sy = screenPos(player).y;
    const d = sy - prevY;
    maxJump2 = Math.max(maxJump2, Math.abs(d));
    if (Math.abs(d) > lastDelta2 + 1) decelOk2 = false;
    lastDelta2 = Math.abs(d);
    prevY = sy;
}
sp = screenPos(player);
r.back_screen = { x: Math.round(sp.x), y: Math.round(sp.y) };
r.back_jump_px = +maxJump2.toFixed(2);
r.back_ok = Math.abs(cam.zoom - 1) < 0.05 && Math.abs(cam.rotation) < 0.05
            && Math.abs(sp.x - W / 2) < 2 && Math.abs(sp.y - H / 2) < 2
            && maxJump2 < totalShift * 0.5 && decelOk2;

r.allPass = r.center_ok && r.car_screen_ok && r.smooth_ok && r.car_size_ok &&
            r.car_zoom_ok && r.car_rot_ok && r.posRatio_ok && r.p2_ok && r.back_ok;
console.log(JSON.stringify(r, null, 1));
