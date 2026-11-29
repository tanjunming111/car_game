// ============================================================
// AI 行人系统 - 人行道行走、斑马线横穿、行人红绿灯、撞飞效果
// ============================================================

// ---- 行人常量 ----
const MAX_PEDESTRIANS = 160;      // 全图行人上限（维持上界，被撞消失后补新）
// 行人行走速度：20~30px/s（10~15km/h，游戏换算 1px/s=0.5km/h）
const PED_SPEED_MIN = 20;         // 行人速度下限 (px/s)
const PED_SPEED_MAX = 30;         // 行人速度上限
const PED_COLORS = ['#E74C3C', '#27AE60', '#3498DB', '#F39C12', '#8E44AD', '#1ABC9C', '#E67E22', '#2ECC71', '#F1C40F', '#16A085'];
const PED_SKIN = '#e0ac69';       // 肤色
const PED_PANTS = '#2c3e50';      // 裤子颜色

// 人行道带宽度（格子边缘，与 map.js ROAD_OFFSET 一致）
const PED_BAND = 22;
// 四侧斑马线中心线位置（相对路口格局部坐标，与 map.js renderIntersection 斑马线中心一致）：
// 斑马线中心 = STOP_LINE_OFFSET + xwGap(STOP_LINE_W+4) + CROSSWALK_LEN/2
// （2026-08-13 停止线/斑马线远离路口 5px 后：STOP_LINE_OFFSET=1 → 中心 = 1+7+10 = 18）
// （2026-08-13 晚：再向路口中心移 5px（CROSS_TOWARD_CENTER）→ 中心 = 18+5 = 23，减少撞到停止线后的车）
const CROSS_TOP = STOP_LINE_OFFSET + (STOP_LINE_W + 4) + CROSSWALK_LEN / 2 + CROSS_TOWARD_CENTER;   // 23
const CROSS_BOTTOM = TILE_SIZE - CROSS_TOP;   // 177
const CROSS_LEFT = CROSS_TOP;                 // 23
const CROSS_RIGHT = TILE_SIZE - CROSS_TOP;    // 177

/**
 * 建筑设施格判断：行人可自由进入公园/球场（车不能进，碰撞体只对车生效）
 * 停车场除外——行人不要进入停车场（车专属区域）
 */
function isFacilityTile(t) {
    return t && (t.type === 'park' || t.type === 'court');
}

/**
 * 单个行人
 * 状态机：
 *   walk     人行道带内行走（可随机转弯、进入路口时随机横穿）
 *   waiting  斑马线起点等行人灯（红灯）
 *   crossing 沿斑马线横穿（行人绿灯）
 *   flying   被玩家撞飞（沿玩家方向抛物线飞出，减速）
 *   down     撞飞落地后倒地，躺一会儿消失
 */
class Pedestrian {
    constructor(x, y, angle) {
        this.x = x;
        this.y = y;
        this.angle = angle;                  // 朝向（弧度）
        this.speed = randomFloat(PED_SPEED_MIN, PED_SPEED_MAX);
        this.color = randomChoice(PED_COLORS);
        this.alive = true;
        this.state = 'walk';
        this.stateTimer = 0;
        this.turnTimer = randomFloat(1.2, 2.5);   // 转弯决策计时
        this.crossFrom = null;               // 斑马线起点 {x,y}
        this.crossTo = null;                 // 斑马线终点 {x,y}
        this.flyVX = 0; this.flyVY = 0;      // 撞飞速度
        this.flyRot = 0;                     // 撞飞旋转角
        this.walkPhase = randomFloat(0, Math.PI * 2);  // 走路动画相位
        this.width = 8;                      // 碰撞体宽（OBB 半宽 4）
        this.height = 14;                    // 碰撞体高（OBB 半高 7）
        // 设施停留状态：进入公园/球场后停留计时，结束产生离开意向（避免走到边缘又折返）
        this.inFacility = false;
        this.facilityStay = 0;
        this.wantLeave = false;
        // 非主动停止检测：voluntaryStop = 主动停止标记（让车/等灯为主动，后续可扩展更多主动场景）；
        // 非主动停止且 20 秒内行走路程 ≤2m(24px) 则自行删除
        this.voluntaryStop = false;
        this.stillTimer = 0;
        this.stillDist = 0;
    }

    /**
     * 被玩家撞飞：飞行初速 = 车速 × 1.2
     * 撞飞方向 = 从车辆指向行人（行人被推离车辆，倒车撞人也正确）；
     * 飞行中平滑旋转 90° 直到躺下，头朝向撞飞方向的水平侧
     * @param {number} playerX 玩家 x
     * @param {number} playerY 玩家 y
     * @param {number} playerSpeed 玩家速度
     */
    startFly(playerX, playerY, playerSpeed) {
        if (this.state === 'flying' || this.state === 'down') return;
        this.state = 'flying';
        this.stateTimer = 0;
        // 撞飞方向：从车指向行人（远离车辆）
        let dx = this.x - playerX;
        let dy = this.y - playerY;
        let len = Math.hypot(dx, dy);
        if (len < 1) { dx = 1; dy = 0; len = 1; }   // 完全重叠兜底：向右
        const spd = 1.2 * Math.abs(playerSpeed || 0);
        this.flyVX = dx / len * spd + randomFloat(-28, 28);
        this.flyVY = dy / len * spd + randomFloat(-28, 28);
        this.flyRot = 0;
    }

