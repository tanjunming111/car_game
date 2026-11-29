const fs = require('fs'), vm = require('vm'), path = require('path');
const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js','utils.js','map.js','traffic.js','player.js','ai.js','pedestrian.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir,f),'utf8')).join('\n');
code += '\n;globalThis.__G = { CityMap, TrafficLightSystem, PlayerCar, PedestrianManager };';
const sandbox = { console, Math, Date, performance:{now:()=>Date.now()}, window:{}, document:{addEventListener:()=>{},removeEventListener:()=>{}} };
vm.createContext(sandbox);
vm.runInContext(code, sandbox);
const G = sandbox.__G;
const { CityMap, TrafficLightSystem, PlayerCar, PedestrianManager } = G;
const DT = 1/60;
const map = new CityMap();
const t = new TrafficLightSystem();
const mgr = new PedestrianManager();
for (let i = 0; i < 80; i++) mgr.spawnPedestrian(map);
const player = new PlayerCar(500, 500);
const prev = new Map();   // 用对象引用做 key
const teleports = [];
let idc = 0;
for (const p of mgr.pedestrians) { prev.set(p, { x: p.x, y: p.y, state: p.state }); }
for (let i = 0; i < 60 * 30; i++) {
    mgr.update(DT, t, map, player, []);
    for (const p of mgr.pedestrians) {
        const old = prev.get(p);
        if (old && p.state !== 'flying' && p.state !== 'down' && old.state !== 'flying' && old.state !== 'down') {
            const dist = Math.hypot(p.x - old.x, p.y - old.y);
            if (dist > 45) {
                teleports.push({ frame: i, id: p._id || -1, state: p.state, dist: Math.round(dist),
                    from: [Math.round(old.x), Math.round(old.y)], to: [Math.round(p.x), Math.round(p.y)] });
            }
        }
        prev.set(p, { x: p.x, y: p.y, state: p.state });
    }
}
console.log('总帧数:', 60*30, '瞬移次数(>45px):', teleports.length);
teleports.slice(0, 25).forEach(tp => console.log(JSON.stringify(tp)));
