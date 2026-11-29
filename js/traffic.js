// ============================================================
// 交通灯系统 - 管理路口红绿灯
// ============================================================
class TrafficLightSystem {
    constructor() {
        // 交通灯按路口位置存储，键为 "col,row"
        this.lights = new Map();
        this.initializeLights();
    }

    /**
     * 初始化所有路口的交通灯
     * 路口位于偶数行和偶数列的交点
     */
    initializeLights() {
        for (let row = 0; row < GRID_ROWS; row += 2) {
            for (let col = 0; col < GRID_COLS; col += 2) {
                const key = `${col},${row}`;
                // 每个路口有一个相位偏移，使相邻路口不同步
                const phaseOffset = (row + col) * 3; // 秒
                this.lights.set(key, {
                    col,
                    row,
                    x: col * TILE_SIZE + TILE_SIZE / 2,
                    y: row * TILE_SIZE + TILE_SIZE / 2,
                    phaseOffset,
                    // 当前状态在更新时计算
                    nsState: 'green',  // 南北方向
                    ewState: 'red',    // 东西方向
                    nsTimer: 0,
                    ewTimer: 0
                });
            }
        }
    }

    /**
     * 更新所有交通灯状态
     * @param {number} dt - 帧时间差（秒）
     * @param {number} elapsed - 游戏运行总时间（秒）
     */
    update(dt, elapsed) {
        for (const [key, light] of this.lights) {
            // 计算带相位偏移的周期时间
            const cycleTime = (elapsed + light.phaseOffset) % CYCLE_DURATION;
            light.cycleTime = cycleTime;   // 记录当前相位时间（红灯剩余计算用：红剩余 = 红阶段结束时刻 - cycleTime）

            // 南北方向：先绿灯 -> 黄灯 -> 红灯
            // 东西方向：与南北相反
            if (cycleTime < GREEN_DURATION) {
                light.nsState = 'green';
                light.ewState = 'red';
                light.nsTimer = cycleTime;
                light.ewTimer = cycleTime;
            } else if (cycleTime < GREEN_DURATION + YELLOW_DURATION) {
                light.nsState = 'yellow';
                light.ewState = 'red';
                light.nsTimer = cycleTime - GREEN_DURATION;
                light.ewTimer = cycleTime - GREEN_DURATION;
            } else if (cycleTime < GREEN_DURATION + YELLOW_DURATION + RED_DURATION) {
                light.nsState = 'red';
                light.ewState = 'green';
                light.nsTimer = cycleTime - GREEN_DURATION - YELLOW_DURATION;
                light.ewTimer = cycleTime - GREEN_DURATION - YELLOW_DURATION;
            } else {
                light.nsState = 'red';
                light.ewState = 'yellow';
                light.nsTimer = cycleTime - GREEN_DURATION - YELLOW_DURATION - RED_DURATION;
                light.ewTimer = cycleTime - GREEN_DURATION - YELLOW_DURATION - RED_DURATION;
            }
        }
    }

    /**
     * 获取指定路口四个方向的车道停车线位置和灯状态
     * @param {number} col - 路口列
     * @param {number} row - 路口行
     * @returns {Object|null} 交通灯信息
     */
    getIntersectionLights(col, row) {
        return this.lights.get(`${col},${row}`) || null;
    }

    /**
     * 检查某个方向在路口是否绿灯
     * @param {number} col - 路口列
     * @param {number} row - 路口行
     * @param {string} direction - 方向 'north' | 'south' | 'east' | 'west'
     * @returns {boolean} 是否绿灯
     */
    isGreen(col, row, direction) {
        const light = this.lights.get(`${col},${row}`);
        if (!light) return true; // 没有交通灯的路口默认绿灯

        if (direction === 'north' || direction === 'south') {
            return light.nsState === 'green';
        } else {
            return light.ewState === 'green';
        }
    }

    /**
     * 获取某个方向的红绿灯状态
     */
    getLightState(col, row, direction) {
        const light = this.lights.get(`${col},${row}`);
        if (!light) return 'green';

        if (direction === 'north' || direction === 'south') {
            return light.nsState;
        } else {
            return light.ewState;
        }
    }

    /**
     * 行人红绿灯状态：行人沿某方向横穿马路时，看与行走方向平行的车辆灯（同相位）
     * - 行人沿南北向走（横穿东西向道路）→ 看南北向车辆灯 nsState
     * - 行人沿东西向走（横穿南北向道路）→ 看东西向车辆灯 ewState
     * 例：南北向车辆绿灯 → 南北向行走的行人也绿灯（此时东西向车全停，行人横穿安全）
     * @param {number} col 路口列
     * @param {number} row 路口行
     * @param {string} walkDir 行人行走方向 'north'|'south'|'east'|'west'
     * @returns {string} 'green' | 'yellow' | 'red'
     */
    getPedestrianState(col, row, walkDir) {
        const light = this.lights.get(`${col},${row}`);
        if (!light) return 'green';

        if (walkDir === 'north' || walkDir === 'south') {
            return light.nsState;
        } else {
            return light.ewState;
        }
    }