    /**
     * 更新行人
     * @param {number} dt 帧时间差
     * @param {TrafficLightSystem} traffic 红绿灯系统
     * @param {CityMap} map 地图
     * @param {Array} [aiCars] AI 车辆列表（可选，用于避让静止车辆）
     * @param {PlayerCar} [player] 玩家车辆（可选，用于避让静止车辆）
     */
    update(dt, traffic, map, aiCars, player) {
        if (!this.alive) return;

        // 非主动停止检测：20 秒内行走路程 ≤2m(24px) 且非主动停止 → 自行删除
        // （让车/等灯的主动停止不删；路程 = 每帧位移累加，走出去再走回原位也算路程）
        this.stillTimer += dt;
        if (this.stillTimer >= 20) {
            if (this.stillDist <= 24 && !this.voluntaryStop) {
                this.alive = false;
                return;
            }
            this.stillTimer = 0;
            this.stillDist = 0;
        }

        switch (this.state) {
            case 'flying': {
                this.x += this.flyVX * dt;
                this.y += this.flyVY * dt;
                // 平滑旋转直到躺下：头精确朝向撞飞方向（旋转角 = 撞飞方向角 + 90°）
                const targetRot = Math.atan2(this.flyVY, this.flyVX) + Math.PI / 2;
                this.flyRot += (targetRot - this.flyRot) * Math.min(1, dt * 6);
                // 衰减：前段慢（保持飞行）、后段快（落地速度骤降）
                // 速度 > 120px/s = 飞行中 → 每秒剩 60%（慢衰减；阈值 120 让前段更短）
                // 速度 ≤ 120px/s = 接近落地 → 每秒剩 10%（衰减幅度大，骤降模拟落地减速）
                const v = Math.abs(this.flyVX) + Math.abs(this.flyVY);
                const decay = v > 120 ? Math.pow(0.6, dt) : Math.pow(0.1, dt);
                this.flyVX *= decay;
                this.flyVY *= decay;
                if (Math.abs(this.flyVX) + Math.abs(this.flyVY) < 10) {
                    this.state = 'down';
                    this.stateTimer = 2.5;      // 倒地躺 2.5 秒后消失
                    // flyRot 保持躺下姿态（头朝撞飞方向）
                }
                return;
            }
            case 'down': {
                this.stateTimer -= dt;
                if (this.stateTimer <= 0) this.alive = false;
                return;
            }
            case 'waiting':
            case 'crossing': {
                // 横穿相关：waiting 等灯（红/黄不进入斑马线）；crossing 已进入斑马线则尽快走完
                const tile = map.getTileAt(this.x, this.y);
                if (!tile || tile.type !== 'intersection' || !this.crossFrom || !this.crossTo) {
                    // 意外离开路口 → 回 walk
                    this.state = 'walk';
                    this.crossFrom = this.crossTo = null;
                    break;
                }
                const walkDir = this.angleToDir();
                if (this.state === 'waiting') {
                    // 等待中（红灯/黄灯）：不进入斑马线，锚定在斑马线起点等待；灯绿才起步
                    // 主动停车（等灯），不计入删除计时
                    this.voluntaryStop = true;
                    const pedState = traffic.getPedestrianState(tile.col, tile.row, walkDir);
                    if (pedState === 'green') {
                        this.state = 'crossing';
                        this.walkPhase = 0;
                    } else {
                        this.x = this.crossFrom.x;
                        this.y = this.crossFrom.y;
                    }
                    return;
                }
                // crossing：已进入斑马线，无论灯色（中途变红/黄）都尽快走完，不停下不拉回
                this.walkPhase += dt * 10;
                const dx = this.crossTo.x - this.crossFrom.x;
                const dy = this.crossTo.y - this.crossFrom.y;
                const len = Math.hypot(dx, dy) || 1;
                this.x += dx / len * this.speed * dt;
                this.y += dy / len * this.speed * dt;
                // 靠右通行：行人过斑马线走前进方向靠右的位置（相向而行自然错开，避免迎面相撞）
                // 横向斑马线（东西向走）：目标 y = 斑马线中心 ± 5（朝东偏南、朝西偏北 = 各自右侧）
                // 纵向斑马线（南北向走）：目标 x = 斑马线中心 ± 5（朝北偏东、朝南偏西 = 各自右侧）
                const offset = 5;
                if (Math.abs(dy) > 0.1) {
                    const laneX = this.crossFrom.x + (this.angle < 0 ? offset : -offset);
                    const diffX = laneX - this.x;
                    this.x += Math.sign(diffX) * Math.min(Math.abs(diffX), 80 * dt);
                } else {
                    const laneY = this.crossFrom.y + (Math.cos(this.angle) > 0 ? offset : -offset);
                    const diffY = laneY - this.y;
                    this.y += Math.sign(diffY) * Math.min(Math.abs(diffY), 80 * dt);
                }
                // 到达终点（越过起点→终点方向）→ 回 walk
                const remaining = (this.crossTo.x - this.x) * dx + (this.crossTo.y - this.y) * dy;
                if (remaining <= 0 || distance(this.x, this.y, this.crossTo.x, this.crossTo.y) < 3) {
                    this.x = this.crossTo.x;
                    this.y = this.crossTo.y;
                    this.state = 'walk';
                    this.crossFrom = this.crossTo = null;
                    this.turnTimer = randomFloat(0.8, 2);
                }
                return;
            }
            case 'approach': {
                // 顺滑走向斑马线起点（人行道圆角/路缘处），到达后判断灯色：
                // 绿 → 沿斑马线横穿；红 → 在起点等待
                // 两段式路径（严禁斜穿车道）：
                //   横向斑马线（北/南，行人东西向走）：先沿人行道带纵向对齐斑马线中心行，
                //     再横向（在带内/路肩）走进斑马线起点
                //   纵向斑马线（西/东）：先沿带横向对齐中心列，再纵向走进斑马线起点
                if (!this.crossFrom || !this.crossTo) { this.state = 'walk'; break; }
                const hCross = Math.abs(this.crossTo.x - this.crossFrom.x) > Math.abs(this.crossTo.y - this.crossFrom.y);
                const step = this.speed * dt;
                let reached = false;
                if (hCross) {
                    // 北/南斑马线：先纵向沿带对齐 y，再横向进斑马线起点
                    const dy = this.crossFrom.y - this.y;
                    if (Math.abs(dy) > 2) {
                        this.y += Math.sign(dy) * step;   // x 保持不动（已在人行道带内）
                    } else {
                        const dx = this.crossFrom.x - this.x;
                        this.x += Math.sign(dx) * step;
                        if (Math.abs(dx) <= 2) reached = true;
                    }
                } else {
                    // 西/东斑马线：先横向沿带对齐 x，再纵向进斑马线起点
                    const dx = this.crossFrom.x - this.x;
                    if (Math.abs(dx) > 2) {
                        this.x += Math.sign(dx) * step;   // y 保持不动（已在人行道带内）
                    } else {
                        const dy = this.crossFrom.y - this.y;
                        this.y += Math.sign(dy) * step;
                        if (Math.abs(dy) <= 2) reached = true;
                    }
                }
                if (reached) {
                    this.x = this.crossFrom.x;
                    this.y = this.crossFrom.y;
                    const tile = map.getTileAt(this.x, this.y);
                    if (!tile || tile.type !== 'intersection') {
                        this.state = 'walk';
                        this.crossFrom = this.crossTo = null;
                        break;
                    }
                    const pedState = traffic.getPedestrianState(tile.col, tile.row, this.angleToDir());
                    if (pedState === 'green') {
                        this.state = 'crossing';
                        this.walkPhase = 0;
                    } else {
                        this.state = 'waiting';
                    }
                } else {
                    this.walkPhase += dt * 10;
                }
                return;
            }
            default: break;
        }

        // ---- walk 状态 ----
        // 前方四分之一圆内有车辆（玩家或 AI，无论行驶/静止）：原地站立等待（被挡=非主动停车，
        // 不设 voluntaryStop），车辆驶离后恢复行走；长期被挡（10s 路程≤2m）则自行删除
        if (this.blockedByCar(aiCars, player)) {
            return;
        }

        // 定时转弯决策（40% 左/右转 90°，10% 掉头，50% 直行）
        this.turnTimer -= dt;
        if (this.turnTimer <= 0) {
            this.turnTimer = randomFloat(1.5, 3.5);
            const r = Math.random();
            if (r < 0.4) {
                this.angle += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;
            } else if (r < 0.5) {
                this.angle += Math.PI;
            }
        }

        // 进入路口格：尝试过马路（35% 概率；红灯则等待）
        const tile = map.getTileAt(this.x, this.y);
        if (tile && tile.type === 'intersection') {
            this.tryCross(map, traffic);
            if (this.state !== 'walk') return;
        }

        // 预判前方建筑设施：知道前方是停车场（不可进）就提前转向，不走到跟前被挡住
        this.avoidParkingAhead(map);

        // 感知靠近大海：行人知道自己在接近大海（世界外 ±200px 沙滩带之外），不往大海方向走
        this.avoidOceanAhead();

        // 感知公园水景：不走进喷泉/湖（前方接近水面则提前转向）
        this.avoidWater(map);

        // 设施内行为：除非有离开意向，否则留在设施内漫游（不走到边缘又折返）
        this.handleFacility(map, dt);

        // 移动（行走中 → 清除主动停止标记 + 累计行走路程）
        this.x += Math.cos(this.angle) * this.speed * dt;
        this.y += Math.sin(this.angle) * this.speed * dt;
        this.walkPhase += dt * 10;
        this.voluntaryStop = false;
        this.stillDist += this.speed * dt;

        // 人行道约束（卡墙自动转弯，避免贴在路缘原地打转；平滑拉回不瞬移）
        this.constrainToWalkable(map, dt);

        // 世界边界：允许走到地图外的沙滩带（±TILE_SIZE=200px），但不进入大海区域
        this.x = clamp(this.x, -TILE_SIZE, WORLD_WIDTH + TILE_SIZE);
        this.y = clamp(this.y, -TILE_SIZE, WORLD_HEIGHT + TILE_SIZE);
    }

