// ============================================================
// 无头试玩模拟：加载游戏核心逻辑，模拟玩家操作，收集行为数据
// ============================================================
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'map.js', 'traffic.js', 'player.js', 'ai.js', 'collision.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
// 导出类到全局，供测试代码引用
code += '\n;globalThis.__G = { CityMap, TrafficLightSystem, PlayerCar, AIVehicle, AICarManager, CollisionSystem, TILE_SIZE, GRID_COLS, GRID_ROWS, WORLD_WIDTH, WORLD_HEIGHT, ROAD_OFFSET, SIDEWALK_WIDTH, LANE_WIDTH, ROAD_WIDTH };';

// 浏览器环境 stub
const sandbox = {
    console,
    Math,
    Date,
    performance: { now: () => Date.now() },
    window: {},
    document: { addEventListener: () => {}, removeEventListener: () => {} }
};
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'game.js' });

const G = sandbox.__G;
const { CityMap, TrafficLightSystem, PlayerCar, AIVehicle, AICarManager, CollisionSystem, TILE_SIZE, GRID_COLS, GRID_ROWS, WORLD_WIDTH, WORLD_HEIGHT, ROAD_OFFSET, SIDEWALK_WIDTH, LANE_WIDTH, ROAD_WIDTH } = G;

const DT = 1 / 60;

// ---- 模拟输入 ----
function makeInput() {
    const keys = {};
    return {
        keys,
        press: k => keys[k] = true,
        release: k => keys[k] = false,
        isDown: k => keys[k] === true,
        wasPressed: () => false,
        clearJustPressed: () => {}
    };
}

// ---- 工具：判断点是否在道路区域内（含 6px 缓冲） ----
function inRoadArea(map, x, y) {
    const col = Math.floor(x / TILE_SIZE);
    const row = Math.floor(y / TILE_SIZE);
    const tile = map.getTile(col, row);
    if (!tile) return false;
    if (tile.type === 'building') return false;
    const b = map.getRoadBounds(tile);
    if (!b) return false;
    const m = 6;
    return x >= b.x - m && x <= b.x + b.w + m && y >= b.y - m && y <= b.y + b.h + m;
}

const results = {};

// ============================================================
// 场景 1：玩家按住 W 直线行驶 6 秒
// ============================================================
{
    const map = new CityMap();
    const input = makeInput();
    const player = new PlayerCar(6 * TILE_SIZE + TILE_SIZE / 2 + LANE_WIDTH / 2 + LANE_WIDTH, 9 * TILE_SIZE + TILE_SIZE / 2);

    const coll = new CollisionSystem();
    input.press('w');

    let mapHits = 0, aiHits = 0;
    let offRoadFrames = 0;
    for (let i = 0; i < 6 * 60; i++) {
        player.update(input, DT);
        if (coll.checkMapCollision(player, map)) mapHits++;
        if (coll.checkAICollision(player, [])) aiHits++;
        if (!inRoadArea(map, player.x, player.y)) offRoadFrames++;
    }
    results.s1_forward = {
        start: { x: 6*200+100+45, y: 9*200+100 },
        end: { x: Math.round(player.x), y: Math.round(player.y), heading: +(player.heading).toFixed(2) },
        finalSpeed: +player.speed.toFixed(1),
        mapCollisions: mapHits,
        offRoadFrames,
        note: offRoadFrames === 0 ? '全程在道路内' : '出现离开道路的情况'
    };
}

// ============================================================
// 场景 2：玩家开上人行道（故意切角）
// ============================================================
{
    const map = new CityMap();
    const input = makeInput();
    // 放到 col=6 垂直道路的左侧人行道带：x = tile.x+22(offset) 到 +40；取 1231
    const sidewalkX = 6 * TILE_SIZE + ROAD_OFFSET + SIDEWALK_WIDTH / 2; // 1222+9=1231
    const player = new PlayerCar(sidewalkX, 9 * TILE_SIZE + 60);

    const coll = new CollisionSystem();
    input.press('w');

    let mapHits = 0;
    let frames = 3 * 60;
    for (let i = 0; i < frames; i++) {
        player.update(input, DT);
        if (coll.checkMapCollision(player, map)) mapHits++;
    }
    results.s2_sidewalk = {
        sidewalkX,
        endX: +player.x.toFixed(1),
        endY: +player.y.toFixed(1),
        mapCollisions: mapHits,
        speed: +player.speed.toFixed(1),
        onSidewalk: player.y < 9 * TILE_SIZE + 100,
        note: mapHits === 0 ? '允许驶入人行道（预期行为，不再弹回道路）' : '被碰撞拦截'
    };
}

