// ============================================================
// 行人系统专项验证：生成位置、行走约束、横穿/等灯、撞飞消失、数量上限、行人灯逻辑
// 运行：node verify_pedestrian.js
// ============================================================
const fs = require('fs');
const vm = require('vm');
const path = require('path');

const jsDir = 'C:/Users/tanjunming/Desktop/car_game3/js';
const files = ['constants.js', 'utils.js', 'map.js', 'traffic.js', 'player.js', 'ai.js', 'pedestrian.js'];
let code = files.map(f => fs.readFileSync(path.join(jsDir, f), 'utf8')).join('\n');
code += '\n;globalThis.__G = { CityMap, TrafficLightSystem, PlayerCar, AIVehicle, Pedestrian, PedestrianManager, MAX_PEDESTRIANS, PED_BAND, CROSS_TOP, CROSS_BOTTOM, CROSS_LEFT, CROSS_RIGHT, TILE_SIZE, GRID_COLS, GRID_ROWS, WORLD_WIDTH, WORLD_HEIGHT, ROAD_OFFSET, SIDEWALK_WIDTH, STOP_LINE_OFFSET, normalizeAngle };';

const sandbox = {
    console, Math, Date,
    performance: { now: () => Date.now() },
    window: {},
    document: { addEventListener: () => {}, removeEventListener: () => {} }
};
vm.createContext(sandbox);
vm.runInContext(code, sandbox, { filename: 'game.js' });

const G = sandbox.__G;
const { CityMap, TrafficLightSystem, PlayerCar, AIVehicle, Pedestrian, PedestrianManager,
        MAX_PEDESTRIANS, PED_BAND, CROSS_TOP, CROSS_BOTTOM, CROSS_LEFT, CROSS_RIGHT,
        TILE_SIZE, GRID_COLS, GRID_ROWS, WORLD_WIDTH, WORLD_HEIGHT, ROAD_OFFSET, SIDEWALK_WIDTH,
        normalizeAngle } = G;

const DT = 1 / 60;
const results = {};

// ============================================================
// 场景 1：行人灯逻辑（行人绿 = 平行方向车辆绿）
// ============================================================
{
    const t = new TrafficLightSystem();
    const light = t.getIntersectionLights(2, 2);
    light.phaseOffset = 0;   // 锁相位：0-8s ns绿/ew红
    t.update(DT, 2);   // elapsed=2 → ns 绿
    results.pedLight_nsGreen = {
        ns: t.getPedestrianState(2, 2, 'north'),
        ew: t.getPedestrianState(2, 2, 'east'),
        note: 'ns绿时：南北向行走的行人应绿、东西向行走的行人应红'
    };
    t.update(DT, 12);  // elapsed=12 → ns 红、ew 绿
    results.pedLight_ewGreen = {
        ns: t.getPedestrianState(2, 2, 'north'),
        ew: t.getPedestrianState(2, 2, 'east'),
        note: 'ew绿时：东西向行走的行人应绿、南北向应红'
    };
}

// ============================================================
// 场景 2：生成位置合法性（只生成在可走区域）
// ============================================================
{
    const map = new CityMap();
    const mgr = new PedestrianManager();
    let inBad = 0, total = 0;
    for (let i = 0; i < 60; i++) {
        mgr.spawnPedestrian(map);
    }
    for (const p of mgr.pedestrians) {
        total++;
        const col = Math.floor(p.x / TILE_SIZE);
        const row = Math.floor(p.y / TILE_SIZE);
        const tile = map.getTile(col, row);
        if (!tile) { inBad++; continue; }
        if (tile.type === 'road_v') {
            const lx = p.x - tile.x;
            if (lx > PED_BAND && lx < TILE_SIZE - PED_BAND) inBad++;
        } else if (tile.type === 'road_h') {
            const ly = p.y - tile.y;
            if (ly > PED_BAND && ly < TILE_SIZE - PED_BAND) inBad++;
        } else if (tile.type !== 'parking' && tile.type !== 'park') {
            inBad++;
        }
    }
    results.spawn_valid = { total, inBad, note: '行人生成位置应全部在可走区域（人行道带/停车场/公园）' };
}

