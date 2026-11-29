// ============================================================
// 玩家车辆 - 物理模型、控制、渲染
// ============================================================
class PlayerCar {
    constructor(x, y) {
        // 位置
        this.x = x;
        this.y = y;
        // 朝向角度（弧度）：0=右, PI/2=下, PI=左, -PI/2=上
        this.heading = -Math.PI / 2;  // 朝上
        // 速度（像素/秒，正数=前进，负数=后退）
        this.speed = 0;
        // 目标速度
        this.targetSpeed = 0;
        // 转向角度（前轮）
        this.steerAngle = 0;
        // 目标转向角度
        this.targetSteerAngle = 0;
        // 方向模式：1=前进, -1=后退, 0=停止
        this.direction = 1;
        // 车辆尺寸
        this.width = CAR_WIDTH;
        this.height = CAR_HEIGHT;
        // 是否在移动（用于视觉反馈）
        this.isMoving = false;
    }

    /**
     * 处理输入并更新车辆状态
     * @param {Object} input - InputManager实例
     * @param {number} dt - 帧时间差
     */
    update(input, dt) {
        // ---- 速度控制（档位系统） ----
        // X = 刹车（最高优先级：无论其他键，较快将速度降为 0）
        this.braking = input.isDown('x') || input.isDown('X');
        // 档位：J=1档(30km/h) K=2档(60km/h) L=3档(100km/h) N=4档(130km/h)，需同时按住 W/S 才生效
        let gear = 0;
        if (input.isDown('j') || input.isDown('J')) {
            gear = 1;
        } else if (input.isDown('k') || input.isDown('K')) {
            gear = 2;
        } else if (input.isDown('l') || input.isDown('L')) {
            gear = 3;
        } else if (input.isDown('n') || input.isDown('N')) {
            gear = 4;
        }
        // 方向：W=前进 S=倒车
        let dir = 0;
        if (input.isDown('w') || input.isDown('W')) {
            dir = 1;
        } else if (input.isDown('s') || input.isDown('S')) {
            dir = -1;
        }

        // 目标速度：
        // 刹车 → 0；档位+方向 → 档位速度（±）；仅 W/S → 怠速蠕行 ±8km/h；无键 → 0
        let targetSpeed;
        if (this.braking) {
            targetSpeed = 0;
        } else if (gear > 0 && dir !== 0) {
            targetSpeed = GEAR_SPEEDS[gear - 1] * dir;
        } else if (dir !== 0) {
            targetSpeed = IDLE_SPEED * dir;
        } else {
            targetSpeed = 0;
        }
        this.targetSpeed = targetSpeed;
        // 档位（刹车时显示空档；供 HUD）
        this.gear = this.braking ? 0 : gear;
        // 方向模式（保持当前行驶方向，供 HUD 显示前进/倒车）
        if (dir !== 0) {
            this.direction = dir;
        } else if (this.speed > 1) {
            this.direction = 1;
        } else if (this.speed < -1) {
            this.direction = -1;
        }

        // ---- 转向控制（方向盘） ----
        // A/D = 方向盘打一圈(360°)，Q/E = 打一圈半(540°)
        // 车轮转角 = 方向盘转角 / 转向比(12)：一圈→30°，一圈半→45°
        let wheelRad = 0;
        if (input.isDown('q') || input.isDown('Q')) {
            wheelRad = -Math.PI * 3;   // 左一圈半
        } else if (input.isDown('e') || input.isDown('E')) {
            wheelRad = Math.PI * 3;    // 右一圈半
        } else if (input.isDown('a') || input.isDown('A')) {
            wheelRad = -Math.PI * 2;   // 左一圈
        } else if (input.isDown('d') || input.isDown('D')) {
            wheelRad = Math.PI * 2;    // 右一圈
        }
        this.targetSteerAngle = wheelRad / STEERING_RATIO;

        // 应用物理
        this.applyPhysics(dt);
    }

