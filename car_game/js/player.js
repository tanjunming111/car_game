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
        // 引擎状态
        this.engineOn = false;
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
        // ---- 引擎控制 ----
        if (input.wasPressed(' ')) {
            this.engineOn = !this.engineOn;
        }

        // 引擎关闭时，车辆逐渐减速停止
        if (!this.engineOn) {
            this.targetSpeed = 0;
            this.targetSteerAngle = 0;
            this.applyPhysics(dt);
            return;
        }

        // ---- 方向控制 ----
        // W=前进模式, S=后退模式, 同时按=停止
        if (input.isDown('w') || input.isDown('W')) {
            this.direction = 1;
            this.targetSpeed = this.speed > 0 ? MAX_SPEED : MAX_SPEED; // 加速到最大
        } else if (input.isDown('s') || input.isDown('S')) {
            this.direction = -1;
            this.targetSpeed = this.speed < 0 ? -MAX_REVERSE_SPEED : -MAX_REVERSE_SPEED;
        } else {
            // 没有按W/S，速度逐渐归零
            this.targetSpeed = 0;
        }

        // ---- 速度微调（上下箭头） ----
        // 上箭头：提升当前方向的目标速度
        if (input.isDown('ArrowUp')) {
            if (this.direction === 1) {
                this.targetSpeed = MAX_SPEED;
            } else {
                this.targetSpeed = -MAX_REVERSE_SPEED;
            }
        }
        // 下箭头：降低速度/刹车
        if (input.isDown('ArrowDown')) {
            if (this.direction === 1) {
                this.targetSpeed = 0;
            } else {
                this.targetSpeed = 0;
            }
        }

        // 如果方向是后退，限制目标速度
        if (this.direction === 1) {
            this.targetSpeed = clamp(this.targetSpeed, 0, MAX_SPEED);
        } else {
            this.targetSpeed = clamp(this.targetSpeed, -MAX_REVERSE_SPEED, 0);
        }

        // ---- 转向控制 ----
        if (input.isDown('a') || input.isDown('A')) {
            this.targetSteerAngle = -MAX_STEER_ANGLE; // 左转
        } else if (input.isDown('d') || input.isDown('D')) {
            this.targetSteerAngle = MAX_STEER_ANGLE;  // 右转
        } else {
            this.targetSteerAngle = 0; // 回正
        }

        // 应用物理
        this.applyPhysics(dt);
    }

    /**
     * 应用物理模型
     */
    applyPhysics(dt) {
        // 速度平滑变化（加速/减速）
        const speedDiff = this.targetSpeed - this.speed;
        if (Math.abs(speedDiff) > 1) {
            if (Math.abs(this.targetSpeed) > Math.abs(this.speed)) {
                // 加速
                this.speed += Math.sign(speedDiff) * ACCELERATION * dt;
            } else {
                // 减速/刹车
                this.speed += Math.sign(speedDiff) * BRAKE_DECEL * dt;
            }
        } else {
            // 接近目标速度时直接设置
            this.speed = this.targetSpeed;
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

        // 自行车模型转向
        if (this.isMoving) {
            // 转弯半径 = 轴距 / tan(转向角)
            const turnRate = this.speed * Math.tan(this.steerAngle) / WHEELBASE;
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
        ctx.rotate(this.heading);

        const w = this.width / 2;
        const h = this.height / 2;

        // ---- 车身阴影 ----
        ctx.fillStyle = 'rgba(0,0,0,0.2)';
        ctx.fillRect(-w + 2, -h + 2, this.width, this.height);

        // ---- 车身 ----
        ctx.fillStyle = COLORS.playerCar;
        ctx.fillRect(-w, -h, this.width, this.height);

        // 车身顶部线条（引擎盖和后备箱的区分）
        ctx.fillStyle = COLORS.playerCarLight;
        ctx.fillRect(-w, -h, this.width, 4);  // 前部引擎盖
        ctx.fillRect(-w, h - 4, this.width, 4);  // 后部

        // 挡风玻璃
        ctx.fillStyle = COLORS.playerWindshield;
        ctx.fillRect(-w + 2, -h + 6, this.width - 4, 8);

        // 后窗
        ctx.fillStyle = COLORS.playerWindshield;
        ctx.fillRect(-w + 2, h - 14, this.width - 4, 7);

        // ---- 前轮（显示转向） ----
        const wheelW = 3;
        const wheelH = 7;
        const wheelY = h - 2;

        ctx.save();
        // 左前轮
        ctx.translate(-w - 1, -wheelY);
        ctx.rotate(this.steerAngle);
        ctx.fillStyle = '#222';
        ctx.fillRect(-wheelW / 2, -wheelH / 2, wheelW, wheelH);
        ctx.restore();

        ctx.save();
        // 右前轮
        ctx.translate(w + 1, -wheelY);
        ctx.rotate(this.steerAngle);
        ctx.fillStyle = '#222';
        ctx.fillRect(-wheelW / 2, -wheelH / 2, wheelW, wheelH);
        ctx.restore();

        // 左后轮
        ctx.fillStyle = '#222';
        ctx.fillRect(-w - 1, wheelY - wheelH / 2, wheelW, wheelH);
        // 右后轮
        ctx.fillRect(w + 1, wheelY - wheelH / 2, wheelW, wheelH);

        // ---- 前灯 ----
        ctx.fillStyle = '#FFFFAA';
        ctx.fillRect(-w + 2, -h - 1, 4, 2);
        ctx.fillRect(w - 6, -h - 1, 4, 2);

        // ---- 尾灯 ----
        ctx.fillStyle = COLORS.playerTail;
        ctx.fillRect(-w + 2, h - 1, 4, 2);
        ctx.fillRect(w - 6, h - 1, 4, 2);

        // 刹车时尾灯更亮
        if (this.targetSpeed < this.speed - 5) {
            ctx.fillStyle = '#FF0000';
            ctx.fillRect(-w + 2, h - 1, 4, 2);
            ctx.fillRect(w - 6, h - 1, 4, 2);
        }

        // ---- 车身轮廓 ----
        ctx.strokeStyle = '#1a5276';
        ctx.lineWidth = 1;
        ctx.strokeRect(-w, -h, this.width, this.height);

        ctx.restore();
    }

    /**
     * 获取车辆的包围盒（用于碰撞检测）
     */
    getBounds() {
        return {
            x: this.x - this.width / 2,
            y: this.y - this.height / 2,
            w: this.width,
            h: this.height
        };
    }
}