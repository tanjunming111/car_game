// 验证 J 档前进时 Q/E/A/D 转向是否生效（Q 左转、E 右转问题排查）
// 用法：node verify_steer_q.js
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'player.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { PlayerCar };';
const sandbox = { console, Math, Date };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { PlayerCar } = sandbox.__G;
const DT = 1 / 60;

function makeInput(keys) {
    return { isDown: (k) => keys.includes(k), wasPressed: () => false };
}

const deg = (r) => Math.round(r * 180 / Math.PI);

// 从朝上(heading=-90°)开始，J档+W+转向键跑 2 秒
function runSteer(keys, sec = 2) {
    const p = new PlayerCar(1000, 1000);
    for (let i = 0; i < sec * 60; i++) p.update(makeInput(keys), DT);
    return p;
}

const results = {};
const q = runSteer(['j', 'w', 'q']);
results.q = { headingDeg: deg(q.heading), steerDeg: deg(q.steerAngle), speed: +q.speed.toFixed(1) };
const e = runSteer(['j', 'w', 'e']);
results.e = { headingDeg: deg(e.heading), steerDeg: deg(e.steerAngle), speed: +e.speed.toFixed(1) };
const a = runSteer(['j', 'w', 'a']);
results.a = { headingDeg: deg(a.heading), steerDeg: deg(a.steerAngle), speed: +a.speed.toFixed(1) };
const d = runSteer(['j', 'w', 'd']);
results.d = { headingDeg: deg(d.heading), steerDeg: deg(d.steerAngle), speed: +d.speed.toFixed(1) };
const noTurn = runSteer(['j', 'w']);
results.noTurn = { headingDeg: deg(noTurn.heading), steerDeg: deg(noTurn.steerAngle), speed: +noTurn.speed.toFixed(1) };

// 判定：起始 heading = -90°（朝上）
// 左转（Q/A）→ heading 减小（更负）；右转（E/D）→ heading 增大（更正）
const qLeft = q.heading < -Math.PI / 2 - 0.1;
const eRight = e.heading > -Math.PI / 2 + 0.1;
const aLeft = a.heading < -Math.PI / 2 - 0.1;
const dRight = d.heading > -Math.PI / 2 + 0.1;
results.judgement = { qLeft, eRight, aLeft, dRight };
results.allPass = qLeft && eRight && aLeft && dRight;
console.log(JSON.stringify(results, null, 1));
