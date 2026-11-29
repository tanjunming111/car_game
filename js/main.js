// ============================================================
// 主游戏入口 - 初始化、游戏循环、HUD渲染
// ============================================================

// ---- 全局游戏实例 ----
let canvas, ctx;
let camera;
let inputManager;
let cityMap;
let trafficLightSystem;
let playerCar;
let aiCarManager;
let pedestrianManager;
let collisionSystem;

// 游戏状态
let gameRunning = true;
let lastTime = 0;
let elapsedTime = 0;

// HUD 控制提示状态：'shown' 显示中（8s 后淡出）/ 'hidden' 被"关闭"链接隐藏
let hintState = 'shown';
let hintStart = 0;    // 本次显示的开始时间（基于 elapsedTime），用于 8s 淡出计时

// 比例尺当前像素长度（平滑过渡：玩家中心 10m→120px，车身中心 1m→60px）
let scaleBarLen = 10 * PX_PER_METER;

// 小地图中心平滑位置（世界坐标）：对玩家横向偏移做衰减修正后，
// 用指数平滑逼近目标，避免格子类型切换（道路→路口→设施）时小地图中心跳变
let minimapCX = 0, minimapCY = 0;
let minimapInit = false;

// 速度信息框 y 位置（平滑过渡：玩家中心 15=屏幕顶部 / 车身中心 285=小地图下方）
let infoY = 15;

// 小地图球场图标（从标识.png 裁剪，预加载；未加载完成时回退 canvas 画法）
const minimapIcons = {};
function loadMinimapIcons() {
    for (const k of ['basketball', 'football', 'tennis']) {
        const img = new Image();
        img.src = `assets/${k}.png`;
        minimapIcons[k] = img;
    }
}

/**
 * 初始化游戏
 */
function initGame() {
    canvas = document.getElementById('gameCanvas');
    ctx = canvas.getContext('2d');
    
    // 设置画布大小为窗口大小
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    
    // 初始化各系统
    camera = new Camera(canvas);
    inputManager = new InputManager();
    cityMap = new CityMap();
    trafficLightSystem = new TrafficLightSystem();
    
    // 玩家初始位置：地图中央偏下，位于垂直道路上（col 取中央附近的偶数=垂直路，row 取中央偏下的奇数）
    // 坐标随 BLOCKS 自适应（BLOCKS=5→(4,7)，BLOCKS=7→(6,9)，BLOCKS=9→(8,11)），车在右侧车道（北行）
    const startCol = Math.floor((GRID_COLS - 1) / 2) - 1;   // 中央偏左的偶数（垂直道路列）
    const startRow = Math.floor((GRID_ROWS - 1) / 2) + 2;   // 中央偏下的奇数
    const roadCenterX = startCol * TILE_SIZE + TILE_SIZE / 2;
    const startX = roadCenterX + LANE_WIDTH / 2 + LANE_WIDTH; // 右车道中心
    const startY = startRow * TILE_SIZE + TILE_SIZE / 2;
    playerCar = new PlayerCar(startX, startY);
    
    aiCarManager = new AICarManager();
    collisionSystem = new CollisionSystem();
    
    // 行人系统：初始生成 100 个（之后管理器按需补到上限 160）
    pedestrianManager = new PedestrianManager();
    for (let i = 0; i < 100; i++) {
        pedestrianManager.spawnPedestrian(cityMap);
    }
    
    // 初始生成 25 辆AI车辆（分散在地图中）
    for (let i = 0; i < 25; i++) {
        aiCarManager.spawnCar(cityMap);
    }
    
    // 启动游戏循环
    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
}

/**
 * 调整画布大小（按 devicePixelRatio 缩放，防锯齿/防模糊）
 * canvas 物理像素 = 窗口物理像素；ctx 坐标系保持 CSS 像素，所有渲染代码不变
 */
function resizeCanvas() {
    const dpr = window.devicePixelRatio || 1;
    canvas.width = Math.round(window.innerWidth * dpr);
    canvas.height = Math.round(window.innerHeight * dpr);
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

/**
 * 主游戏循环
 * @param {number} timestamp - 当前时间戳（毫秒）
 */
function gameLoop(timestamp) {
    if (!gameRunning) return;
    
    // 计算帧时间差（限制最大dt防止跳帧，帧率由显示刷新率驱动，游戏速度始终一致）
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05);
    lastTime = timestamp;
    elapsedTime += dt;
    
    // 更新游戏逻辑
    update(dt);
    
    // 渲染画面
    render();
    
    // 清除刚按下的按键状态
    inputManager.clearJustPressed();
    
    // 继续循环
    requestAnimationFrame(gameLoop);
}