    /**
     * 尝试过马路：行人在路口边缘带且朝向斑马线方向时，35% 概率准备横穿
     * 先进入 approach 状态顺滑走到斑马线起点（人行道圆角/路缘处），到达后再判断灯色；
     * 横穿路径严格沿斑马线范围（x 40~160 / y 40~160，edge=ROAD_OFFSET+SIDEWALK_WIDTH）
     */
    tryCross(map, traffic) {
        const tile = map.getTileAt(this.x, this.y);
        if (!tile || tile.type !== 'intersection') return;
        const lx = this.x - tile.x;
        const ly = this.y - tile.y;
        const near = 40;   // 距边缘带多近才触发（覆盖人行道带 + 路肩）
        const edge = ROAD_OFFSET + SIDEWALK_WIDTH;   // 40：斑马线起点（车道带边缘）

        let from = null, to = null, walkDir = null;
        if (Math.abs(this.angle) < 0.4 && lx < near) {
            // 朝东、在西侧带：横穿北或南斑马线（取离当前 y 近的）
            const y = ly < 100 ? CROSS_TOP : CROSS_BOTTOM;
            from = { x: tile.x + edge, y: tile.y + y };
            to = { x: tile.x + TILE_SIZE - edge, y: tile.y + y };
            walkDir = 'east';
        } else if (Math.abs(Math.abs(this.angle) - Math.PI) < 0.4 && lx > TILE_SIZE - near) {
            const y = ly < 100 ? CROSS_TOP : CROSS_BOTTOM;
            from = { x: tile.x + TILE_SIZE - edge, y: tile.y + y };
            to = { x: tile.x + edge, y: tile.y + y };
            walkDir = 'west';
        } else if (Math.abs(this.angle - Math.PI / 2) < 0.4 && ly < near) {
            // 朝南、在北侧带：横穿西或东斑马线
            const x = lx < 100 ? CROSS_LEFT : CROSS_RIGHT;
            from = { x: tile.x + x, y: tile.y + edge };
            to = { x: tile.x + x, y: tile.y + TILE_SIZE - edge };
            walkDir = 'south';
        } else if (Math.abs(this.angle + Math.PI / 2) < 0.4 && ly > TILE_SIZE - near) {
            const x = lx < 100 ? CROSS_LEFT : CROSS_RIGHT;
            from = { x: tile.x + x, y: tile.y + TILE_SIZE - edge };
            to = { x: tile.x + x, y: tile.y + edge };
            walkDir = 'north';
        }
        if (!from) return;

        // 35% 概率准备横穿；否则继续走（绕路口）
        if (Math.random() > 0.35) return;

        this.crossFrom = from;
        this.crossTo = to;
        this.angle = walkDir === 'east' ? 0 : walkDir === 'west' ? Math.PI :
                     walkDir === 'south' ? Math.PI / 2 : -Math.PI / 2;
        this.state = 'approach';   // 先顺滑走到斑马线起点，到达后判断灯绿/红
    }

