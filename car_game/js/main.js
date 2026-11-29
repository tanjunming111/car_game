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
let collisionSystem;

// 游戏状态
let gameRunning = true;
let lastTime = 0;
let elapsedTime = 0;
let fps = 0;
let frameCount = 0;
let fpsTimer = 0;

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
    
    // 玩家初始位置：地图底部，位于垂直道路上
    // col=6(偶数=垂直道路), row=9(奇数)
    // 车在右侧车道（北行车道），从道路中心偏右一个车道位置
    const roadCenterX = 6 * TILE_SIZE + TILE_SIZE / 2;
    const startX = roadCenterX + LANE_WIDTH / 2 + LANE_WIDTH; // 右车道中心
    const startY = 9 * TILE_SIZE + TILE_SIZE / 2;
    playerCar = new PlayerCar(startX, startY);
    
    aiCarManager = new AICarManager();
    collisionSystem = new CollisionSystem();
    
    // 初始生成几辆AI车辆
    for (let i = 0; i < 5; i++) {
        aiCarManager.spawnCar(cityMap);
    }
    
    // 启动游戏循环
    lastTime = performance.now();
    requestAnimationFrame(gameLoop);
}

/**
 * 调整画布大小
 */
function resizeCanvas() {
    canvas.width = window.innerWidth;
    canvas.height = window.innerHeight;
}

/**
 * 主游戏循环
 * @param {number} timestamp - 当前时间戳（毫秒）
 */
function gameLoop(timestamp) {
    if (!gameRunning) return;
    
    // 计算帧时间差
    const dt = Math.min((timestamp - lastTime) / 1000, 0.05); // 限制最大dt防止跳帧
    lastTime = timestamp;
    elapsedTime += dt;
    
    // 计算FPS
    frameCount++;
    fpsTimer += dt;
    if (fpsTimer >= 1) {
        fps = frameCount;
        frameCount = 0;
        fpsTimer = 0;
    }
    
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
    // 更新玩家车辆
    playerCar.update(inputManager, dt);
    
    // 更新交通灯
    trafficLightSystem.update(dt, elapsedTime);
    
    // 更新AI车辆
    aiCarManager.update(dt, trafficLightSystem, cityMap, playerCar);
    
    // 碰撞检测
    collisionSystem.checkMapCollision(playerCar, cityMap);
    collisionSystem.checkAICollision(playerCar, aiCarManager.cars);
    collisionSystem.checkAIAICollision(aiCarManager.cars);
    
    // 更新摄像机跟随玩家
    camera.follow(playerCar);
}

/**
 * 渲染所有内容
 */
function render() {
    // 清空画布
    ctx.fillStyle = '#2a2a2a';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    
    // 渲染地图
    cityMap.render(ctx, camera);
    
    // 渲染交通灯
    trafficLightSystem.render(ctx, camera);
    
    // 渲染AI车辆
    aiCarManager.render(ctx, camera);
    
    // 渲染玩家车辆
    playerCar.render(ctx, camera);
    
    // 渲染HUD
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
    const infoY = padding;
    const infoWidth = 200;
    const infoHeight = 100;
    
    // 半透明背景
    ctx.fillStyle = 'rgba(0, 0, 0, 0.6)';
    ctx.fillRect(infoX, infoY, infoWidth, infoHeight);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
    ctx.lineWidth = 1;
    ctx.strokeRect(infoX, infoY, infoWidth, infoHeight);
    
    // 速度显示
    const speedKmh = Math.abs(playerCar.speed) * 0.5; // 转换为视觉速度
    ctx.fillStyle = '#fff';
    ctx.font = `bold ${fontSize}px 'Segoe UI', 'Microsoft YaHei', sans-serif`;
    ctx.textAlign = 'left';
    ctx.textBaseline = 'top';
    ctx.fillText(`速度: ${Math.round(speedKmh)} km/h`, infoX + 10, infoY + 10);
    
    // 引擎状态
    const engineText = playerCar.engineOn ? '引擎: 启动' : '引擎: 关闭';
    ctx.fillStyle = playerCar.engineOn ? '#2ECC71' : '#E74C3C';
    ctx.font = `${fontSize}px 'Segoe UI', 'Microsoft YaHei', sans-serif`;
    ctx.fillText(engineText, infoX + 10, infoY + 35);
    
    // 方向指示
    const dirText = playerCar.direction === 1 ? '前进档' : '倒车档';
    ctx.fillStyle = '#aaa';
    ctx.font = `${smallFont}px 'Segoe UI', 'Microsoft YaHei', sans-serif`;
    ctx.fillText(`方向: ${dirText}`, infoX + 10, infoY + 60);
    
    // FPS
    ctx.fillStyle = '#888';
    ctx.fillText(`FPS: ${fps}`, infoX + 10, infoY + 80);
    
    // ---- 底部中间：控制提示 ----
    const controls = [
        '空格: 启动/熄火',
        'W: 前进  S: 后退',
        'A: 左转  D: 右转',
        '↑: 加速  ↓: 减速'
    ];
    
    const controlY = canvas.height - padding - controls.length * lineHeight - 10;
    const controlWidth = 280;
    const controlHeight = controls.length * lineHeight + 15;
    
    ctx.fillStyle = 'rgba(0, 0, 0, 0.5)';
    ctx.fillRect(canvas.width / 2 - controlWidth / 2, controlY, controlWidth, controlHeight);
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.1)';
    ctx.lineWidth = 1;
    ctx.strokeRect(canvas.width / 2 - controlWidth / 2, controlY, controlWidth, controlHeight);
    
    ctx.fillStyle = '#ccc';
    ctx.font = `${smallFont}px 'Segoe UI', 'Microsoft YaHei', sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'top';
    
    for (let i = 0; i < controls.length; i++) {
        ctx.fillText(controls[i], canvas.width / 2, controlY + 8 + i * lineHeight);
    }
    
    // ---- 右上角：引擎状态提示 ----
    if (!playerCar.engineOn) {
        const engineHintX = canvas.width - padding - 200;
        const engineHintY = padding;
        const engineHintW = 200;
        const engineHintH = 40;
        
        ctx.fillStyle = 'rgba(231, 76, 60, 0.7)';
        ctx.fillRect(engineHintX, engineHintY, engineHintW, engineHintH);
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.2)';
        ctx.lineWidth = 1;
        ctx.strokeRect(engineHintX, engineHintY, engineHintW, engineHintH);
        
        ctx.fillStyle = '#fff';
        ctx.font = `bold ${smallFont}px 'Segoe UI', 'Microsoft YaHei', sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('按 空格 启动引擎', engineHintX + engineHintW / 2, engineHintY + engineHintH / 2);
    }
    
    ctx.restore();
}

/**
 * 启动游戏
 */
window.onload = function() {
    initGame();
    console.log('城市驾驶游戏已启动！');
    console.log('操作说明：');
    console.log('  空格 - 启动/熄火');
    console.log('  W - 前进  S - 后退');
    console.log('  A - 左转  D - 右转');
    console.log('  ↑ - 加速  ↓ - 减速');
};