// ============================================================
// 场景 3：行走约束（人行道带内行走不越界）
// ============================================================
{
    const map = new CityMap();
    // 找一个垂直路格（偶列、奇行）
    let vcol = -1, vrow = -1;
    outer:
    for (let r = 1; r < GRID_ROWS; r += 2) {
        for (let c = 0; c < GRID_COLS; c += 2) {
            const t = map.getTile(c, r);
            if (t && t.type === 'road_v') { vcol = c; vrow = r; break outer; }
        }
    }
    const tile = map.getTile(vcol, vrow);
    const ped = new Pedestrian(tile.x + 10, tile.y + 100, -Math.PI / 2);  // 左人行道带，朝北
    const t = new TrafficLightSystem();
    let minX = 1e9, maxX = -1e9, inLane = 0, frames = 0;
    for (let i = 0; i < 60 * 10; i++) {   // 10 秒
        ped.update(DT, t, map);
        const lx = ped.x - tile.x;
        minX = Math.min(minX, lx); maxX = Math.max(maxX, lx);
        if (lx > 45 && lx < TILE_SIZE - 45) inLane++;   // 进入车道区（45~155）才算越界
        frames++;
    }
    results.walk_constraint = {
        minX: Math.round(minX * 10) / 10, maxX: Math.round(maxX * 10) / 10,
        inLaneFrames: inLane, totalFrames: frames,
        note: '垂直路左人行道带内行走 10s，x 应基本在边缘带（22 附近）；车道区(45~155)出现帧应极少'
    };
}

// ============================================================
// 场景 4：横穿斑马线（crossing → 到达对面 → walk）
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const light = t.getIntersectionLights(2, 2);
    light.phaseOffset = 0;
    t.update(DT, 12);   // elapsed=12 → cycleTime=12 → ns 红、ew 绿（行人沿东西向走绿灯）
    const it = map.getTile(2, 2);   // 路口格
    if (it && it.type === 'intersection') {
        const ped = new Pedestrian(0, 0, 0);
        ped.state = 'crossing';
        ped.crossFrom = { x: it.x + PED_BAND, y: it.y + CROSS_TOP };
        ped.crossTo = { x: it.x + TILE_SIZE - PED_BAND, y: it.y + CROSS_TOP };
        ped.x = ped.crossFrom.x; ped.y = ped.crossFrom.y;
        const target = { x: ped.crossTo.x, y: ped.crossTo.y };   // 提前保存终点（到达后会被清空）
        let frames = 0;
        while (ped.state === 'crossing' && frames < 60 * 15) {
            ped.update(DT, t, map);
            frames++;
        }
        results.cross_reach = {
            state: ped.state,
            arrived: Math.abs(ped.x - target.x) < 5 && Math.abs(ped.y - target.y) < 5,
            frames,
            note: '行人绿灯下应从西侧人行道横穿到东侧（到达后回 walk）'
        };
    } else {
        results.cross_reach = { skip: true };
    }
}

// ============================================================
// 场景 5：等灯（红灯时 waiting 锚定在斑马线起点）
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const light = t.getIntersectionLights(2, 2);
    light.phaseOffset = 8;   // 锁 ns 红区（8-18s：ns 红）
    const it = map.getTile(2, 2);
    if (it && it.type === 'intersection') {
        const ped = new Pedestrian(0, 0, 0);
        ped.state = 'crossing';
        ped.crossFrom = { x: it.x + PED_BAND, y: it.y + CROSS_TOP };
        ped.crossTo = { x: it.x + TILE_SIZE - PED_BAND, y: it.y + CROSS_TOP };
        ped.x = ped.crossFrom.x; ped.y = ped.crossFrom.y;
        // 行人沿东西向走 → 看 ewState；锁 ns 红区 → ew 绿？不对：
        // phaseOffset=8, elapsed=0 → cycleTime=8 → ns 黄（8-10s）……用 elapsed=12 锁 ns 红/ew 绿
        light.phaseOffset = 0;
        t.update(DT, 12);   // elapsed=12 → cycleTime=12 → ns 红、ew 绿
        ped.update(DT, t, map);
        results.wait_light = {
            state: ped.state,
            atStart: Math.abs(ped.x - ped.crossFrom.x) < 1 && Math.abs(ped.y - ped.crossFrom.y) < 1,
            note: 'ew 绿（行人沿东西向走绿灯）→ 应直接 crossing 而非等待；此处验证绿灯立即走'
        };
    } else {
        results.wait_light = { skip: true };
    }
}