// ============================================================
// 场景 3：玩家顶住静止 AI 车，测试穿模
// ============================================================
{
    const map = new CityMap();
    const input = makeInput();
    const player = new PlayerCar(6*200+145, 8*200+100); // lane3

    // AI 车停在玩家正前方（同车道）
    const aiCar = new AIVehicle(6*200+145, 8*200+100 - 60, 'north');
    aiCar.speed = 0;
    aiCar.stopped = true;
    aiCar.stopTimer = 999;
    const coll = new CollisionSystem();
    input.press('w');

    let minDist = 1e9;
    let overlapFrames = 0;
    for (let i = 0; i < 3 * 60; i++) {
        player.update(input, DT);
        coll.checkAICollision(player, [aiCar]);
        const d = Math.hypot(player.x - aiCar.x, player.y - aiCar.y);
        minDist = Math.min(minDist, d);
        if (d < 25) overlapFrames++;
    }
    results.s3_pushThrough = {
        minDist: +minDist.toFixed(1),
        overlapFrames,
        playerPos: { x: +player.x.toFixed(1), y: +player.y.toFixed(1) },
        aiPos: { x: +aiCar.x.toFixed(1), y: +aiCar.y.toFixed(1) },
        note: overlapFrames > 0 ? '玩家与 AI 车重叠穿模' : '未重叠'
    };
}

// ============================================================
// 场景 4：AI 车遇红灯时的停车行为
// ============================================================
{
    const map = new CityMap();
    const lights = new TrafficLightSystem();
    lights.update(DT, 20); // 先驱动一段时间，让灯进入稳定相位
    // 找一个南北向红灯的路口
    let target = null;
    for (const [k, l] of lights.lights) {
        if (l.nsState === 'red') { target = { col: l.col, row: l.row, key: k }; break; }
    }
    const cx = target.col * 200 + 100;
    const cy = target.row * 200 + 100;
    // 在南侧 150px 放一辆朝北行驶的 AI 车（还在路口格子的下一格）
    const aiCar = new AIVehicle(cx, cy + 150, 'north');
    const all = [aiCar];
    let minDistToCenter = 1e9;
    let framesInIntersection = 0;
    let stopCount = 0;
    let wasStopped = false;
    const positions = [];

    for (let i = 0; i < 8 * 60; i++) {
        aiCar.update(DT, lights, all, map, null);
        const d = Math.hypot(aiCar.x - cx, aiCar.y - cy);
        minDistToCenter = Math.min(minDistToCenter, d);
        if (d < 100) framesInIntersection++;
        if (aiCar.stopped && !wasStopped) stopCount++;
        wasStopped = aiCar.stopped;
        if (i % 60 === 0) positions.push({ t: i / 60, y: +aiCar.y.toFixed(0), stopped: aiCar.stopped });
    }
    results.s4_redLight = {
        intersection: target.key,
        lightState: lights.getLightState(target.col, target.row, 'north'),
        minDistToCenter: +minDistToCenter.toFixed(1),
        stopCount,
        finalPos: { x: +aiCar.x.toFixed(1), y: +aiCar.y.toFixed(1) },
        samples: positions,
        note: minDistToCenter < 100 - 80 ? '车停进了路口内部' : '停在路口外'
    };
}