    /**
     * 人行道约束：保证行人在可走带内（人行道 0~22 / 178~200；路口回字形边缘带）
     * 停车场/公园自由走动；被约束卡墙时自动转 90° 沿带行走
     * 车道区/路口内部的拉回改为平滑步进（60px/s），杜绝瞬间位移（瞬移）
     */
    constrainToWalkable(map, dt) {
        const col = Math.floor(this.x / TILE_SIZE);
        const row = Math.floor(this.y / TILE_SIZE);
        const tile = map.getTile(col, row);
        if (!tile) return;
        const lx = this.x - tile.x;
        const ly = this.y - tile.y;
        const cx = Math.cos(this.angle);
        const cy = Math.sin(this.angle);
        const PULL = 60;   // 平滑拉回速度（px/s）
        let pushed = false;

        switch (tile.type) {
            case 'road_v': {
                // 人行道带内朝相邻设施（公园/球场/停车场）方向走 → 放行（行人可走进设施）
                // 其余情况约束在带内；车道区（转弯越界）朝设施方向也可穿出进入设施
                if (lx < PED_BAND) {
                    if (!(cx < -0.2 && isFacilityTile(map.getTile(col - 1, row)))) {
                        this.x = clamp(this.x, tile.x + 2, tile.x + PED_BAND);
                        if (cx > 0.2) pushed = true;
                    }
                } else if (lx > TILE_SIZE - PED_BAND) {
                    if (!(cx > 0.2 && isFacilityTile(map.getTile(col + 1, row)))) {
                        this.x = clamp(this.x, tile.x + TILE_SIZE - PED_BAND, tile.x + TILE_SIZE - 2);
                        if (cx < -0.2) pushed = true;
                    }
                } else {
                    // 车道区：朝设施方向放行（穿出进入设施）；否则平滑拉回带内（不瞬移）
                    if (!(cx < -0.2 && isFacilityTile(map.getTile(col - 1, row))) &&
                        !(cx > 0.2 && isFacilityTile(map.getTile(col + 1, row)))) {
                        const target = lx < 100 ? tile.x + PED_BAND - 1 : tile.x + TILE_SIZE - PED_BAND + 1;
                        const d = target - this.x;
                        if (Math.abs(d) <= PULL * dt) this.x = target;
                        else this.x += Math.sign(d) * PULL * dt;
                        pushed = true;
                    }
                }
                break;
            }
            case 'road_h': {
                if (ly < PED_BAND) {
                    if (!(cy < -0.2 && isFacilityTile(map.getTile(col, row - 1)))) {
                        this.y = clamp(this.y, tile.y + 2, tile.y + PED_BAND);
                        if (cy > 0.2) pushed = true;
                    }
                } else if (ly > TILE_SIZE - PED_BAND) {
                    if (!(cy > 0.2 && isFacilityTile(map.getTile(col, row + 1)))) {
                        this.y = clamp(this.y, tile.y + TILE_SIZE - PED_BAND, tile.y + TILE_SIZE - 2);
                        if (cy < -0.2) pushed = true;
                    }
                } else {
                    if (!(cy < -0.2 && isFacilityTile(map.getTile(col, row - 1))) &&
                        !(cy > 0.2 && isFacilityTile(map.getTile(col, row + 1)))) {
                        const target = ly < 100 ? tile.y + PED_BAND - 1 : tile.y + TILE_SIZE - PED_BAND + 1;
                        const d = target - this.y;
                        if (Math.abs(d) <= PULL * dt) this.y = target;
                        else this.y += Math.sign(d) * PULL * dt;
                        pushed = true;
                    }
                }
                break;
            }
            case 'intersection': {
                // 非横穿：保持在回字形边缘带（0~22 / 178~200）；在路口内部则平滑拉回最近边缘带
                const inBand = (lx < PED_BAND || lx > TILE_SIZE - PED_BAND || ly < PED_BAND || ly > TILE_SIZE - PED_BAND);
                if (!inBand) {
                    const dL = lx, dR = TILE_SIZE - lx, dT = ly, dB = TILE_SIZE - ly;
                    const m = Math.min(dL, dR, dT, dB);
                    let tx = null, ty = null;
                    if (m === dL) tx = tile.x + PED_BAND - 1;
                    else if (m === dR) tx = tile.x + TILE_SIZE - PED_BAND + 1;
                    else if (m === dT) ty = tile.y + PED_BAND - 1;
                    else ty = tile.y + TILE_SIZE - PED_BAND + 1;
                    if (tx !== null) {
                        const d = tx - this.x;
                        if (Math.abs(d) <= PULL * dt) this.x = tx;
                        else this.x += Math.sign(d) * PULL * dt;
                    }
                    if (ty !== null) {
                        const d = ty - this.y;
                        if (Math.abs(d) <= PULL * dt) this.y = ty;
                        else this.y += Math.sign(d) * PULL * dt;
                    }
                    pushed = true;
                }
                break;
            }
            default: break;   // parking / park：自由走动
        }

        if (pushed) {
            const nx = this.x - tile.x;
            const ny = this.y - tile.y;
            if (nx < PED_BAND && cx > 0.2) this.angle += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;
            else if (nx > TILE_SIZE - PED_BAND && cx < -0.2) this.angle += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;
            else if (ny < PED_BAND && cy > 0.2) this.angle += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;
            else if (ny > TILE_SIZE - PED_BAND && cy < -0.2) this.angle += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;
        }
    }