// ============================================================
// 场景 6：撞飞 → 倒地 → 消失（撞飞方向 = 从车指向行人）
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const ped = new Pedestrian(510, 500, 0);      // 行人在玩家东侧
    const player = new PlayerCar(500, 500);
    player.heading = 0;
    player.speed = 200;
    ped.startFly(player.x, player.y, player.speed);   // 撞飞方向=远离车辆（朝东）
    let flyFrames = 0, downFrames = 0, totalFrames = 0;
    let maxDist = 0;
    const sx = ped.x, sy = ped.y;
    while (ped.alive && totalFrames < 60 * 10) {
        ped.update(DT, t, map);
        totalFrames++;
        if (ped.state === 'flying') flyFrames++;
        if (ped.state === 'down') downFrames++;
        maxDist = Math.max(maxDist, Math.hypot(ped.x - sx, ped.y - sy));
    }
    results.hitfly = {
        alive: ped.alive,
        flyFrames, downFrames, totalFrames,
        flyDist: Math.round(maxDist),
        finalRot: Math.round(ped.flyRot * 180 / Math.PI),
        note: '撞飞（车速200→初速240）→ 飞出 → 旋转90°躺下（头朝飞行方向）→ 消失'
    };
}

// ============================================================
// 场景 7：数量上限（管理器补新不超过 MAX_PEDESTRIANS=80）
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const mgr = new PedestrianManager();
    let maxCount = 0;
    for (let i = 0; i < 60 * 30; i++) {   // 模拟 30 秒
        mgr.update(DT, t, map, null);
        maxCount = Math.max(maxCount, mgr.pedestrians.length);
    }
    results.max_count = { maxCount, cap: MAX_PEDESTRIANS, note: '行人数量应始终 <= 上限' };
}

// ============================================================
// 场景 8：玩家撞行人（OBB 命中 → 状态变 flying）
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const mgr = new PedestrianManager();
    const player = new PlayerCar(500, 500);
    player.heading = 0;
    player.speed = 150;
    const p = new Pedestrian(502, 500, 0);   // 与玩家重叠
    mgr.pedestrians.push(p);
    mgr.update(DT, t, map, player);
    results.player_hit = {
        state: p.state,
        note: '玩家撞到行人 → 行人进入 flying（撞飞）状态'
    };
}

// ============================================================
// 场景 9：AI 车让行人（只避让正在过马路的行人）
// ============================================================
{
    const map = new CityMap();
    const ai = new AIVehicle(500, 500, 'east');
    const pWalk = new Pedestrian(545, 500, 0);     // 前方人行道行走的行人
    const pCross = new Pedestrian(545, 500, 0);    // 前方正在过马路的行人
    pCross.state = 'crossing';
    const hitWalk = ai.getFrontPedestrian([pWalk]);
    const hitCross = ai.getFrontPedestrian([pCross]);
    results.ai_yield = {
        walkDetected: !!hitWalk,
        crossingDetected: !!hitCross,
        note: 'AI 只让正在过马路的行人（walk 行人不挡车）'
    };
}

// ============================================================
// 场景 10：行人可走进建筑设施（公园/球场/停车场）
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    // 找 road_v 格，其左邻是设施格
    let vcol = -1, vrow = -1, fcol = -1;
    outer:
    for (let r = 1; r < GRID_ROWS; r += 2) {
        for (let c = 0; c < GRID_COLS; c += 2) {
            const tile = map.getTile(c, r);
            if (tile && tile.type === 'road_v') {
                const left = map.getTile(c - 1, r);
                if (left && (left.type === 'park' || left.type === 'court' || left.type === 'parking')) {
                    vcol = c; vrow = r; fcol = c - 1;
                    break outer;
                }
            }
        }
    }
    if (vcol >= 0) {
        const tile = map.getTile(vcol, vrow);
        const ped = new Pedestrian(tile.x + 10, tile.y + 100, Math.PI);   // 左带朝西（朝向设施）
        let entered = false;
        for (let i = 0; i < 60 * 4; i++) {
            ped.update(DT, t, map);
            if (Math.floor(ped.x / TILE_SIZE) === fcol) { entered = true; break; }
        }
        results.facility_enter = {
            entered,
            pedCol: Math.floor(ped.x / TILE_SIZE),
            facilityCol: fcol,
            note: '行人从人行道带朝设施方向走，应能走进公园/球场/停车场格'
        };
    } else {
        results.facility_enter = { skip: true };
    }
}

