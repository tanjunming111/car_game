// 验证：比例尺长度平滑过渡——10m→1m 顺畅缩短，1m→10m 顺畅拉长，无瞬跳
// （逻辑与 main.js update 中一致：targetLen = 模式米数 × PX_PER_METER × 模式目标 zoom，指数衰减插值 rate=8）
const fs = require('fs'); const vm = require('vm'); const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { PX_PER_METER, CAR_VIEW_ZOOM };';
const sandbox = { console, Math, Date };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { PX_PER_METER, CAR_VIEW_ZOOM } = sandbox.__G;

const DT = 1 / 60;
let mode = 'center';              // 'center' 玩家中心 / 'car' 车身中心
let scaleBarLen = 10 * PX_PER_METER;   // 初始 120

function step() {
    const targetLen = (mode === 'car' ? 1 : 10) * PX_PER_METER * (mode === 'car' ? CAR_VIEW_ZOOM : 1);
    scaleBarLen += (targetLen - scaleBarLen) * Math.min(1, 8 * DT);
}

const r = {};
const C = CAR_VIEW_ZOOM;

// 1. 玩家中心稳定态：120
for (let i = 0; i < 120; i++) step();
r.center_stable = +scaleBarLen.toFixed(1);
r.center_ok = Math.abs(scaleBarLen - 120) < 1;

// 2. 切到车身中心：应单调缩短 120 → 60（10m→1m 顺畅缩短）
mode = 'car';
let prev = scaleBarLen, maxJump = 0, monoShrink = true;
const shrinkTrace = [];
for (let i = 0; i < 180; i++) {
    step();
    const d = scaleBarLen - prev;
    maxJump = Math.max(maxJump, Math.abs(d));
    if (d > 0.01) monoShrink = false;
    prev = scaleBarLen;
    if (i < 30 && i % 5 === 0) shrinkTrace.push(+scaleBarLen.toFixed(1));
}
r.shrink_trace = shrinkTrace;
r.car_stable = +scaleBarLen.toFixed(1);
r.shrink_ok = monoShrink && maxJump < 30 && Math.abs(scaleBarLen - 60) < 1;

// 3. 切回玩家中心：应单调拉长 60 → 120（1m→10m 顺畅拉长）
mode = 'center';
prev = scaleBarLen; maxJump = 0;
let monoGrow = true;
const growTrace = [];
for (let i = 0; i < 180; i++) {
    step();
    const d = scaleBarLen - prev;
    maxJump = Math.max(maxJump, Math.abs(d));
    if (d < -0.01) monoGrow = false;
    prev = scaleBarLen;
    if (i < 30 && i % 5 === 0) growTrace.push(+scaleBarLen.toFixed(1));
}
r.grow_trace = growTrace;
r.back_stable = +scaleBarLen.toFixed(1);
r.grow_ok = monoGrow && maxJump < 30 && Math.abs(scaleBarLen - 120) < 1;

r.allPass = r.center_ok && r.shrink_ok && r.grow_ok;
console.log(JSON.stringify(r, null, 1));
