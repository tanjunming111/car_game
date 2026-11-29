// 验证档位系统：蠕行/档位/松档降速/刹车/倒车
const fs = require('fs');
const vm = require('vm');
const path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'player.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { PlayerCar, IDLE_SPEED, GEAR_SPEEDS };';
const sandbox = { console, Math, Date };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const { PlayerCar, IDLE_SPEED, GEAR_SPEEDS } = sandbox.__G;
const DT = 1 / 60;

// 模拟输入
function makeInput(keys) {
    return { isDown: (k) => keys.includes(k), wasPressed: () => false };
}

// 跑一段时间直到速度稳定（连续 30 帧变化 < 0.5）
function runUntilStable(player, keys, maxSec = 15) {
    let last = player.speed, stableFrames = 0;
    for (let i = 0; i < maxSec * 60; i++) {
        player.update(makeInput(keys), DT);
        if (Math.abs(player.speed - last) < 0.5) stableFrames++;
        else stableFrames = 0;
        last = player.speed;
        if (stableFrames > 30) break;
    }
    return +player.speed.toFixed(1);
}

const results = {};
const p = new PlayerCar(1345, 1900);

// 1. 只按 W（无档位）→ 蠕行 8km/h = 16px/s
results.w_only = runUntilStable(p, ['w']);
results.w_only_ok = Math.abs(p.speed - IDLE_SPEED) < 1;

// 2. W + J → 30km/h = 60
results.w_j = runUntilStable(p, ['w', 'j']);
results.w_j_ok = Math.abs(p.speed - GEAR_SPEEDS[0]) < 1;

// 3. W + K → 60km/h = 120
results.w_k = runUntilStable(p, ['w', 'k']);
results.w_k_ok = Math.abs(p.speed - GEAR_SPEEDS[1]) < 1;

// 4. W + L → 100km/h = 200
results.w_l = runUntilStable(p, ['w', 'l']);
results.w_l_ok = Math.abs(p.speed - GEAR_SPEEDS[2]) < 1;

// 4b. W + N → 130km/h = 260（4 档）
const pn = new PlayerCar(1345, 1900);
results.w_n = runUntilStable(pn, ['w', 'n']);
results.w_n_ok = Math.abs(pn.speed - GEAR_SPEEDS[3]) < 1;

// 5. 松开 L 但按 W → 缓慢降到 8km/h（16），测 2 秒后的速度（应明显下降但未完全到位，体现"缓慢"）
p.speed = 200; p.targetSpeed = 200;
for (let i = 0; i < 2 * 60; i++) p.update(makeInput(['w']), DT);
results.after_release_l_2s = +p.speed.toFixed(1);
// 2 秒后应降到 200 - 40*2 = 120 附近（缓慢降速 40px/s²）
results.release_l_ok = p.speed > 60 && p.speed < 160;

// 6. 继续按 W 直到降到 8km/h
results.release_l_final = runUntilStable(p, ['w']);
results.release_l_final_ok = Math.abs(p.speed - IDLE_SPEED) < 1;

// 7. 全松 → 缓慢降到 0
results.all_release = runUntilStable(p, []);
results.all_release_ok = Math.abs(p.speed) < 1;

// 8. X 刹车：从 200 按住 X（同时按 W+L 也应被刹车覆盖）→ 较快降到 0
p.speed = 200; p.targetSpeed = 200;
for (let i = 0; i < 60; i++) p.update(makeInput(['x', 'w', 'l']), DT);
results.brake_1s = +p.speed.toFixed(1);
// 刹车 200px/s²，1 秒应到 0
results.brake_ok = p.speed === 0;
// 刹车中途（0.5s）应降到 ~100（较快）
const p2 = new PlayerCar(1345, 1900);
p2.speed = 200; p2.targetSpeed = 200;
for (let i = 0; i < 30; i++) p2.update(makeInput(['x']), DT);
results.brake_half = +p2.speed.toFixed(1);

// 9. 倒车：S + J → -30km/h = -60
const p3 = new PlayerCar(1345, 1900);
results.s_j = runUntilStable(p3, ['s', 'j']);
results.s_j_ok = Math.abs(p3.speed - (-GEAR_SPEEDS[0])) < 1;

// 10. 倒车三档 S+L → -200
const p4 = new PlayerCar(1345, 1900);
results.s_l = runUntilStable(p4, ['s', 'l']);
results.s_l_ok = Math.abs(p4.speed - (-GEAR_SPEEDS[2])) < 1;

// 11. 反向切换：3档前进中按 S+J → 先刹停再反向到 -60
const p5 = new PlayerCar(1345, 1900);
p5.speed = 200; p5.targetSpeed = 200;
let reachedZero = false, minCross = null;
for (let i = 0; i < 5 * 60; i++) {
    p5.update(makeInput(['s', 'j']), DT);
    if (p5.speed === 0 && !reachedZero) { reachedZero = true; minCross = i; }
    if (Math.abs(p5.speed - (-60)) < 1) { results.reverse_final = +p5.speed.toFixed(1); break; }
}
results.reverse_final = results.reverse_final ?? +p5.speed.toFixed(1);
results.reverse_ok = Math.abs(results.reverse_final - (-GEAR_SPEEDS[0])) < 1;

console.log(JSON.stringify({
  idle_8kmh: { speed: results.w_only, ok: results.w_only_ok },
  gear1_30: { speed: results.w_j, ok: results.w_j_ok },
  gear2_60: { speed: results.w_k, ok: results.w_k_ok },
  gear3_100: { speed: results.w_l, ok: results.w_l_ok },
  gear4_130: { speed: results.w_n, ok: results.w_n_ok },
  release_to_idle_2s: { speed: results.after_release_l_2s, slow: results.release_l_ok, final: results.release_l_final, ok: results.release_l_final_ok },
  all_release_to_0: { speed: results.all_release, ok: results.all_release_ok },
  brake_1s: { speed: results.brake_1s, ok: results.brake_ok, half_s: results.brake_half },
  reverse_gear1: { speed: results.s_j, ok: results.s_j_ok },
  reverse_gear3: { speed: results.s_l, ok: results.s_l_ok },
  reverse_switch: { final: results.reverse_final, ok: results.reverse_ok },
  allPass: results.w_only_ok && results.w_j_ok && results.w_k_ok && results.w_l_ok && results.w_n_ok &&
           results.release_l_final_ok && results.all_release_ok && results.brake_ok &&
           results.s_j_ok && results.s_l_ok && results.reverse_ok
}, null, 1));