// ============================================================
// 场景 11：过马路流程 approach（先顺滑走到斑马线起点）→ crossing → walk
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const light = t.getIntersectionLights(2, 2);
    light.phaseOffset = 0;
    t.update(DT, 12);   // ns 红、ew 绿 → 行人沿东西向走绿灯
    const it = map.getTile(2, 2);
    const edge = ROAD_OFFSET + SIDEWALK_WIDTH;   // 40 斑马线起点
    if (it && it.type === 'intersection') {
        const ped = new Pedestrian(it.x + 10, it.y + CROSS_TOP, 0);   // 西侧带朝东，y 在斑马线中心
        // 手动触发 approach（与 tryCross 设置的路径一致：x 40→160 沿斑马线）
        ped.crossFrom = { x: it.x + edge, y: it.y + CROSS_TOP };
        ped.crossTo = { x: it.x + TILE_SIZE - edge, y: it.y + CROSS_TOP };
        ped.state = 'approach';
        let frames = 0, approachFrames = 0, crossingFrames = 0;
        while (ped.state !== 'walk' && frames < 60 * 20) {
            ped.update(DT, t, map);
            frames++;
            if (ped.state === 'approach') approachFrames++;
            if (ped.state === 'crossing') crossingFrames++;
        }
        results.approach_cross = {
            state: ped.state,
            endX: Math.round(ped.x - it.x),
            approachFrames, crossingFrames,
            note: 'approach 走到斑马线起点(40) → 灯绿 crossing → 沿斑马线走到(160) → walk'
        };
    } else {
        results.approach_cross = { skip: true };
    }
}

// ============================================================
// 场景 12：世界边界 clamp（允许到沙滩带 ±200，不进入大海）
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const ped = new Pedestrian(WORLD_WIDTH + 500, 100, Math.PI);   // 超出世界 500px（大海区）
    for (let i = 0; i < 60; i++) {
        ped.update(DT, t, map);
    }
    results.world_clamp = {
        x: Math.round(ped.x), max: WORLD_WIDTH + TILE_SIZE,
        y: Math.round(ped.y),
        note: '行人位置应被 clamp 在 ±200（沙滩带内），不进入大海（>±200）'
    };
}

// ============================================================
// 场景 13：行人从设施走出来到人行道
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    // 找 road_v 格 + 右邻设施
    let vcol = -1, vrow = -1;
    outer:
    for (let r = 1; r < GRID_ROWS; r += 2) {
        for (let c = 0; c < GRID_COLS; c += 2) {
            const tile = map.getTile(c, r);
            if (tile && tile.type === 'road_v') {
                const right = map.getTile(c + 1, r);
                if (right && (right.type === 'park' || right.type === 'court' || right.type === 'parking')) {
                    vcol = c; vrow = r;
                    break outer;
                }
            }
        }
    }
    if (vcol >= 0) {
        const tile = map.getTile(vcol, vrow);
        const fac = map.getTile(vcol + 1, vrow);
        // 行人在设施内靠近 road_v 边界，heading 朝西（走向 road_v）
        const ped = new Pedestrian(fac.x + 10, fac.y + 100, Math.PI);
        let inBand = false;
        for (let i = 0; i < 60 * 6; i++) {
            ped.update(DT, t, map);
            if (Math.floor(ped.x / TILE_SIZE) === vcol) {
                const lx = ped.x - tile.x;
                if (lx <= PED_BAND + 2 || lx >= TILE_SIZE - PED_BAND - 2) { inBand = true; break; }
            }
        }
        results.facility_exit = {
            inBand,
            note: '行人从设施走进相邻道路格后，应被约束到人行道带（可走出设施回到人行道）'
        };
    } else {
        results.facility_exit = { skip: true };
    }
}

// ============================================================
// 场景 14：车辆黄灯时，行人红绿灯也是黄灯（行人行为保持等待）
// ============================================================
{
    const t = new TrafficLightSystem();
    const light = t.getIntersectionLights(2, 2);
    light.phaseOffset = 0;
    t.update(DT, 9);   // elapsed=9 → cycleTime=9 → ns 黄（8-10s）、ew 红
    const ns = t.getPedestrianState(2, 2, 'north');
    const ew = t.getPedestrianState(2, 2, 'east');
    // 黄灯时行人行为：不绿 → crossing 条件 false → 行人等待
    const map = new CityMap();
    const ped = new Pedestrian(0, 0, 0);
    ped.crossFrom = { x: 100, y: 100 };
    ped.crossTo = { x: 300, y: 100 };
    ped.state = 'crossing';
    ped.x = 100; ped.y = 100;
    ped.update(DT, t, map);   // ns 黄 → 南北向行走的行人应 waiting（不横穿）
    results.yellow_light = {
        nsPedState: ns,   // 应为 yellow（与车辆黄灯一致）
        ewPedState: ew,
        pedAfterYellow: ped.state,   // 应为 waiting（黄灯不横穿）
        note: '车辆黄灯时行人灯也黄；行人黄灯下停在斑马线起点等待'
    };
}