    /**
     * 当前朝向对应的方向（用于行人灯查询）
     */
    angleToDir() {
        const a = this.angle;
        if (Math.abs(a) < Math.PI / 4) return 'east';
        if (Math.abs(a) > Math.PI * 3 / 4) return 'west';
        if (a > 0) return 'south';
        return 'north';
    }

    /**
     * 前方四分之一圆内有车辆（玩家或 AI，静止或运动）→ 返回 true，行人停下不再行走，直到车辆离开
     * 判定：以行人为圆心、半径 30px、朝前进方向 90° 扇形（与前进方向夹角 ≤45°）内的任意车辆
     * （四分之一圆天然限定前方区域，不做横向偏移限制）
     * @param {Array} [aiCars] AI 车辆列表
     * @param {PlayerCar} [player] 玩家车辆
     * @returns {boolean}
     */
    blockedByCar(aiCars, player) {
        const range = 30;   // 四分之一圆半径（px）
        const cx = Math.cos(this.angle);
        const cy = Math.sin(this.angle);
        const inQuarter = (x, y) => {
            const vx = x - this.x;
            const vy = y - this.y;
            const dist = Math.hypot(vx, vy);
            if (dist > range || dist < 0.01) return false;
            // 与前进方向夹角 ≤45°（投影 ≥ 距离×cos45°）→ 在前方四分之一圆内
            const proj = vx * cx + vy * cy;
            return proj >= dist * Math.SQRT1_2;
        };
        if (player && inQuarter(player.x, player.y)) return true;
        if (aiCars) {
            for (const c of aiCars) {
                if (!c.alive) continue;
                if (inQuarter(c.x, c.y)) return true;
            }
        }
        return false;
    }

    /**
     * 预判前方建筑设施：行人知道附近的设施类型并作出判断
     * - 前方是停车场（行人不可进）→ 提前随机转 90°（绕开，不主动往停车场走）
     * - 前方是公园/球场（可进）→ 不干预（继续走可进入）
     * 前瞻距离覆盖人行道带宽度（22px）+ 余量，确保在人行道带内就能发现相邻的停车场
     */
    avoidParkingAhead(map) {
        const look = 40;   // 前瞻距离（px，稍大以便更早发现停车场并绕开）
        const ax = this.x + Math.cos(this.angle) * look;
        const ay = this.y + Math.sin(this.angle) * look;
        const tile = map.getTileAt(ax, ay);
        if (tile && tile.type === 'parking') {
            // 前方是停车场：提前转向（随机左/右转 90°），并重置转弯计时避免连续转向
            this.angle += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;
            this.turnTimer = randomFloat(1, 2);
        }
    }

    /**
     * 感知靠近大海：大海区域 = 世界外 ±TILE_SIZE(200px 沙滩带)之外。
     * 行人知道自己在靠近大海（前方 50px 将进入大海）就不往大海方向走，提前转向沿沙滩带走
     */
    avoidOceanAhead() {
        const look = 50;   // 前瞻距离（px，约 1/4 沙滩带宽）
        const ax = this.x + Math.cos(this.angle) * look;
        const ay = this.y + Math.sin(this.angle) * look;
        const towardOcean = ax < -TILE_SIZE || ax > WORLD_WIDTH + TILE_SIZE ||
                            ay < -TILE_SIZE || ay > WORLD_HEIGHT + TILE_SIZE;
        if (towardOcean) {
            this.angle += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;
            this.turnTimer = randomFloat(1, 2);
        }
    }