/**
 * 更新游戏逻辑
 */
function update(dt) {
    // Tab 切换视角（玩家中心 / 车身中心）
    if (inputManager.wasPressed('Tab')) {
        camera.toggleMode();
    }

    // 更新玩家车辆
    playerCar.update(inputManager, dt);
    
    // 更新交通灯
    trafficLightSystem.update(dt, elapsedTime);
    
    // 更新AI车辆（传入行人列表，AI 主动让过马路的行人）
    aiCarManager.update(dt, trafficLightSystem, cityMap, playerCar, pedestrianManager ? pedestrianManager.pedestrians : undefined);
    
    // 更新行人系统（含玩家撞行人检测：撞飞→倒地→消失；避让静止车辆）
    pedestrianManager.update(dt, trafficLightSystem, cityMap, playerCar, aiCarManager.cars);
    
    // 碰撞检测
    collisionSystem.checkMapCollision(playerCar, cityMap);
    // AI 车与建筑碰撞（保证车辆与建筑零重叠）
    for (const car of aiCarManager.cars) {
        collisionSystem.checkCarBuildingCollision(car, cityMap);
    }
    collisionSystem.checkAICollision(playerCar, aiCarManager.cars, dt);
    collisionSystem.checkAIAICollision(aiCarManager.cars);
    
    // 更新摄像机跟随玩家（带旋转平滑过渡）
    camera.follow(playerCar, dt);
    
    // 比例尺长度平滑过渡到目标（玩家中心 10m=120px，车身中心 1m=60px）
    // 用模式对应的目标长度（含目标 zoom），避免"米数瞬间跳变 × zoom 平滑"导致的先缩后拉
    const targetLen = (camera.mode === 'car' ? 1 : 10) * PX_PER_METER * (camera.mode === 'car' ? CAR_VIEW_ZOOM : 1);
    scaleBarLen += (targetLen - scaleBarLen) * Math.min(1, 8 * dt);

    // 速度信息框 y 平滑过渡（玩家中心 15=顶部 / 车身中心 285=小地图下方），切换视角时平滑上下移
    const targetInfoY = (camera.mode === 'car') ? 285 : 15;
    infoY += (targetInfoY - infoY) * Math.min(1, 8 * dt);
}

/**
 * 渲染所有内容
 */
function render() {
    // 清空画布（大屏时视口大于世界，世界外区域显示草地背景而非黑边）
    ctx.fillStyle = COLORS.grassDark;
    ctx.fillRect(0, 0, canvas.clientWidth, canvas.clientHeight);
    
    // 应用视角变换（玩家中心不旋转；车身中心绕屏幕中心旋转，车头朝上）
    camera.begin(ctx);
    
    // 渲染地图
    cityMap.render(ctx, camera);
    
    // 渲染交通灯
    trafficLightSystem.render(ctx, camera);
    
    // 渲染行人系统（行人 + 斑马线两侧行人红绿灯）
    // 注意：行人在车辆图层【下面】，车辆驶过行人时行人是被压在下面的
    pedestrianManager.render(ctx, camera, trafficLightSystem);
    
    // 渲染AI车辆
    aiCarManager.render(ctx, camera);
    
    // 渲染玩家车辆
    playerCar.render(ctx, camera);
    
    camera.end(ctx);
    
    // 渲染HUD（保持屏幕固定，不随视角旋转）
    renderHUD(ctx);
}

/**
 * 渲染HUD（速度、引擎状态、控制提示）
 */