// ============================================================
// 场景 15：行人不要进入停车场（朝停车场方向走会被挡住）
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    let vcol = -1, vrow = -1;
    outer:
    for (let r = 1; r < GRID_ROWS; r += 2) {
        for (let c = 0; c < GRID_COLS; c += 2) {
            const tile = map.getTile(c, r);
            if (tile && tile.type === 'road_v') {
                const left = map.getTile(c - 1, r);
                if (left && left.type === 'parking') { vcol = c; vrow = r; break outer; }
            }
        }
    }
    if (vcol >= 0) {
        const tile = map.getTile(vcol, vrow);
        const ped = new Pedestrian(tile.x + 10, tile.y + 100, Math.PI);   // 左带朝西（朝向 parking）
        let enteredParking = false;
        for (let i = 0; i < 60 * 6; i++) {
            ped.update(DT, t, map);
            if (Math.floor(ped.x / TILE_SIZE) === vcol - 1) { enteredParking = true; break; }
        }
        results.no_parking = {
            enteredParking,
            pedCol: Math.floor(ped.x / TILE_SIZE),
            parkingCol: vcol - 1,
            note: '行人朝停车场方向走，应被挡在人行道带（不能进入停车场）'
        };
    } else {
        results.no_parking = { skip: true };
    }
}

// ============================================================
// 场景 16：红灯闪烁 = 对方灯变黄时开始（ns 黄 → ew 红闪；ew 黄 → ns 红闪）
// ============================================================
{
    const t = new TrafficLightSystem();
    const light = t.getIntersectionLights(2, 2);
    light.phaseOffset = 0;
    t.update(DT, 7);    // ct=7：ns 绿、ew 红 → ew 不应闪
    const s7 = { ns: light.nsState, ew: light.ewState, ewShouldBlink: light.nsState === 'yellow' };
    t.update(DT, 9);    // ct=9：ns 黄、ew 红 → ew 应闪
    const s9 = { ns: light.nsState, ew: light.ewState, ewShouldBlink: light.nsState === 'yellow' };
    t.update(DT, 19);   // ct=19：ew 黄、ns 红 → ns 应闪
    const s19 = { ns: light.nsState, ew: light.ewState, nsShouldBlink: light.ewState === 'yellow' };
    results.blink_window = {
        t7: s7, t9: s9, t19: s19,
        note: '闪烁 = 对方灯变黄时开始：ns 黄(8~10s)时 ew 红闪、ew 黄(18~20s)时 ns 红闪'
    };
}

// ============================================================
// 场景 17：行人预判前方停车场，提前转向（不走到跟前被挡）
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    let vcol = -1, vrow = -1;
    outer:
    for (let r = 1; r < GRID_ROWS; r += 2) {
        for (let c = 0; c < GRID_COLS; c += 2) {
            const tile = map.getTile(c, r);
            if (tile && tile.type === 'road_v') {
                const left = map.getTile(c - 1, r);
                if (left && left.type === 'parking') { vcol = c; vrow = r; break outer; }
            }
        }
    }
    if (vcol >= 0) {
        const tile = map.getTile(vcol, vrow);
        const ped = new Pedestrian(tile.x + 10, tile.y + 100, Math.PI);   // 左带朝西（朝向 parking）
        let turned = false, enteredParking = false;
        for (let i = 0; i < 60 * 3; i++) {
            ped.update(DT, t, map);
            if (Math.abs(normalizeAngle(ped.angle - Math.PI)) > 0.5) turned = true;   // 已转向
            if (Math.floor(ped.x / TILE_SIZE) === vcol - 1) { enteredParking = true; break; }
        }
        results.avoid_parking = {
            turned, enteredParking,
            note: '行人预判前方是停车场 → 提前转向绕开（不进入停车场）'
        };
    } else {
        results.avoid_parking = { skip: true };
    }
}

// ============================================================
// 场景 18：撞飞方向 = 从车指向行人（倒车撞人也正确，不依赖车头朝向）
// ============================================================
{
    // 车在行人西侧、车头朝西（模拟倒车），行人被撞应朝东（远离车）
    const ped = new Pedestrian(510, 500, 0);
    ped.startFly(500, 500, 200);
    results.fly_dir = {
        flyVX: Math.round(ped.flyVX),
        eastward: ped.flyVX > 0,
        note: '撞飞方向=从车辆指向行人（远离车），倒车时也正确，不依赖车头朝向'
    };
}