    /**
     * 应用物理模型
     */
    applyPhysics(dt) {
        // 速度平滑（档位系统）：
        // - 刹车（X）或需要反向（目标与当前异号，先刹到 0）→ BRAKE_DECEL（较快）
        // - 同向加速（含从 0 起步）→ ACCELERATION
        // - 同向缓慢降速（档位→蠕行 8、蠕行→0）→ CRUISE_DECEL（缓慢）
        const cur = this.speed;
        const diff = this.targetSpeed - cur;
        if (Math.abs(diff) < 1) {
            this.speed = this.targetSpeed;
        } else if (this.braking || (cur !== 0 && this.targetSpeed !== 0 && Math.sign(this.targetSpeed) !== Math.sign(cur))) {
            // 刹车或反向切换：较快刹向 0
            const amt = BRAKE_DECEL * dt;
            if (Math.abs(cur) <= amt) {
                this.speed = 0;
            } else {
                this.speed -= Math.sign(cur) * amt;
            }
        } else if (Math.abs(this.targetSpeed) > Math.abs(cur)) {
            // 同向加速（含起步）
            const amt = ACCELERATION * dt;
            this.speed += Math.sign(diff) * Math.min(amt, Math.abs(diff));
        } else {
            // 同向缓慢降速
            const amt = CRUISE_DECEL * dt;
            this.speed += Math.sign(diff) * Math.min(amt, Math.abs(diff));
        }
        // 限速
        this.speed = clamp(this.speed, -MAX_REVERSE_SPEED, MAX_SPEED);

        // 转向角度平滑变化
        const steerDiff = this.targetSteerAngle - this.steerAngle;
        if (Math.abs(steerDiff) > 0.01) {
            this.steerAngle += Math.sign(steerDiff) * STEER_SPEED * dt;
        } else {
            this.steerAngle = this.targetSteerAngle;
        }
        this.steerAngle = clamp(this.steerAngle, -MAX_STEER_ANGLE, MAX_STEER_ANGLE);

        // 判断是否在移动
        this.isMoving = Math.abs(this.speed) > 1;

        // 转弯阻力：转向角越大，额外减速越多（模拟过弯抓地，减弱漂移/甩尾感）
        // 满转向角时减速度 = TURN_DRAG，转向角为 0 时无阻力
        if (this.isMoving) {
            const steerRatio = Math.abs(this.steerAngle) / MAX_STEER_ANGLE;  // 0~1
            if (steerRatio > 0.01) {
                const drag = TURN_DRAG * steerRatio;
                const dragStep = drag * dt;
                if (Math.abs(this.speed) > dragStep) {
                    this.speed -= Math.sign(this.speed) * dragStep;
                } else {
                    this.speed = 0;
                }
            }
        }

        // 自行车模型转向（高速时转向受限，避免快速自旋造成的扭曲感）
        if (this.isMoving) {
            // 转向角随速度缩放：低速可满转向（掉头灵活），高速转向平缓
            const speedFactor = clamp(1 - Math.abs(this.speed) / MAX_SPEED, 0.25, 1);
            const effectiveSteer = this.steerAngle * speedFactor;
            // 转弯半径 = 轴距 / tan(转向角)
            const turnRate = this.speed * Math.tan(effectiveSteer) / WHEELBASE;
            this.heading += turnRate * dt;
            this.heading = normalizeAngle(this.heading);
        }

        // 移动车辆
        // 车辆的朝向角度决定了移动方向
        // 注意：heading=0是向右，heading=-PI/2是向上
        // 但canvas中y轴向下，所以"向上"是减少y
        const moveX = Math.cos(this.heading) * this.speed * dt;
        const moveY = Math.sin(this.heading) * this.speed * dt;

        this.x += moveX;
        this.y += moveY;

        // 限制在世界边界内
        this.x = clamp(this.x, 20, WORLD_WIDTH - 20);
        this.y = clamp(this.y, 20, WORLD_HEIGHT - 20);
    }

    /**
     * 渲染玩家车辆
     */
    render(ctx, camera) {
        const sp = camera.worldToScreen(this.x, this.y);

        ctx.save();
        ctx.translate(sp.x, sp.y);
        // 车身局部车头朝 -y；加 90° 使渲染车头指向物理行驶方向（heading）
        ctx.rotate(this.heading + Math.PI / 2);

        const w = this.width / 2;
        const h = this.height / 2;

        // ---- 车身阴影 ----
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(-w + 2, -h + 2, this.width, this.height);

        // ---- 车身（AI 小车蓝色款） ----
        ctx.fillStyle = COLORS.playerCar;
        ctx.fillRect(-w, -h, this.width, this.height);

        // 挡风玻璃
        ctx.fillStyle = '#AED6F1';
        ctx.fillRect(-w + 2, -h + 5, this.width - 4, 7);

        // 后窗
        ctx.fillStyle = '#AED6F1';
        ctx.fillRect(-w + 2, h - 12, this.width - 4, 6);

        // ---- 车轮（前轮显示转向） ----
        const wheelW = 3;
        const wheelH = 6;

        ctx.save();
        // 左前轮（轮心 = -w，与后轮对齐）
        ctx.translate(-w, -h + 3);
        ctx.rotate(this.steerAngle);
        ctx.fillStyle = '#222';
        ctx.fillRect(-wheelW / 2, -wheelH / 2, wheelW, wheelH);
        ctx.restore();

        ctx.save();
        // 右前轮（轮心 = w，与后轮对齐）
        ctx.translate(w, -h + 3);
        ctx.rotate(this.steerAngle);
        ctx.fillStyle = '#222';
        ctx.fillRect(-wheelW / 2, -wheelH / 2, wheelW, wheelH);
        ctx.restore();

        // 左后轮（与前轮同宽位置：轮心 = -w）
        ctx.fillStyle = '#222';
        ctx.fillRect(-w - 1.5, h - 9, 3, 6);
        // 右后轮（与前轮同宽位置：轮心 = w）
        ctx.fillRect(w - 1.5, h - 9, 3, 6);

        // ---- 前灯 ----
        ctx.fillStyle = '#FFFFAA';
        ctx.fillRect(-w + 2, -h - 1, 4, 2);
        ctx.fillRect(w - 6, -h - 1, 4, 2);

        // ---- 尾灯 ----
        ctx.fillStyle = '#E74C3C';
        ctx.fillRect(-w + 2, h - 1, 4, 2);
        ctx.fillRect(w - 6, h - 1, 4, 2);

        // ---- 车身轮廓 ----
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.lineWidth = 1;
        ctx.strokeRect(-w, -h, this.width, this.height);

        ctx.restore();
    }

    /**
     * 获取车辆的包围盒（用于碰撞检测）
     * 考虑车身旋转：返回旋转后矩形的外接 AABB，保证转弯时车身任何部位不超出碰撞盒（不穿模）
     * 注意：车身渲染旋转角为 heading + PI/2，投影角度必须与之一致
     */
    getBounds() {
        const a = this.heading + Math.PI / 2;
        const c = Math.abs(Math.cos(a));
        const s = Math.abs(Math.sin(a));
        const hw = this.width / 2;
        const hh = this.height / 2;
        const ex = c * hw + s * hh;
        const ey = s * hw + c * hh;
        return {
            x: this.x - ex,
            y: this.y - ey,
            w: ex * 2,
            h: ey * 2
        };
    }
}