function renderHUD(ctx) {
    const padding = 15;
    const lineHeight = 22;
    const fontSize = 14;
    const smallFont = 12;
    
    ctx.save();
    
    // ---- 左上角：车辆信息 ----
    const infoX = padding;
    // infoY 为全局平滑变量：玩家中心=15(顶部) / 车身中心=285(小地图下方)，切换时平滑上下移
    const infoWidth = 200;
    const infoHeight = 120;   // 含第 5 行"键盘使用方式"超链接
    
    // 半透明背景
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(infoX, infoY, infoWidth, infoHeight);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.strokeRect(infoX, infoY, infoWidth, infoHeight);
    
    // 速度显示
    const speedKmh = Math.abs(playerCar.speed) * 0.5; // 转换为视觉速度 (km/h)
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${fontSize}px 'Segoe UI', 'Microsoft YaHei', sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`速度: ${Math.round(speedKmh)} km/h`, infoX + 10, infoY + 10);
    
    // 档位显示
    const gearText = playerCar.gear > 0 ? `${playerCar.gear}档` : '空档';
    ctx.fillStyle = playerCar.gear > 0 ? '#2ECC71' : '#aaa';
    ctx.font = `${smallFont}px 'Segoe UI', 'Microsoft YaHei', sans-serif`;
    ctx.fillText(`档位: ${gearText}`, infoX + 10, infoY + 35);

    // 方向指示
    const dirText = playerCar.direction === 1 ? '前进' : '倒车';
    ctx.fillStyle = '#aaa';
    ctx.font = `${smallFont}px 'Segoe UI', 'Microsoft YaHei', sans-serif`;
    ctx.fillText(`方向: ${dirText}`, infoX + 10, infoY + 53);

    // 视角模式（档位和方向下面，加"模式"后缀）
    ctx.fillStyle = camera.mode === 'car' ? '#FFC000' : '#aaa';
    ctx.font = `${smallFont}px 'Segoe UI', 'Microsoft YaHei', sans-serif`;
    ctx.fillText(`模式: ${camera.mode === 'car' ? '车身中心模式' : '玩家中心模式'}`, infoX + 10, infoY + 75);
    
    // ---- 底部中间：控制提示 ----
    // 显示逻辑：启动/点击"键盘使用方式"后显示 8s，之后 2s 淡出；被"关闭"链接点击后立即隐藏
    const showTime = elapsedTime - hintStart;
    let hintFade = 1;
    if (hintState === 'hidden') {
        hintFade = 0;
    } else if (showTime > 8) {
        hintFade = Math.max(0, 1 - (showTime - 8) / 2);
    }

    const controls = [
        'W/S: 怠速蠕行(8km/h)',
        'J/K/L/N: 1/2/3/4档(30/60/100/130km/h)',
        'X: 刹车',
        'A/D: 方向盘一圈(30°)  Q/E: 一圈半(45°)',
        'Tab: 切换视角(玩家中心/车身中心)'
    ];
    
    if (hintFade > 0) {
        const controlY = canvas.clientHeight - padding - controls.length * lineHeight - 10;
        const controlWidth = 280;
        const controlHeight = controls.length * lineHeight + 15;
        
        ctx.fillStyle = `rgba(0, 0, 0, ${0.5 * hintFade})`;
        ctx.fillRect(canvas.clientWidth / 2 - controlWidth / 2, controlY, controlWidth, controlHeight);
        ctx.strokeStyle = `rgba(255, 255, 255, ${0.1 * hintFade})`;
        ctx.lineWidth = 1;
        ctx.strokeRect(canvas.clientWidth / 2 - controlWidth / 2, controlY, controlWidth, controlHeight);
        
        ctx.fillStyle = `rgba(204, 204, 204, ${hintFade})`;
        ctx.font = `${smallFont}px 'Segoe UI', 'Microsoft YaHei', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'top';
        
        for (let i = 0; i < controls.length; i++) {
            ctx.fillText(controls[i], canvas.clientWidth / 2, controlY + 8 + i * lineHeight);
        }
        
        // 同步"关闭"超链接位置（提示框右上角内侧）与透明度
        const hc = document.getElementById('hintClose');
        if (hc) {
            hc.style.left = (canvas.clientWidth / 2 + controlWidth / 2 - 38) + 'px';
            hc.style.top = (controlY + 6) + 'px';
            hc.style.display = 'block';
            hc.style.opacity = Math.min(1, hintFade);
        }
    } else {
        // 提示隐藏时隐藏"关闭"链接
        const hc = document.getElementById('hintClose');
        if (hc) hc.style.display = 'none';
    }
    
    // ---- 左下角：比例尺（车身中心模式 = 1m，玩家中心模式 = 10m） ----
    // 长度 scaleBarLen 在 update 中平滑过渡（10m→1m 顺畅缩短 / 1m→10m 顺畅拉长）
    // 数字标注实时换算当前长度代表的米数，位于线段中点上方；背后衬 HUD 同款半透明黑色板块
    const scaleLen = scaleBarLen;
    const scaleMeters = Math.max(1, Math.round(scaleLen / PX_PER_METER / Math.max(0.1, camera.zoom)));
    const sx = padding;
    const sy = canvas.clientHeight - padding - 8;   // 比例尺线 y
    // 黑色板块（同 HUD 风格：半透明黑底 + 细边框）
    const boxX = sx - 8, boxY = sy - 24, boxW = scaleLen + 16, boxH = 32;
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(boxX, boxY, boxW, boxH);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.strokeRect(boxX, boxY, boxW, boxH);
    // 比例尺线 + 端点竖线
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(sx, sy);
    ctx.lineTo(sx + scaleLen, sy);
    ctx.moveTo(sx, sy - 4);
    ctx.lineTo(sx, sy + 4);
    ctx.moveTo(sx + scaleLen, sy - 4);
    ctx.lineTo(sx + scaleLen, sy + 4);
    ctx.stroke();
    // 数字：比例尺长度中点上方
    ctx.fillStyle = 'rgba(255, 255, 255, 0.9)';
    ctx.font = `${smallFont}px 'Segoe UI', 'Microsoft YaHei', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(`${scaleMeters}m`, sx + scaleLen / 2, sy - 5);
    
    // ---- 小地图（仅车身中心模式：左上角信息框下方，玩家周围 800×800 世界缩略图）----
    if (camera.mode === 'car') {
        renderMiniMap(ctx);

        // ---- 前方红灯警告文字：车辆正前方（屏幕中央）偏下；红字常亮 + 发光特效闪烁（光晕强弱交替）----
        const redInfo = detectFrontRedLight();
        if (redInfo && redInfo.isRed) {
            // 注意：ctx 坐标系 = CSS 像素（resizeCanvas 已 setTransform(dpr)），
            // 居中必须用 clientWidth（CSS 宽）而非 canvas.width（物理宽 = CSS×dpr），否则 dpr>1 时偏右
            const cx = ctx.canvas.clientWidth / 2;
            const warnText = '前方红灯!';
            const warnY = 100;
            ctx.font = `bold 63px 'Segoe UI', 'Microsoft YaHei', sans-serif`;   // 42px × 1.5 = 63px（放大 1.5 倍）
            ctx.textAlign = 'center';
            ctx.textBaseline = 'middle';   // 垂直居中于黑底框（原 'top' 会贴框上沿，视觉偏上）
            // 半透明黑底圆角条（常驻，不闪烁；条高随字体放大：文字 63px + 上下留白 ≈ 88）
            const tw = ctx.measureText(warnText).width;
            const boxTop = warnY - 10;     // 框顶 y=90
            const boxH = 88;               // 框高
            ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
            ctx.beginPath();
            ctx.roundRect(cx - tw / 2 - 18, boxTop, tw + 36, boxH, 10);
            ctx.fill();
            // 红色大字常亮；发光特效（光晕）按 0.4s 周期闪烁：光晕中等(10) ↔ 无光晕(0)
            const glowOn = Math.floor(performance.now() / 400) % 2 === 0;
            ctx.shadowColor = 'rgba(255, 70, 40, 0.95)';
            ctx.shadowBlur = glowOn ? 10 : 0;
            ctx.fillStyle = '#ff3b30';
            ctx.fillText(warnText, cx, boxTop + boxH / 2);   // 文字中心 = 框垂直中心（y=134）
            ctx.shadowBlur = 0;   // 恢复，避免影响后续绘制
            ctx.shadowColor = 'rgba(0, 0, 0, 0)';
        }
    }
    
    ctx.restore();
    
    // 同步"键盘使用方式"超链接位置（左上角信息框内第 5 行）
    const kl = document.getElementById('keyboardLink');
    if (kl) {
        kl.style.left = (infoX + 10) + 'px';
        kl.style.top = (infoY + 99) + 'px';
    }
}