// ============================================================
// 场景 19：设施内停留计时（无离开意向时不走到边界/不提前走出）
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    let pcol = -1, prow = -1;
    outer:
    for (let r = 1; r < GRID_ROWS; r += 2) {
        for (let c = 1; c < GRID_COLS; c += 2) {
            const tile = map.getTile(c, r);
            if (tile && tile.type === 'park') {
                const up = map.getTile(c, r - 1);
                if (up && up.type !== 'park' && up.type !== 'court') { pcol = c; prow = r; break outer; }
            }
        }
    }
    if (pcol >= 0) {
        const tile = map.getTile(pcol, prow);
        // 行人在 park 内靠近上边界，heading 朝北（朝边界外）
        const ped = new Pedestrian(tile.x + 100, tile.y + 30, -Math.PI / 2);
        let exitedEarly = false;
        for (let i = 0; i < 60 * 2; i++) {   // 2 秒（< 最小停留 3s，不应离开）
            ped.update(DT, t, map);
            if (Math.floor(ped.y / TILE_SIZE) !== prow) { exitedEarly = true; break; }
        }
        results.facility_stay = {
            exitedEarly, wantLeave: ped.wantLeave, inFacility: ped.inFacility,
            note: '进入设施后停留计时（3~8s），停留期间不走到边界/不提前走出'
        };
    } else {
        results.facility_stay = { skip: true };
    }
}

// ============================================================
// 场景 20：行人过马路不横穿——approach 沿人行道带走（不斜穿车道区），crossing 严格走斑马线
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const light = t.getIntersectionLights(2, 2);
    light.phaseOffset = 0;
    t.update(DT, 12);   // ew 绿 → 行人沿东西向走绿灯
    const it = map.getTile(2, 2);
    if (it && it.type === 'intersection') {
        const ped = new Pedestrian(it.x + 10, it.y + 100, 0);   // 西侧带 y=100，heading 朝东
        ped.crossFrom = { x: it.x + 40, y: it.y + CROSS_TOP };
        ped.crossTo = { x: it.x + 160, y: it.y + CROSS_TOP };
        ped.state = 'approach';
        let inDeepLane = false;   // 进入深层车道区（lx>40 且 ly>22）＝斜穿
        let frames = 0;
        while (ped.state !== 'walk' && frames < 60 * 12) {
            if (ped.state === 'approach' || ped.state === 'crossing') {
                const lx = ped.x - it.x, ly = ped.y - it.y;
                if (lx > 40 && ly > 22) inDeepLane = true;
            }
            ped.update(DT, t, map);
            frames++;
        }
        results.no_jaywalk = {
            state: ped.state,
            inDeepLane,
            frames,
            endX: Math.round(ped.x - it.x),
            note: 'approach 先沿人行道带纵向对齐再横向进斑马线；全程不进入深层车道区，crossing 严格沿斑马线(40~160)'
        };
    } else {
        results.no_jaywalk = { skip: true };
    }
}

// ============================================================
// 场景 21：已进入斑马线后灯变红 → 尽快走完（不拉回起点）
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const light = t.getIntersectionLights(2, 2);
    light.phaseOffset = 0;
    t.update(DT, 2);   // elapsed=2 → ns 绿、ew 红（行人沿东西向走是红灯）
    const it = map.getTile(2, 2);
    if (it && it.type === 'intersection') {
        // 行人已进入斑马线（crossing 中，东西向走），灯此刻是红的
        const ped = new Pedestrian(it.x + 60, it.y + CROSS_TOP, 0);
        ped.crossFrom = { x: it.x + 40, y: it.y + CROSS_TOP };
        ped.crossTo = { x: it.x + 160, y: it.y + CROSS_TOP };
        ped.state = 'crossing';
        let moved = 0;
        for (let i = 0; i < 60 * 10; i++) {
            ped.update(DT, t, map);   // 灯保持红
            if (ped.x > it.x + 60) moved++;
        }
        results.cross_red_continue = {
            state: ped.state,
            endX: Math.round(ped.x - it.x),
            movedForward: moved > 0,
            note: '已进入斑马线后灯变红 → 尽快走完（不被拉回起点）'
        };
    } else {
        results.cross_red_continue = { skip: true };
    }
}

// ============================================================
// 场景 22：前进方向有车辆（行驶/静止）→ 行人站立；车辆驶离路径 → 恢复行走
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const ped = new Pedestrian(500, 500, 0);        // 朝东
    const car = new AIVehicle(525, 500, 'east');    // 距行人 25px（周围 1 米内）
    car.speed = 100;                                // 行驶中的车也挡
    const x0 = ped.x;
    for (let i = 0; i < 60; i++) ped.update(DT, t, map, [car], null);
    const stopped = ped.x === x0;                   // 有车期间位置不变
    car.x = 700;                                    // 车辆驶离路径
    for (let i = 0; i < 60; i++) ped.update(DT, t, map, [car], null);
    const movedAfter = ped.x !== x0;
    results.car_block = {
        stopped, movedAfter,
        note: '前进方向有车辆（行驶/静止）→ 行人原地站立；车辆驶离 → 恢复行走'
    };
}