    /**
     * 渲染所有可见的交通灯
     */
    render(ctx, camera) {
        for (const [key, light] of this.lights) {
            const sp = camera.worldToScreen(light.x, light.y);
            if (!camera.isVisible(light.x, light.y, 100)) continue;

            const lightSize = 6;
            const poleHeight = -55;  // 灯到路口中心的距离（-55 = 反向对侧 55px：北向灯在南侧、南向灯在北侧、东西同理，对向悬挂布局）

            // 红灯闪烁提示：对方灯变黄时开始闪烁（亮灭交替 250ms）
            // 例：ns 黄（8~10s）期间 ew 红灯闪烁，ns 红（10~18s）期间正常亮，ew 黄（18~20s）期间 ns 红灯闪烁
            const blinkPhase = Math.floor(performance.now() / 250) % 2 === 1;
            const nsBlink = light.ewState === 'yellow' && blinkPhase;   // ns 红在 ew 黄阶段闪烁
            const ewBlink = light.nsState === 'yellow' && blinkPhase;   // ew 红在 ns 黄阶段闪烁

            // 四个方向各画一个交通灯柱
            // 北向（路口上方）与南向（路口下方）：控制南北方向路线，用"左中右"横向三灯
            this.renderTrafficLight(ctx, sp.x, sp.y - poleHeight, light.nsState, camera, true, nsBlink);
            this.renderTrafficLight(ctx, sp.x, sp.y + poleHeight, light.nsState, camera, true, nsBlink);
            // 东向（路口右方）与西向（路口左方）：保持纵向三灯
            this.renderTrafficLight(ctx, sp.x + poleHeight, sp.y, light.ewState, camera, false, ewBlink);
            this.renderTrafficLight(ctx, sp.x - poleHeight, sp.y, light.ewState, camera, false, ewBlink);
        }
    }

    /**
     * 渲染单个交通灯
     * @param {boolean} horizontal - true=左中右横向三灯（南北方向用）；false=上下纵向三灯（东西方向用）
     * @param {boolean} blink - 红灯最后 1.5s 闪烁：true 时红灯灭（灰），亮灭交替
     */
    renderTrafficLight(ctx, x, y, state, camera, horizontal = false, blink = false) {
        const size = 8;
        const gap = 2;
        const radius = 2.5;

        if (horizontal) {
            // ---- 左中右横向三灯：红(左) 黄(中) 绿(右) ----
            const bw = size * 3 + gap * 2;   // 灯体宽 28
            // 灯柱（灯体左侧，纵向短杆）
            ctx.fillStyle = '#555';
            ctx.fillRect(x - bw / 2 - 2, y - size / 2, 3, size);
            // 灯体（黑色背景）
            ctx.fillStyle = '#222';
            ctx.fillRect(x - bw / 2, y - size / 2, bw, size);
            const order = ['red', 'yellow', 'green'];
            for (let i = 0; i < 3; i++) {
                const lx = x - bw / 2 + size / 2 + i * (size + gap);
                const isActive = order[i] === state && !(state === 'red' && blink);
                ctx.fillStyle = isActive ? order[i] : '#333';
                ctx.beginPath();
                ctx.arc(lx, y, radius, 0, Math.PI * 2);
                ctx.fill();
                // 亮灯时的光晕
                if (isActive) {
                    ctx.fillStyle = order[i] + '30';
                    ctx.beginPath();
                    ctx.arc(lx, y, radius * 2, 0, Math.PI * 2);
                    ctx.fill();
                }
            }
            return;
        }

        // ---- 上下纵向三灯（原样式）：红、黄、绿 ----
        // 灯柱
        ctx.fillStyle = '#555';
        ctx.fillRect(x - 1.5, y - size - 2, 3, size * 3 + 4);

        // 灯体（黑色背景）
        ctx.fillStyle = '#222';
        ctx.fillRect(x - size / 2, y - size - 2, size, size * 3 + 4);

        // 三个灯：红、黄、绿
        const colors = ['red', 'yellow', 'green'];
        const states = ['red', 'yellow', 'green'];

        for (let i = 0; i < 3; i++) {
            const ly = y - size - 2 + i * (size + gap) + size / 2;
            const isActive = states[i] === state && !(state === 'red' && blink);
            ctx.fillStyle = isActive ? colors[i] : '#333';
            ctx.beginPath();
            ctx.arc(x, ly, radius, 0, Math.PI * 2);
            ctx.fill();

            // 亮灯时的光晕
            if (isActive) {
                ctx.fillStyle = colors[i] + '30';
                ctx.beginPath();
                ctx.arc(x, ly, radius * 2, 0, Math.PI * 2);
                ctx.fill();
            }
        }
    }
}