/**
 * 画正多边形（用于足球六边形拼贴）
 * @param ctx 画布上下文
 * @param cx,cy 中心（已应用变换的世界/屏幕坐标）
 * @param r 半径
 * @param sides 边数
 * @param startAngle 起始角度（弧度）
 */
function drawPolygon(ctx, cx, cy, r, sides, startAngle = 0) {
    ctx.beginPath();
    for (let k = 0; k < sides; k++) {
        const a = startAngle + k * Math.PI * 2 / sides;
        const x = cx + r * Math.cos(a);
        const y = cy + r * Math.sin(a);
        if (k === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
}

/**
 * 检测玩家前方路口是否红灯（车身中心模式前方红灯提示用）
 * 仅玩家在道路格（垂直路/水平路）上触发；前方沿 heading 推进 1 格必为路口。
 * 垂直行驶看南北向灯(nsState)、水平行驶看东西向灯(ewState)。
 * @returns {{x: number, y: number, isRed: boolean}|null} 前方路口中心世界坐标与红灯状态；非道路/无路口返回 null
 */
function detectFrontRedLight() {
    const curTile = cityMap.getTileAt(playerCar.x, playerCar.y);
    if (!curTile || (curTile.type !== 'road_h' && curTile.type !== 'road_v')) return null;
    const sinH = Math.sin(playerCar.heading), cosH = Math.cos(playerCar.heading);
    const front = curTile.type === 'road_v'
        ? cityMap.getTile(curTile.col, curTile.row + (sinH > 0 ? 1 : -1))
        : cityMap.getTile(curTile.col + (cosH > 0 ? 1 : -1), curTile.row);
    if (!front || front.type !== 'intersection') return null;
    const light = trafficLightSystem.getIntersectionLights(front.col, front.row);
    if (!light) return null;
    const isRed = curTile.type === 'road_v' ? light.nsState === 'red' : light.ewState === 'red';
    return { x: front.x + TILE_SIZE / 2, y: front.y + TILE_SIZE / 2, isRed };
}

/**
 * 渲染小地图（仅车身中心模式：左上角顶部，速度信息框上方）
 * 地图应用导航风格：前进方向为上方（随玩家朝向旋转）、局部跟随
 * 显示玩家周围 1600×1600 世界（比例 0.1625），随玩家移动滚动
 * 内容：道路粗线（十字路口连贯路网）+ 设施标识（P/树/篮球/足球/网球）+ 玩家白色箭头（恒指车辆前方）
 * 纯显示不交互；切回玩家中心模式时不调用（无开销）
 */
function renderMiniMap(ctx) {
    const mapSize = 260;       // 小地图边长 (px) —— 200×1.3 = 260（等比例放大 1.3 倍）
    const worldSpan = 1600;    // 小地图覆盖的世界范围 (px) —— 玩家周围 ±800（范围不变，内容随尺寸放大）
    const scale = mapSize / worldSpan;   // 260/1600 = 0.1625
    const mapX = 15;           // 与左上角信息框左对齐
    const mapY = 15;           // 屏幕顶部（速度信息框已下移到其下方）
    const half = worldSpan / 2;

    ctx.save();

    // 半透明背景 + 边框（同 HUD 风格，固定屏幕不旋转；alpha 0.5 稍不透明，背景更清晰）
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(mapX, mapY, mapSize, mapSize);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.strokeRect(mapX, mapY, mapSize, mapSize);

    // 裁剪到小地图区域（旋转后的道路/设施不越界）
    ctx.beginPath();
    ctx.rect(mapX, mapY, mapSize, mapSize);
    ctx.clip();

    // 世界→小地图变换：平移到小地图中心后旋转 -heading-π/2，使车头方向(heading)指向屏幕上方
    ctx.save();
    ctx.translate(mapX + mapSize / 2, mapY + mapSize / 2);
    ctx.rotate(-playerCar.heading - Math.PI / 2);
    // 小地图中心 = 玩家位置修正：衰减玩家横向(垂直道路方向)偏移 50%（保留 50%），
    // 使箭头近似居中于道路；用指数平滑逼近目标，格子类型切换（道路→路口→设施）时不跳变
    const px0 = playerCar.x, py0 = playerCar.y;
    let tx = px0, ty = py0;
    const pt = cityMap.getTileAt(px0, py0);
    if (pt) {
        if (pt.type === 'road_v') {
            const lat = px0 - (pt.x + TILE_SIZE / 2);   // 垂直路：横向偏移在 x 方向
            tx = px0 - lat * 0.5;
        } else if (pt.type === 'road_h') {
            const lat = py0 - (pt.y + TILE_SIZE / 2);   // 水平路：横向偏移在 y 方向
            ty = py0 - lat * 0.5;
        } else if (pt.type === 'intersection') {
            tx += ((pt.x + TILE_SIZE / 2) - px0) * 0.5; // 路口：向路口中心拉回
            ty += ((pt.y + TILE_SIZE / 2) - py0) * 0.5;
        }
        // 设施（停车场等）不修正，箭头直接跟随玩家
    }
    // 平滑过渡（指数平滑，消除修正量跳变；首帧直接赋值）
    if (!minimapInit) { minimapCX = tx; minimapCY = ty; minimapInit = true; }
    const lerpK = 0.12;   // 每帧向目标逼近 12%（约 0.15s 平滑到位）
    minimapCX += (tx - minimapCX) * lerpK;
    minimapCY += (ty - minimapCY) * lerpK;
    const px = minimapCX, py = minimapCY;
    const toMapX = (wx) => (wx - px) * scale;
    const toMapY = (wy) => (wy - py) * scale;
    const halfTile = TILE_SIZE * scale / 2;   // 格子半宽在地图上的长度 (16.25px)

    // ---- 公园：草绿色方块（整格 40px，画在道路之前，道路线覆盖其上）+ 块内随机小湖 + 1-2 棵树（避湖） ----
    for (const tile of cityMap.tiles) {
        if (tile.type !== 'park') continue;
        if (tile.x + TILE_SIZE < px - half || tile.x > px + half ||
            tile.y + TILE_SIZE < py - half || tile.y > py + half) continue;
        const cx = toMapX(tile.x + TILE_SIZE / 2);
        const cy = toMapY(tile.y + TILE_SIZE / 2);
        const parkHalf = 20;   // 公园方块半宽 20px → 整格 40px（用户指定；道路线距格中心 26.65px 不会被盖）
        ctx.fillStyle = '#5a7a3a';
        ctx.fillRect(cx - parkHalf, cy - parkHalf, parkHalf * 2, parkHalf * 2);
        // 确定性哈希随机（同一公园每帧位置稳定不闪烁）
        const h = (s1, s2) => { const v = Math.sin(tile.x * s1 + tile.y * s2) * 43758.5453; return v - Math.floor(v); };
        // 湖：块内靠近中央的随机位置（距边留 3px）
        const lakeR = 5.5;
        const lakeRange = parkHalf - lakeR - 3;   // 11.5
        const lx = cx + (h(127.1, 311.7) - 0.5) * 2 * lakeRange;
        const ly = cy + (h(269.5, 183.3) - 0.5) * 2 * lakeRange;
        ctx.fillStyle = '#4a90d9';
        ctx.beginPath();
        ctx.arc(lx, ly, lakeR, 0, Math.PI * 2);
        ctx.fill();
        // 树：1-2 棵（随机数量），树冠与湖保持 1px 以上间隙（不足则沿向量推离）
        const treeR = 3.5;
        const treeRange = parkHalf - treeR - 3;   // 13.5
        const nTrees = h(199.3, 87.1) < 0.5 ? 1 : 2;
        for (let i = 0; i < nTrees; i++) {
            let tx = cx + (h(57.7 + i * 13.3, 41.9 + i * 7.7) - 0.5) * 2 * treeRange;
            let ty = cy + (h(88.3 + i * 19.1, 149.7 + i * 11.3) - 0.5) * 2 * treeRange;
            const d = Math.hypot(tx - lx, ty - ly);
            if (d > 0.5 && d < lakeR + treeR + 1) {   // 离湖太近：沿湖→树方向推到安全距离
                const k = (lakeR + treeR + 1) / d;
                tx = lx + (tx - lx) * k;
                ty = ly + (ty - ly) * k;
            }
            // 画树：棕树干 + 深绿树冠
            ctx.fillStyle = '#8a5a2b';
            ctx.fillRect(tx - 0.8, ty + 0.5, 1.6, 3);
            ctx.fillStyle = '#3a7a2a';
            ctx.beginPath();
            ctx.arc(tx, ty - 0.5, treeR, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    // ---- 道路：粗线（lineWidth 11.7 = 9×1.3 等比例放大 + 圆头端点），路口十字线贯穿整格 → 路网无缝连贯 ----
    ctx.strokeStyle = '#999999';
    ctx.lineWidth = 11.7;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    for (const tile of cityMap.tiles) {
        if (tile.x + TILE_SIZE < px - half || tile.x > px + half ||
            tile.y + TILE_SIZE < py - half || tile.y > py + half) continue;
        if (tile.type === 'road_h') {
            // 水平路：一条水平线（格子中心高度）
            const y = toMapY(tile.y + TILE_SIZE / 2);
            ctx.moveTo(toMapX(tile.x), y);
            ctx.lineTo(toMapX(tile.x + TILE_SIZE), y);
        } else if (tile.type === 'road_v') {
            // 垂直路：一条垂直线（格子中心宽度）
            const x = toMapX(tile.x + TILE_SIZE / 2);
            ctx.moveTo(x, toMapY(tile.y));
            ctx.lineTo(x, toMapY(tile.y + TILE_SIZE));
        } else if (tile.type === 'intersection') {
            // 路口：十字线贯穿整个路口格（±格子半宽），与四方向 road_h/v 线在格子边界处
            // 端点相接（round 线帽圆滑衔接）→ 十字路口完全连贯无断点
            const cx = toMapX(tile.x + TILE_SIZE / 2);
            const cy = toMapY(tile.y + TILE_SIZE / 2);
            const halfTile = TILE_SIZE * scale / 2;   // 格子半宽在地图上的长度 (12.5px)
            ctx.moveTo(cx - halfTile, cy);
            ctx.lineTo(cx + halfTile, cy);
            ctx.moveTo(cx, cy - halfTile);
            ctx.lineTo(cx, cy + halfTile);
        }
    }
    ctx.stroke();

    // ---- 设施标识：每个建筑区域中心画类型图标（P/篮球/足球/网球；公园为整格草绿色已在道路前画） ----
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    for (const tile of cityMap.tiles) {
        if (tile.x + TILE_SIZE < px - half || tile.x > px + half ||
            tile.y + TILE_SIZE < py - half || tile.y > py + half) continue;
        const cx = toMapX(tile.x + TILE_SIZE / 2);
        const cy = toMapY(tile.y + TILE_SIZE / 2);
        if (tile.type === 'parking') {
            // 停车场：出入口提示——贴道路线的小凸起（对应栅栏双入口缺口方向）
            // 凸起外端比"道路线内边缘"多深入 2px（重叠进道路线内部，同色融合）：
            // 抗锯齿下恰好相切的边界会显出 1px 缝隙/暗线，深入后边界落在道路线像素内完全接触
            // 注意：道路线宽硬编码 11.7（本函数内道路 stroke 的线宽）——不能用 ctx.lineWidth
            // 动态计算，设施标识循环里球场 fallback 画法会把它改成 1.5/1.4，导致凸起错位
            const roadGap = TILE_SIZE * scale - halfTile - 11.7 / 2 + 2;   // 32.5-16.25-5.85+2 = 12.4
            const entDepth = 6;   // 凸起深度（从道路线向停车场方向伸出）
            ctx.fillStyle = '#999999';
            ctx.fillRect(cx - 6, cy - halfTile - roadGap, 12, entDepth);               // 上凸起（深入上方道路线 2px）
            ctx.fillRect(cx - 6, cy + halfTile + roadGap - entDepth, 12, entDepth);   // 下凸起（深入下方道路线 2px）
            // 停车场：白色 P
            ctx.fillStyle = '#fff';
            ctx.font = `bold 17px 'Segoe UI', 'Microsoft YaHei', sans-serif`;
            ctx.fillText('P', cx, cy + 0.5);
        } else if (tile.type === 'court') {
            // 球场：优先用参考图(标识.png)裁剪的图标原样绘制；图片未加载完成时回退 canvas 画法
            const icon = minimapIcons[tile.kind];
            if (icon && icon.complete && icon.naturalWidth > 0) {
                // 源图 300×300（球约 250px），小地图显示 24×24（球约 20px）
                ctx.drawImage(icon, cx - 12, cy - 12, 24, 24);
                continue;
            }
            if (tile.kind === 'basketball') {
                // 篮球场：篮球（橙圆 + 黑色粗描边 + 黑色横竖十字线 + 左右两条弧形接缝）
                ctx.fillStyle = '#e67e22';
                ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fill();
                ctx.strokeStyle = '#000';
                ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.stroke();
                // 横竖十字线（穿过圆心）
                ctx.beginPath();
                ctx.moveTo(cx - 9, cy); ctx.lineTo(cx + 9, cy);
                ctx.moveTo(cx, cy - 9); ctx.lineTo(cx, cy + 9);
                ctx.stroke();
                // 两侧弧形接缝（篮球经典纹理）
                ctx.beginPath(); ctx.arc(cx, cy, 5, -Math.PI / 2, Math.PI / 2, true); ctx.stroke();   // 左半弧
                ctx.beginPath(); ctx.arc(cx, cy, 5,  Math.PI / 2, Math.PI * 1.5, true); ctx.stroke();   // 右半弧
            } else if (tile.kind === 'football') {
                // 足球场：足球（白圆 + 黑色粗描边 + 中心六边形 + 周围一圈小六边形拼贴）
                ctx.fillStyle = '#fff';
                ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fill();
                ctx.strokeStyle = '#000';
                ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.stroke();
                ctx.fillStyle = '#000';
                // 中心六边形
                drawPolygon(ctx, cx, cy, 2.6, 6, -Math.PI / 2); ctx.fill();
                // 周围 6 个小六边形（围绕中心，距离 5.5px）
                for (let k = 0; k < 6; k++) {
                    const a = k * Math.PI / 3;
                    const ox = cx + 5.5 * Math.cos(a);
                    const oy = cy + 5.5 * Math.sin(a);
                    drawPolygon(ctx, ox, oy, 1.7, 6, a); ctx.fill();
                }
            } else {
                // 网球场：网球（黄绿圆 + 黑色粗描边 + 两条粗白色曲线接缝，X 形）
                ctx.fillStyle = '#ccff00';
                ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.fill();
                ctx.strokeStyle = '#000';
                ctx.lineWidth = 1.5;
                ctx.beginPath(); ctx.arc(cx, cy, 9, 0, Math.PI * 2); ctx.stroke();
                // 两条白色 X 形接缝（从左上到右下、从右上到左下）
                ctx.strokeStyle = '#fff';
                ctx.lineWidth = 1.4;
                ctx.beginPath(); ctx.arc(cx, cy, 8, -Math.PI / 2 + 0.5,  Math.PI / 2 - 0.5); ctx.stroke();
                ctx.beginPath(); ctx.arc(cx, cy, 8,  Math.PI / 2 + 0.5, Math.PI * 1.5 - 0.5); ctx.stroke();
            }
        }
    }

    // ---- 前方红灯提示：玩家在道路上、前方路口为红灯时，小地图路口位置闪烁大红灯点（转灯后停止） ----
    const redInfo = detectFrontRedLight();
    if (redInfo && redInfo.isRed) {
        // 闪烁：0.4s 周期（亮 0.2s / 暗 0.2s）；亮灯区域稍大（r8 实心 + r11 外圈）
        if (Math.floor(performance.now() / 400) % 2 === 0) {
            const ix = toMapX(redInfo.x);
            const iy = toMapY(redInfo.y);
            ctx.fillStyle = 'rgba(231, 76, 60, 0.85)';
            ctx.beginPath(); ctx.arc(ix, iy, 8, 0, Math.PI * 2); ctx.fill();
            ctx.strokeStyle = 'rgba(255, 90, 70, 0.6)';
            ctx.lineWidth = 2;
            ctx.beginPath(); ctx.arc(ix, iy, 11, 0, Math.PI * 2); ctx.stroke();
        }
    }

    ctx.restore();   // 恢复旋转变换（地图旋转只作用于道路/设施，不影响箭头）

    // ---- 玩家箭头：白色三角形（屏幕坐标，尖端恒指屏幕上方 = 车头方向；尺寸 ×1.3 等比放大） ----
    // 注意：必须在旋转坐标系外画——若画在 rotate(-heading-π/2) 内，尖端 (0,-7) 会被再次旋转，
    // 实际指向 (-cos h, sin h)（x 分量反向），导致朝东时箭头指西、转弯时箭头乱转跳变
    ctx.save();
    ctx.translate(mapX + mapSize / 2, mapY + mapSize / 2);
    ctx.fillStyle = '#fff';
    ctx.beginPath();
    ctx.moveTo(0, -9.1);
    ctx.lineTo(5.85, 6.5);
    ctx.lineTo(-5.85, 6.5);
    ctx.closePath();
    ctx.fill();
    ctx.restore();

    ctx.restore();   // 恢复裁剪
}

/**
 * 启动游戏
 */
window.onload = function() {
    loadMinimapIcons();   // 预加载小地图球场图标（异步，加载完成后自动生效）
    initGame();
    
    // HUD 超链接交互：点击"键盘使用方式"重新显示控制提示（重新计时 8s 淡出）
    const kl = document.getElementById('keyboardLink');
    if (kl) {
        kl.addEventListener('click', function(e) {
            e.preventDefault();
            hintState = 'shown';
            hintStart = elapsedTime;
        });
    }
    // 点击"关闭"立即隐藏控制提示
    const hc = document.getElementById('hintClose');
    if (hc) {
        hc.addEventListener('click', function(e) {
            e.preventDefault();
            hintState = 'hidden';
        });
    }
    
    console.log('城市驾驶游戏已启动！');
    console.log('操作说明：');
    console.log('  W/S - 怠速蠕行（8km/h），需配合档位行驶');
    console.log('  J/K/L/N - 1/2/3/4档（30/60/100/130km/h），按住 W 前进、S 倒车');
    console.log('  X - 刹车（较快降为 0）');
    console.log('  A/D - 方向盘打一圈（车轮转 30°）');
    console.log('  Q/E - 方向盘打一圈半（车轮转 45°）');
    console.log('  Tab - 切换视角（玩家中心 / 车身中心）');
};