// ============================================================
// 场景 5：AI 同向追尾测试（前车慢，后车快）
// ============================================================
{
    const map = new CityMap();
    const lights = new TrafficLightSystem();
    const front = new AIVehicle(6*200+145, 8*200+100 - 80, 'north');
    front.speed = 40;
    const rear = new AIVehicle(6*200+145, 8*200+100 + 40, 'north');
    rear.speed = 100;
    const all = [front, rear];
    const coll = new CollisionSystem();

    let minDist = 1e9;
    let minDistViaRect = 1e9;
    for (let i = 0; i < 20 * 60; i++) {
        front.update(DT, lights, all, map, null);
        rear.update(DT, lights, all, map, null);
        coll.checkAIAICollision(all);
        const d = Math.hypot(front.x - rear.x, front.y - rear.y);
        minDist = Math.min(minDist, d);
        // 矩形中心距（车长32）：纵向重叠 = 32 - 垂直距离
        const vGap = Math.abs(front.y - rear.y);
        minDistViaRect = Math.min(minDistViaRect, vGap);
    }
    results.s5_tailgate = {
        minCenterDist: +minDist.toFixed(1),
        minVerticalGap: +minDistViaRect.toFixed(1),
        carLength: 32,
        frontY: +front.y.toFixed(1),
        rearY: +rear.y.toFixed(1),
        note: minDistViaRect < 32 ? '两车纵向重叠（穿模）' : '未重叠'
    };
}

// ============================================================
// 场景 6：大屏相机越界（canvas 宽/高 > 世界尺寸）
// ============================================================
{
    // 复现 camera.follow 的 clamp 逻辑
    const cam = { x: 0, y: 0 };
    const fakeCanvas = { width: 2560, height: 1440 };
    const worldW = GRID_COLS * TILE_SIZE;   // 2200
    const worldH = GRID_ROWS * TILE_SIZE;   // 2200
    const target = { x: 2000, y: 2000 };
    cam.x = target.x - fakeCanvas.width / 2;   // 2000-1280=720
    cam.y = target.y - fakeCanvas.height / 2;  // 2000-720=1280
    // 模拟 Camera.follow 内的 clamp
    const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
    cam.x = clamp(cam.x, 0, worldW - fakeCanvas.width);   // clamp(720, 0, -360) -> -360
    cam.y = clamp(cam.y, 0, worldH - fakeCanvas.height);  // clamp(1280, 0, -360) -> -360
    results.s6_bigScreen = {
        canvasW: fakeCanvas.width, canvasH: fakeCanvas.height,
        worldW, worldH,
        camX: cam.x, camY: cam.y,
        note: (cam.x < 0 || cam.y < 0) ? '相机负坐标（bug）' : 'clamp 正常（世界外显示草地背景）'
    };
}

// ============================================================
// 场景 7：玩家闯红灯无惩罚（行为验证）
// ============================================================
{
    const map = new CityMap();
    const lights = new TrafficLightSystem();
    lights.update(DT, 20);
    const input = makeInput();
    const player = new PlayerCar(6*200+145, 9*200+100);

    const coll = new CollisionSystem();
    input.press('w');

    let redFrames = 0, totalFrames = 0;
    for (let i = 0; i < 10 * 60; i++) {
        player.update(input, DT);
        const tile = map.getTileAt(player.x, player.y);
        if (tile && tile.type === 'intersection') {
            totalFrames++;
            const green = lights.isGreen(tile.col, tile.row, 'north');
            if (!green) redFrames++;
        }
        coll.checkMapCollision(player, map);
        coll.checkAICollision(player, []);
    }
    results.s7_redLightRun = {
        framesInIntersection: totalFrames,
        framesAtRed: redFrames,
        note: redFrames > 0 ? '玩家在红灯期间照常通过路口（无任何惩罚）' : '未遇到红灯'
    };
}