    /**
     * 感知公园水景：行人不走进喷泉/湖（公园水面）。
     * 水心位置按 map.js 生成规则计算（湖在公园格右下、喷泉在左上，半径固定），
     * 前方接近水面（水缘外扩余量）则提前转向
     * @param {CityMap} map
     */
    avoidWater(map) {
        if (!map.facilities) return;
        const look = 20;   // 前瞻距离（px）
        const ax = this.x + Math.cos(this.angle) * look;
        const ay = this.y + Math.sin(this.angle) * look;
        for (const f of map.facilities) {
            if (f.type !== 'park' || !f.waterKind) continue;
            let wx, wy, wr;
            if (f.waterKind === 'lake') {        // 湖：公园格右下 {lx:200-45, ly:200-42, r:16}
                wx = f.x + TILE_SIZE - 45;
                wy = f.y + TILE_SIZE - 42;
                wr = 16;
            } else {                             // 喷泉：公园格左上 {lx:45, ly:40, r:12}
                wx = f.x + 45;
                wy = f.y + 40;
                wr = 12;
            }
            const margin = wr + 8;   // 水缘外扩余量（行人不会踩到水边）
            if (Math.abs(ax - wx) < margin && Math.abs(ay - wy) < margin) {
                this.angle += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;
                this.turnTimer = randomFloat(1, 2);
                return;
            }
        }
    }

    /**
     * 设施内行为：行人进入公园/球场后随机停留 3~8 秒（期间在设施内漫游，不靠近边界），
     * 停留结束产生"离开意向"，朝向边界直行离开——避免"走到边缘又折返"的犹豫行为
     * @param {CityMap} map
     * @param {number} dt
     */
    handleFacility(map, dt) {
        const tile = map.getTileAt(this.x, this.y);
        const inFac = tile && (tile.type === 'park' || tile.type === 'court');
        if (inFac && !this.inFacility) {
            // 刚进入设施：开始随机停留计时（3~8s），无离开意向
            this.inFacility = true;
            this.facilityStay = randomFloat(3, 8);
            this.wantLeave = false;
        }
        if (!inFac) {
            // 不在设施内：清除状态
            this.inFacility = false;
            this.wantLeave = false;
            return;
        }
        // 在设施内
        const look = 32;   // 前瞻距离（px）
        const ax = this.x + Math.cos(this.angle) * look;
        const ay = this.y + Math.sin(this.angle) * look;
        const atile = map.getTileAt(ax, ay);
        const headingOut = atile && atile.type !== 'park' && atile.type !== 'court';
        if (!this.wantLeave) {
            // 无离开意向：留在设施内漫游；朝设施边界方向则提前转弯（不走到边缘）
            this.facilityStay -= dt;
            if (this.facilityStay <= 0) {
                this.wantLeave = true;   // 停留结束 → 产生离开意向
            } else if (headingOut) {
                this.angle += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;
                this.turnTimer = randomFloat(1, 2);
            }
        } else {
            // 有离开意向：朝边界直行（headingOut 时自然走出设施）
            // 但前方是停车场时绕开——行人不主动往停车场内走（avoidParkingAhead 也兜底）
            if (atile && atile.type === 'parking') {
                this.angle += (Math.random() < 0.5 ? 1 : -1) * Math.PI / 2;
                this.turnTimer = randomFloat(1, 2);
            }
        }
    }

    /**
     * 渲染行人（像素小人：头 + 身体 + 摆动双腿 + 阴影）
     */
    render(ctx, camera) {
        if (!this.alive) return;
        if (!camera.isVisible(this.x, this.y, 40)) return;
        const sp = camera.worldToScreen(this.x, this.y);

        ctx.save();
        ctx.translate(sp.x, sp.y);
        if (this.state === 'down' || this.state === 'flying') {
            ctx.rotate(this.flyRot);   // 躺下/飞行：头朝向撞飞方向（飞行中平滑转 90°）
        }
        // 阴影（被撞那一刻起影子消失：flying/倒地都不画）
        if (this.state !== 'down' && this.state !== 'flying') {
            ctx.fillStyle = 'rgba(0,0,0,0.25)';
            ctx.beginPath(); ctx.ellipse(0, 4.5, 3, 1.4, 0, 0, Math.PI * 2); ctx.fill();
        }
        // 双腿（走路摆动；倒地时并拢）
        const moving = this.state === 'walk' || this.state === 'crossing';
        const swing = moving ? Math.sin(this.walkPhase) * 2 : 0;
        ctx.fillStyle = PED_PANTS;
        ctx.fillRect(-1.7, 0, 1.3, 3.5 + swing * 0.6);
        ctx.fillRect(0.4, 0, 1.3, 3.5 - swing * 0.6);
        // 身体
        ctx.fillStyle = this.color;
        ctx.fillRect(-1.7, -4, 3.4, 4.6);
        // 头
        ctx.fillStyle = PED_SKIN;
        ctx.beginPath(); ctx.arc(0, -5.6, 2.1, 0, Math.PI * 2); ctx.fill();
        ctx.restore();
    }
}