// ============================================================
// 场景 23：感知靠近大海 → 不往大海方向走（提前转向）
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const ped = new Pedestrian(-170, 500, Math.PI);   // 沙滩带朝西（朝大海）
    ped.turnTimer = 999;                              // 屏蔽转弯决策，只测避让
    ped.update(DT, t, map);
    const turned = Math.abs(normalizeAngle(ped.angle - Math.PI)) > 0.5;
    results.ocean_avoid = {
        turned,
        angle: Math.round(ped.angle * 180 / Math.PI),
        note: '行人在沙滩带朝大海方向走 → 感知到前方是大海，提前转向（不往大海走）'
    };
}

// ============================================================
// 场景 24：crossing 中偏离斑马线 → 向斑马线中间收敛
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const it = map.getTile(2, 2);
    if (it && it.type === 'intersection') {
        const ped = new Pedestrian(it.x + 100, it.y + 30, 0);   // 朝东，y 偏离斑马线中心
        ped.crossFrom = { x: it.x + 40, y: it.y + CROSS_TOP };
        ped.crossTo = { x: it.x + 160, y: it.y + CROSS_TOP };
        ped.state = 'crossing';
        for (let i = 0; i < 60; i++) ped.update(DT, t, map);
        // 靠右通行：朝东走 → 目标 y = 斑马线中心 + 5（偏南 = 前进方向右侧）
        const targetY = CROSS_TOP + 5;
        const centered = Math.abs((ped.y - it.y) - targetY) < 5;
        results.cross_center = {
            centered,
            y: Math.round(ped.y - it.y), center: CROSS_TOP, rightTarget: targetY,
            note: 'crossing 靠右通行：朝东 → 收敛到斑马线中心偏右 5px'
        };
    } else {
        results.cross_center = { skip: true };
    }
}

// ============================================================
// 场景 28：非主动停止且 20s 路程 ≤2m → 行人自行删除
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const ped = new Pedestrian(500, 500, 0);
    ped.stillTimer = 19.99;     // 接近 20s 窗口结束
    ped.stillDist = 10;         // 路程 ≤24px（卡住）
    ped.voluntaryStop = false;  // 非主动停止
    ped.update(DT, t, map, [], null);
    results.still_delete = {
        alive: ped.alive,
        note: '非主动停止且 20s 路程 ≤2m(24px) → 自行删除（alive=false）'
    };
}

// ============================================================
// 场景 29：被车长期挡住（非主动停止）→ 20s 后自行删除；等灯（主动）不删
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    // 被车长期挡住（blockedByCar 停 21s，非主动）→ 删除
    const ped1 = new Pedestrian(500, 500, 0);
    const car = new AIVehicle(510, 500, 'east');   // 前方 10px（四分之一圆内）
    car.speed = 0;
    for (let i = 0; i < 60 * 21; i++) ped1.update(DT, t, map, [car], null);
    const deletedBlocked = !ped1.alive;
    // 等灯（voluntaryStop=true，主动）20s+ → 不删
    const ped2 = new Pedestrian(500, 500, 0);
    ped2.state = 'waiting';
    ped2.voluntaryStop = true;
    ped2.crossFrom = { x: 100, y: 100 };
    ped2.crossTo = { x: 300, y: 100 };
    for (let i = 0; i < 60 * 21; i++) ped2.update(DT, t, map, [], null);
    const keptWaiting = ped2.alive;
    results.voluntary_stay = {
        deletedBlocked, keptWaiting,
        note: '被车长期挡住（非主动）→ 20s 删除；等灯（主动停止）→ 保留'
    };
}

// ============================================================
// 场景 25：面对面行人 → 各自向右避让（不再互相挡住）
// ============================================================
{
    const a = new Pedestrian(500, 500, 0);        // 朝东
    const b = new Pedestrian(510, 500, Math.PI);  // 朝西（面对面）
    const mgr = new PedestrianManager();
    mgr.pedestrians = [a, b];
    mgr.pedestrianAvoid();
    results.headon_avoid = {
        aAngle: Math.round(normalizeAngle(a.angle) * 180 / Math.PI),   // 应 ≈90°（向右=南）
        bAngle: Math.round(normalizeAngle(b.angle) * 180 / Math.PI),   // 应 ≈-90°（向右=北）
        note: '面对面行人 → 各自向右避让错开（不再互相挡住）'
    };
}