// ============================================================
// 场景 8：AI 车在路口中心转弯是否为瞬间跳变
// ============================================================
{
    const map = new CityMap();
    const lights = new TrafficLightSystem();
    lights.update(DT, 20);
    // 手动让 (4,4) 路口南北向绿灯
    const key = '4,4';
    const l = lights.lights.get(key);
    l.nsState = 'green'; l.ewState = 'red';

    const aiCar = new AIVehicle(4*200+100, 4*200+100 + 150, 'north');
    const all = [aiCar];
    let maxHeadingJump = 0;
    let prevHeading = aiCar.heading;
    let directionChanges = 0;
    let lastDir = 'north';
    let jumpFrames = [];
    let frame = 0;
    for (let i = 0; i < 6 * 60; i++) {
        frame++;
        aiCar.update(DT, lights, all, map, null);
        // 差值先归一化到 [-PI, PI]（避免 +PI/-PI 边界误报为跳变）
        let jump = aiCar.heading - prevHeading;
        while (jump > Math.PI) jump -= Math.PI * 2;
        while (jump < -Math.PI) jump += Math.PI * 2;
        jump = Math.abs(jump);
        if (jump > 0.5) {
            maxHeadingJump = Math.max(maxHeadingJump, jump);
            jumpFrames.push({ frame, dir: aiCar.direction, jump: +jump.toFixed(2) });
        }
        prevHeading = aiCar.heading;
        if (aiCar.direction !== lastDir) { directionChanges++; lastDir = aiCar.direction; }
    }
    results.s8_snapTurn = {
        maxHeadingJump: +maxHeadingJump.toFixed(3),
        directionChanges,
        jumpFrames: jumpFrames.slice(0, 3),
        note: maxHeadingJump > 0.5 ? '转向为单帧瞬间跳变（无转弯动画）' : '平滑转向'
    };
}

// ============================================================
// 场景 9：路口内不同方向 AI 车相遇（绿灯相位，模拟冲突）
// ============================================================
{
    const map = new CityMap();
    const lights = new TrafficLightSystem();
    // 手动构造最不利情况：north 车与 east 车同时绿灯进入路口
    const key = '6,6';
    const l = lights.lights.get(key);
    l.nsState = 'green'; l.ewState = 'red';

    const northCar = new AIVehicle(6*200+100, 6*200+100 + 80, 'north');
    const eastCar = new AIVehicle(6*200+100 - 80, 6*200+100, 'east');
    // 强制让 east 车忽略红灯直接通过（模拟黄灯抢行/相位切换瞬间）
    const all = [northCar, eastCar];
    let minDist = 1e9;
    let overlapFrames = 0;
    for (let i = 0; i < 5 * 60; i++) {
        northCar.update(DT, lights, all, map, null);
        eastCar.update(DT, lights, all, map, null);
        const d = Math.hypot(northCar.x - eastCar.x, northCar.y - eastCar.y);
        minDist = Math.min(minDist, d);
        if (d < 25) overlapFrames++;
    }
    results.s9_crossConflict = {
        minDist: +minDist.toFixed(1),
        overlapFrames,
        northCar: { x: +northCar.x.toFixed(1), y: +northCar.y.toFixed(1), stopped: northCar.stopped },
        eastCar: { x: +eastCar.x.toFixed(1), y: +eastCar.y.toFixed(1), stopped: eastCar.stopped },
        note: overlapFrames > 0 ? '路口内不同方向 AI 车重叠穿模' : '未重叠'
    };
}

// ============================================================
// 场景 10：设施（公园/球场/停车场）可驶入；AI 不驶入设施
// ============================================================
{
    const map = new CityMap();
    const coll = new CollisionSystem();
    const facilityTile = map.tiles.find(t => t.type === 'park' || t.type === 'court' || t.type === 'parking');
    const fx = facilityTile.x + TILE_SIZE / 2;
    const fy = facilityTile.y + TILE_SIZE / 2;

    // 10a：玩家在设施格内自由行驶（无碰撞）
    const input = makeInput();
    const player = new PlayerCar(fx - 60, fy);
    player.heading = 0; // 朝东穿过设施格
    input.press('w');
    input.press('l');   // 三档加速
    let facilityHits = 0;
    for (let i = 0; i < 3 * 60; i++) {
        player.update(input, DT);
        if (coll.checkMapCollision(player, map)) facilityHits++;
    }
    const playerMoved = Math.abs(player.x - (fx - 60)) > 100;
    results.s10a_facilityDrive = {
        hits: facilityHits,
        endX: +player.x.toFixed(1),
        moved: playerMoved,
        note: (facilityHits === 0 && playerMoved) ? '玩家可自由驶入设施（无碰撞）✓' : '玩家被设施阻挡 ✗'
    };

    // 10b：AI 车放在设施格内 → 判定为出车道（AI 不驶入设施）
    const ai = new AIVehicle(fx, fy, 'north');
    const cars10 = [ai];
    for (let i = 0; i < 60; i++) {
        ai.update(DT, new TrafficLightSystem(), cars10, map, null);
    }
    results.s10b_aiFacility = {
        offRoad: ai.offRoad === true,
        note: ai.offRoad ? 'AI 不驶入设施（判定出车道）✓' : 'AI 停留在设施内 ✗'
    };
}