// ============================================================
// 行人管理器：补新维持上限、玩家撞人检测、行人互避、渲染（含行人灯）
// ============================================================
class PedestrianManager {
    constructor() {
        this.pedestrians = [];
        this.spawnTimer = 0;
    }

    /**
     * 更新所有行人
     * @param {number} dt
     * @param {TrafficLightSystem} traffic
     * @param {CityMap} map
     * @param {PlayerCar} player 玩家（用于撞人检测）
     * @param {Array} [aiCars] AI 车辆列表（行人避让静止车辆用）
     */
    update(dt, traffic, map, player, aiCars) {
        // 补新：维持全场上限 MAX_PEDESTRIANS（被撞消失后自动补）
        this.spawnTimer += dt;
        if (this.spawnTimer >= 0.6 && this.pedestrians.length < MAX_PEDESTRIANS) {
            this.spawnPedestrian(map);
            this.spawnTimer = 0;
        }

        // 玩家撞行人：OBB 检测（玩家旋转矩形 vs 行人小矩形）
        if (player && player.alive !== false) {
            const prRect = {
                x: player.x, y: player.y,
                hw: player.width / 2, hh: player.height / 2,
                angle: player.heading + Math.PI / 2
            };
            for (const p of this.pedestrians) {
                if (!p.alive || p.state === 'flying' || p.state === 'down') continue;
                const pRect = { x: p.x, y: p.y, hw: p.width / 2, hh: p.height / 2, angle: 0 };
                if (obbOverlap(prRect, pRect)) {
                    // 撞飞方向 = 从车指向行人（远离车辆，倒车也正确）
                    p.startFly(player.x, player.y, player.speed);
                }
            }
        }

        // AI 车撞行人：与玩家撞人相同的撞击效果（撞飞方向 = 从车指向行人，速度 = 车速×1.2）
        if (aiCars) {
            for (const c of aiCars) {
                if (!c.alive) continue;
                const cRect = {
                    x: c.x, y: c.y,
                    hw: c.width / 2, hh: c.height / 2,
                    angle: c.heading + Math.PI / 2
                };
                for (const p of this.pedestrians) {
                    if (!p.alive || p.state === 'flying' || p.state === 'down') continue;
                    // 粗筛：距离远（两车体半宽和+余量之外）直接跳过，避免全量 OBB
                    if (Math.abs(p.x - c.x) > 30 || Math.abs(p.y - c.y) > 40) continue;
                    const pRect = { x: p.x, y: p.y, hw: p.width / 2, hh: p.height / 2, angle: 0 };
                    if (obbOverlap(cRect, pRect)) {
                        p.startFly(c.x, c.y, c.speed);
                    }
                }
            }
        }

        // 更新所有行人
        for (const p of this.pedestrians) {
            p.update(dt, traffic, map, aiCars, player);
        }

        // 行人-行人轻微避让（避免重叠穿模）
        this.pedestrianAvoid();

        // 移除已消失的行人
        this.pedestrians = this.pedestrians.filter(p => p.alive);
    }

    /**
     * 生成一个行人：随机选一个人行道（垂直路/水平路边缘带）或停车场/公园格
     */
    spawnPedestrian(map) {
        let tries = 0;
        while (tries++ < 25) {
            const col = randomInt(0, GRID_COLS - 1);
            const row = randomInt(0, GRID_ROWS - 1);
            const tile = map.getTile(col, row);
            if (!tile) continue;
            let x, y, angle;
            if (tile.type === 'road_v') {
                const left = Math.random() < 0.5;
                x = tile.x + (left ? randomFloat(4, PED_BAND) : randomFloat(TILE_SIZE - PED_BAND, TILE_SIZE - 4));
                y = tile.y + randomFloat(24, TILE_SIZE - 24);
                angle = (left ? Math.PI / 2 : -Math.PI / 2) + randomFloat(-0.35, 0.35);
            } else if (tile.type === 'road_h') {
                const top = Math.random() < 0.5;
                y = tile.y + (top ? randomFloat(4, PED_BAND) : randomFloat(TILE_SIZE - PED_BAND, TILE_SIZE - 4));
                x = tile.x + randomFloat(24, TILE_SIZE - 24);
                angle = (top ? 0 : Math.PI) + randomFloat(-0.35, 0.35);
            } else if (tile.type === 'park') {
                x = tile.x + randomFloat(24, TILE_SIZE - 24);
                y = tile.y + randomFloat(24, TILE_SIZE - 24);
                angle = randomFloat(0, Math.PI * 2);
            } else {
                continue;   // 路口/停车场/其他格不直接生成（行人不进停车场）
            }
            // 生成位置不与已有行人重叠
            let ok = true;
            for (const p of this.pedestrians) {
                if (distance(p.x, p.y, x, y) < 16) { ok = false; break; }
            }
            if (!ok) continue;
            this.pedestrians.push(new Pedestrian(x, y, angle));
            return;
        }
    }

