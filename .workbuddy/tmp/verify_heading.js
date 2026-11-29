// 验证车头渲染方向与物理行驶方向一致
// 渲染：局部车头朝 (0,-1)，rotate(heading + PI/2) 后车头世界方向 = R(h+PI/2)·(0,-1)
const R = (a) => (v) => [Math.cos(a)*v[0]-Math.sin(a)*v[1], Math.sin(a)*v[0]+Math.cos(a)*v[1]];
const headingToVel = (h) => [Math.cos(h), Math.sin(h)];  // 物理速度方向（前进）

const cases = [
    ['上(朝北)', -Math.PI/2],
    ['右(朝东)', 0],
    ['下(朝南)', Math.PI/2],
    ['左(朝西)', Math.PI],
];

console.log('方向 | 物理速度方向 | 渲染后车头方向 | 夹角(度)');
let allOk = true;
for (const [name, h] of cases) {
    const vel = headingToVel(h);
    const front = R(h + Math.PI/2)([0, -1]);  // 修正后的渲染车头
    const dot = vel[0]*front[0] + vel[1]*front[1];
    const angle = Math.acos(Math.min(1, Math.max(-1, dot))) * 180 / Math.PI;
    const ok = angle < 0.01;
    if (!ok) allOk = false;
    console.log(`${name} | (${vel[0].toFixed(2)},${vel[1].toFixed(2)}) | (${front[0].toFixed(2)},${front[1].toFixed(2)}) | ${angle.toFixed(3)} ${ok?'OK':'MISMATCH'}`);
}
console.log(allOk ? '\n结论：车头方向 = 行驶方向，修正生效' : '\n结论：仍有偏差');