// ============================================================
// 场景 11：黄灯规则（越线继续 / 未越线停止）
// ============================================================
{
    const map = new CityMap();
    const lights = new TrafficLightSystem();
    lights.update(DT, 20);
    // 手动设为黄灯（南北向）
    const key = '6,2';
    const l = lights.lights.get(key);
    l.nsState = 'yellow';

    // 车A：未越过停止线（在停止线外，y > stopPosY）；north 车停止线在南侧
    const stopPosY = 2 * 200 + (200 - 6) + 20; // tile.y + TILE_SIZE - STOP_LINE_OFFSET + back = 614
    const carA = new AIVehicle(6*200+145, stopPosY + 60, 'north');
    // 车B：已越过停止线（y < stopPosY）
    const carB = new AIVehicle(6*200+145, stopPosY - 40, 'north');

    const allA = [carA], allB = [carB];
    for (let i = 0; i < 3 * 60; i++) {
        carA.update(DT, lights, allA, map, null);
        carB.update(DT, lights, allB, map, null);
    }
    results.s11_yellowLight = {
        stopPosY,
        carA: { y: +carA.y.toFixed(1), stopped: carA.stopped, waiting: carA.waitingForLight },
        carB: { y: +carB.y.toFixed(1), stopped: carB.stopped, waiting: carB.waitingForLight },
        noteA: carA.stopped ? '未越线：黄灯停车 ✓' : '未越线：错误地继续走了 ✗',
        noteB: carB.stopped ? '已越线：错误地停车了 ✗' : '已越线：黄灯继续通行 ✓'
    };
}

// ============================================================
// 场景 12：顶车推动 + 超出机动车道 30s 消失
// ============================================================
{
    const map = new CityMap();
    const coll = new CollisionSystem();
    // 12a：玩家从南侧顶 AI 车（同车道，AI 车朝北）
    const input = makeInput();
    const player = new PlayerCar(6*200+145, 8*200+100 + 60);
    player.heading = -Math.PI / 2; // 朝北
    const aiCar = new AIVehicle(6*200+145, 8*200+100, 'north');
    aiCar.speed = 0; aiCar.stopped = true; aiCar.stopTimer = 999;
    input.press('w');
    const aiStartY = aiCar.y;
    let overlapFrames = 0;
    for (let i = 0; i < 5 * 60; i++) {
        player.update(input, DT);
        coll.checkMapCollision(player, map);
        coll.checkAICollision(player, [aiCar], DT);
        const d = Math.hypot(player.x - aiCar.x, player.y - aiCar.y);
        if (d < 25) overlapFrames++;
    }
    results.s12a_push = {
        aiMoved: +(aiStartY - aiCar.y).toFixed(1),
        aiY: +aiCar.y.toFixed(1),
        overlapFrames,
        note: aiStartY - aiCar.y > 30 ? 'AI 车被明显推动（顶车生效）' : 'AI 车几乎没动'
    };

    // 12b：AI 车被放到人行道上（超出机动车道）→ offRoad → 30s 后消失
    const lights2 = new TrafficLightSystem();
    lights2.update(DT, 20);
    const aiOff = new AIVehicle(6*200+1231 - 1200, 9*200+100, 'north'); // x 在人行道带
    aiOff.x = 1231; // 直接放到人行道 x
    const allOff = [aiOff];
    for (let i = 0; i < 5 * 60; i++) aiOff.update(DT, lights2, allOff, map, null);
    const offDetected = aiOff.offRoad;
    // 再等 30 秒
    for (let i = 0; i < 31 * 60; i++) aiOff.update(DT, lights2, allOff, map, null);
    results.s12b_offRoad = {
        offDetected,
        aliveAfter35s: aiOff.alive,
        note: offDetected && !aiOff.alive ? '出车道后停住，30s 后自动消失 ✓' : '未按预期消失'
    };
}