// ============================================================
// 场景 26：AI 车撞到行人 → 同样撞飞效果
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const mgr = new PedestrianManager();
    const car = new AIVehicle(500, 500, 'east');
    car.speed = 200;
    const p = new Pedestrian(506, 500, 0);   // 与车重叠
    mgr.pedestrians.push(p);
    mgr.update(DT, t, map, null, [car]);     // 玩家 null，AI 车撞
    results.ai_hit = {
        state: p.state,
        flyVX: Math.round(p.flyVX),
        note: 'AI 车撞到行人 → 同样撞飞效果（flying）'
    };
}

// ============================================================
// 场景 27：行人感知公园水景（喷泉/湖）→ 不往里走
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    let fac = null;
    for (const f of map.facilities) {
        if (f.type === 'park' && f.waterKind === 'fountain') { fac = f; break; }
    }
    if (fac) {
        // 行人在喷泉西侧朝东（朝喷泉）走
        const ped = new Pedestrian(fac.x + 15, fac.y + 40, 0);
        ped.turnTimer = 999;
        ped.update(DT, t, map);
        results.water_avoid = {
            turned: Math.abs(normalizeAngle(ped.angle)) > 0.5,
            note: '行人朝喷泉方向走 → 感知水面提前转向（不走进喷泉）'
        };
    } else {
        let lake = null;
        for (const f of map.facilities) {
            if (f.type === 'park' && f.waterKind === 'lake') { lake = f; break; }
        }
        if (lake) {
            const ped = new Pedestrian(lake.x + TILE_SIZE - 45 - 30, lake.y + TILE_SIZE - 42, 0);
            ped.turnTimer = 999;
            ped.update(DT, t, map);
            results.water_avoid = { turned: Math.abs(normalizeAngle(ped.angle)) > 0.5, note: '行人朝湖方向走 → 感知水面提前转向' };
        } else {
            results.water_avoid = { skip: true };
        }
    }
}

// ============================================================
// 场景 30：AI 车非主动停车 20s → 删除；主动停车（避让）→ 保留
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    // 非主动卡住（speed=0 且持续被 stop 状态锁住、voluntaryStop=false）21s → 删除
    const car1 = new AIVehicle(500, 500, 'east');
    car1.speed = 0;
    car1.stopped = true;
    car1.stopTimer = 999;   // 持续停止（非主动，无等灯原因）
    for (let i = 0; i < 60 * 21; i++) car1.update(DT, t, [], map, null, []);
    const deleted = !car1.alive;
    // 主动停车（voluntaryStop=true, stopTimer 长）21s → 保留
    const car2 = new AIVehicle(500, 500, 'east');
    car2.speed = 0;
    car2.stopped = true;
    car2.stopTimer = 999;
    car2.voluntaryStop = true;
    for (let i = 0; i < 60 * 21; i++) car2.update(DT, t, [], map, null, []);
    const kept = car2.alive;
    results.ai_20s = {
        deleted, kept,
        note: 'AI 非主动停车 20s → 删除；主动停车（避让）→ 保留'
    };
}

// ============================================================
// 场景 31：AI 车尽量避让行人——前方有挡路行人 → 停车让行；
//          被行人挡住超过 20s → 自动删除（非主动停车）
// ============================================================
{
    const map = new CityMap();
    const t = new TrafficLightSystem();
    const car = new AIVehicle(500, 500, 'east');
    // 前方 40px 一个"横穿中卡住不走"的行人（位置固定，模拟行人被堵/互堵卡在斑马线上）
    const ped = new Pedestrian(540, 500, 0);
    ped.state = 'crossing';
    let yielded = false;
    for (let i = 0; i < 60 * 21; i++) {
        car.update(DT, t, [], map, null, [ped]);
        if (car.stopped && car.speed === 0) yielded = true;
    }
    const deletedByPed = !car.alive;
    // 对照：同一路口无行人时正常行驶不删
    const car2 = new AIVehicle(500, 500, 'east');
    car2.speed = 100;
    for (let i = 0; i < 60 * 21; i++) {
        car2.update(DT, t, [], map, null, []);
        if (!car2.alive) {
            console.error('car2 deleted at t=' + (i/60).toFixed(1) + 's pos=(' + Math.round(car2.x) + ',' + Math.round(car2.y) +
                ') dir=' + car2.direction + ' still=' + Math.round(car2.stillDist) + '/' + car2.stillTimer.toFixed(1) +
                ' vol=' + car2.voluntaryStop + ' stopped=' + car2.stopped + ' offRoad=' + car2.offRoad);
            break;
        }
    }
    results.ai_yield_ped = {
        yielded, deletedByPed, car2Alive: car2.alive,
        note: '前方挡路行人→停车让行；被行人挡住 20s → 自动删除；无行人正常行驶不删'
    };
}

console.log(JSON.stringify(results, null, 2));