    /**
     * 行人-行人避让：
     * 1. 圆-圆推开（避免重叠穿模）
     * 2. 面对面相遇（方向相反）→ 各自向右避让（右侧 = heading + π/2），错开后继续走，
     *    避免两个小人面对面互相挡住无法前进
     */
    pedestrianAvoid() {
        const ps = this.pedestrians;
        for (let i = 0; i < ps.length; i++) {
            for (let j = i + 1; j < ps.length; j++) {
                const a = ps[i], b = ps[j];
                if (!a.alive || !b.alive) continue;
                if (a.state === 'flying' || b.state === 'flying') continue;
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const d = Math.hypot(dx, dy);
                if (d < 9 && d > 0.01) {
                    const push = (9 - d) / 2;
                    const ux = dx / d, uy = dy / d;
                    a.x -= ux * push;
                    a.y -= uy * push;
                    b.x += ux * push;
                    b.y += uy * push;
                }
                // 面对面相遇（都在行走、方向相反、距离近）→ 各自向右避让（heading + π/2）
                if (d < 18 && a.state === 'walk' && b.state === 'walk') {
                    const dot = Math.cos(a.angle) * Math.cos(b.angle) + Math.sin(a.angle) * Math.sin(b.angle);
                    if (dot < -0.5) {
                        a.angle += Math.PI / 2;   // 各自向右（A 东→南、B 西→北，互相错开）
                        b.angle += Math.PI / 2;
                        a.turnTimer = randomFloat(0.8, 1.5);
                        b.turnTimer = randomFloat(0.8, 1.5);
                    }
                }
            }
        }
    }

    /**
     * 渲染所有行人 + 斑马线两侧的行人红绿灯（小人图标灯）
     */
    render(ctx, camera, traffic) {
        for (const p of this.pedestrians) {
            p.render(ctx, camera);
        }
        this.renderPedestrianLights(ctx, camera, traffic);
    }

    /**
     * 渲染斑马线两侧的行人红绿灯（圆形灯：红/黄/绿圆点）
     * 灯色规则：北/南斑马线（行人沿东西向横穿）→ 看东西向车辆灯 ewState；
     *           西/东斑马线（行人沿南北向横穿）→ 看南北向车辆灯 nsState
     * 与车辆灯联动：车辆黄灯 → 行人灯也黄；红灯最后 1.5s → 闪烁提示
     * 灯位置：人行道带内（x=20/180、y=20/180），与同方向停止线对齐（y=6/194、x=6/194）
     */
    renderPedestrianLights(ctx, camera, traffic) {
        if (!traffic) return;
        const pedX = PED_BAND - 2;             // 20：人行道带内（斑马线端点 40 内侧）
        const stopY = STOP_LINE_OFFSET;        // 1：停止线到格子边缘的距离（与停止线对齐）
        const blinkPhase = Math.floor(performance.now() / 250) % 2 === 1;
        for (const [key, light] of traffic.lights) {
            if (!camera.isVisible(light.x, light.y, 120)) continue;
            const tx = light.x - TILE_SIZE / 2;   // 路口格左上角世界坐标
            const ty = light.y - TILE_SIZE / 2;
            const ewState = light.ewState;
            const nsState = light.nsState;
            // 红灯闪烁：对方灯变黄时开始（ns 黄 → ew 红闪；ew 黄 → ns 红闪）
            const ewBlink = nsState === 'yellow' && blinkPhase;
            const nsBlink = ewState === 'yellow' && blinkPhase;
            // 北侧斑马线两端（人行道带内、与北侧停止线对齐）
            this.renderPedLight(ctx, camera, tx + pedX, ty + stopY, ewState, ewBlink);
            this.renderPedLight(ctx, camera, tx + TILE_SIZE - pedX, ty + stopY, ewState, ewBlink);
            // 南侧斑马线两端（与南侧停止线对齐）
            this.renderPedLight(ctx, camera, tx + pedX, ty + TILE_SIZE - stopY, ewState, ewBlink);
            this.renderPedLight(ctx, camera, tx + TILE_SIZE - pedX, ty + TILE_SIZE - stopY, ewState, ewBlink);
            // 西侧斑马线两端（与西侧停止线对齐）
            this.renderPedLight(ctx, camera, tx + stopY, ty + pedX, nsState, nsBlink);
            this.renderPedLight(ctx, camera, tx + stopY, ty + TILE_SIZE - pedX, nsState, nsBlink);
            // 东侧斑马线两端（与东侧停止线对齐）
            this.renderPedLight(ctx, camera, tx + TILE_SIZE - stopY, ty + pedX, nsState, nsBlink);
            this.renderPedLight(ctx, camera, tx + TILE_SIZE - stopY, ty + TILE_SIZE - pedX, nsState, nsBlink);
        }
    }

    /**
     * 渲染单个行人灯：短灯杆 + 黑底小圆框 + 红/黄/绿圆灯
     * @param {string} state 'green' | 'yellow' | 'red'
     * @param {boolean} blink 红灯最后 1.5s 闪烁（true 时灭半拍显示灰）
     */
    renderPedLight(ctx, camera, wx, wy, state, blink) {
        const sp = camera.worldToScreen(wx, wy);
        // 短灯杆
        ctx.fillStyle = '#555';
        ctx.fillRect(sp.x - 0.75, sp.y - 6, 1.5, 6);
        // 黑色圆底框
        ctx.fillStyle = '#222';
        ctx.beginPath(); ctx.arc(sp.x, sp.y - 8.5, 3.2, 0, Math.PI * 2); ctx.fill();
        // 圆灯（绿/黄/红；红灯闪烁时灭半拍显示灰）
        let color;
        if (state === 'green') color = '#2ecc71';
        else if (state === 'yellow') color = '#f1c40f';
        else color = '#e74c3c';
        if (state === 'red' && blink) color = '#333';
        ctx.fillStyle = color;
        ctx.beginPath(); ctx.arc(sp.x, sp.y - 8.5, 1.8, 0, Math.PI * 2); ctx.fill();
    }
}