// ============================================================
// 场景 13：对向车迎面避让（前方矩形带，任意方向）
// ============================================================
{
    const map = new CityMap();
    const lights = new TrafficLightSystem();
    lights.update(DT, 20);
    const northCar = new AIVehicle(6*200+145, 9*200+100 - 60, 'north');  // 朝北
    const southCar = new AIVehicle(6*200+145, 9*200+100 - 130, 'south'); // 迎面来车（朝南）
    const all = [northCar, southCar];
    let minGap = 1e9;
    for (let i = 0; i < 5 * 60; i++) {
        northCar.update(DT, lights, all, map, null);
        southCar.update(DT, lights, all, map, null);
        minGap = Math.min(minGap, Math.abs(northCar.y - southCar.y));
    }
    results.s13_headOnAvoid = {
        minGap: +minGap.toFixed(1),
        northStopped: northCar.stopped,
        southStopped: southCar.stopped,
        note: minGap < 30 ? '两车相撞！' : '对向避让成功，未碰撞'
    };
}

// ============================================================
// 场景 14：撞上且无法脱困，30s 后自动消失
// ============================================================
{
    const map = new CityMap();
    const lights = new TrafficLightSystem();
    lights.update(DT, 20);
    const car = new AIVehicle(6*200+145, 9*200+100, 'north');
    // 模拟被撞卡住
    car.stopped = true;
    car.stopTimer = 999;
    car.speed = 0;
    const all = [car];
    for (let i = 0; i < 31 * 60; i++) car.update(DT, lights, all, map, null);
    results.s14_stuck = {
        aliveAfter31s: car.alive,
        note: car.alive ? '卡住 30s 未消失 ✗' : '卡住 30s 后自动消失 ✓'
    };
}

// ============================================================
// 场景 15：红灯停车不越线、不瞬移（停在各自方向的停止线后）
// ============================================================
{
    const map = new CityMap();
    const lights = new TrafficLightSystem();
    lights.update(DT, 20);
    const key = '6,4';
    const l = lights.lights.get(key);
    l.nsState = 'red'; l.ewState = 'green';
    const cx = 6*200+100, cy = 4*200+100;   // 路口中心
    const tileY = 4*200;
    // north 车（朝北，从南来）停止线在南侧 y=980；south 车（朝南）停止线在北侧 y=820
    const northCar = new AIVehicle(6*200+145, cy + 150, 'north');
    const southCar = new AIVehicle(6*200+145, cy - 150, 'south');
    const all = [northCar, southCar];
    for (let i = 0; i < 5 * 60; i++) {
        northCar.update(DT, lights, all, map, null);
        southCar.update(DT, lights, all, map, null);
    }
    const northStop = 4*200 + (200 - 6);  // 南侧停止线 y=994
    const southStop = 4*200 + 6;          // 北侧停止线 y=806
    // 车滑行停在停止线前（车头距线4px）：north 车中心≈1014，south 车中心≈786
    const northOk = northCar.y >= northStop + 14 && northCar.y <= cy + 160;  // 停止线外（南侧），未越线未瞬移
    const southOk = southCar.y <= southStop - 14 && southCar.y >= cy - 160;  // 停止线外（北侧）
    results.s15_noTeleport = {
        northCar: { y: +northCar.y.toFixed(1), stopLine: northStop, stopped: northCar.stopped },
        southCar: { y: +southCar.y.toFixed(1), stopLine: southStop, stopped: southCar.stopped },
        note: (northOk && southOk)
            ? '两车停在各自方向停止线外，不越线不瞬移 ✓'
            : '位置异常：可能越线或瞬移到对面 ✗'
    };
}

// ============================================================
// 场景 16：AI 车遇到前方停着的玩家车，应停车避让
// ============================================================
{
    const map = new CityMap();
    const lights = new TrafficLightSystem();
    lights.update(DT, 20);
    const input = makeInput();
    const player = new PlayerCar(6*200+145, 9*200+100 - 100);  // 停在 AI 前方
    player.speed = 0;
    const aiCar = new AIVehicle(6*200+145, 9*200+100, 'north');
    aiCar.speed = 80;
    const all = [aiCar];
    let minGap = 1e9;
    for (let i = 0; i < 5 * 60; i++) {
        aiCar.update(DT, lights, all, map, player);
        minGap = Math.min(minGap, Math.abs(aiCar.y - player.y));
    }
    results.s16_avoidPlayer = {
        minGap: +minGap.toFixed(1),
        stopped: aiCar.stopped,
        note: minGap < 30 ? '撞上玩家车！' : 'AI 提前停车避让玩家 ✓'
    };
}

// ============================================================
// 场景 17：玩家高速转弯转向角受限（防像素扭曲/快速自旋）
// ============================================================
{
    const map = new CityMap();
    const input = makeInput();
    const player = new PlayerCar(6*200+145, 9*200+100);
    input.press('w');
    input.press('a');  // 打满左方向
    // 加速到满速
    for (let i = 0; i < 3 * 60; i++) player.update(input, DT);
    const speed = Math.abs(player.speed);
    const h0 = player.heading;
    for (let i = 0; i < 60; i++) player.update(input, DT);  // 1 秒转弯
    let turn = player.heading - h0;
    while (turn > Math.PI) turn -= Math.PI * 2;
    while (turn < -Math.PI) turn += Math.PI * 2;
    const degPerSec = Math.abs(turn) * 180 / Math.PI;
    results.s17_turnSmooth = {
        speed: +speed.toFixed(1),
        turnRateDegPerSec: +degPerSec.toFixed(1),
        note: degPerSec < 100 ? '高速转弯平缓（转向角受限生效）✓' : '高速转弯过快（可能自旋扭曲）'
    };
}

// ============================================================
// 场景 18：AI 路口转向概率（直行:左转:右转 = 0.6:0.2:0.2）
// ============================================================
{
    const map = new CityMap();
    const ai = new AIVehicle(100, 100, 'north');
    const fakeTile = { type: 'intersection' };
    let straight = 0, left = 0, right = 0;
    const N = 2000;
    for (let i = 0; i < N; i++) {
        ai.direction = 'north';
        ai.isTurning = false;
        ai.turnTargetDir = null;
        ai.chooseNewDirection(fakeTile);
        if (ai.turnTargetDir === 'west') left++;
        else if (ai.turnTargetDir === 'east') right++;
        else straight++;
    }
    const pS = +(straight / N * 100).toFixed(1);
    const pL = +(left / N * 100).toFixed(1);
    const pR = +(right / N * 100).toFixed(1);
    results.s18_turnProb = {
        straightPct: pS, leftPct: pL, rightPct: pR,
        note: (Math.abs(pS - 60) < 4 && Math.abs(pL - 20) < 4 && Math.abs(pR - 20) < 4)
            ? '概率符合 0.6:0.2:0.2 ✓'
            : '概率偏差较大'
    };
}

// ============================================================
// 场景 19：方向盘车轮转角（A/D=一圈→30°，Q/E=一圈半→45°）
// ============================================================
{
    const map = new CityMap();
    const input = makeInput();
    const player = new PlayerCar(100, 100);
    input.press('a');
    for (let i = 0; i < 3 * 60; i++) player.update(input, DT);
    const aDeg = player.steerAngle * 180 / Math.PI;
    input.release('a');
    for (let i = 0; i < 2 * 60; i++) player.update(input, DT);
    input.press('q');
    for (let i = 0; i < 3 * 60; i++) player.update(input, DT);
    const qDeg = player.steerAngle * 180 / Math.PI;
    results.s19_wheel = {
        aTurnDeg: +aDeg.toFixed(1),
        qTurnDeg: +qDeg.toFixed(1),
        note: (Math.abs(Math.abs(aDeg) - 30) < 2 && Math.abs(Math.abs(qDeg) - 45) < 2)
            ? '方向盘转角映射正确（一圈30°/一圈半45°）✓'
            : '转角映射异常'
    };
}

// ============================================================
// 输出
// ============================================================
console.log(JSON.stringify(results, null, 2));
