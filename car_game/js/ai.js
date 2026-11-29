// ============================================================
// AI车辆系统 - 路径规划、行为控制、渲染
// ============================================================
class AIVehicle {
    constructor(x, y, direction) {
        this.x = x;          // 世界坐标
        this.y = y;
        this.speed = randomFloat(AI_SPEED_MIN, AI_SPEED_MAX);
        this.width = CAR_WIDTH;
        this.height = CAR_HEIGHT;
        this.color = randomChoice(COLORS.aiCarColors);
        
        // 移动方向：'north','south','east','west'
        this.direction = direction;
        // 当前所在的车道索引（0-3）
        this.laneIndex = Math.random() < 0.5 ? 0 : 1; // 优先走左侧/右侧车道
        
        // 状态
        this.stopped = false;
        this.stopTimer = 0;
        this.waitingForLight = false;
        this.currentIntersection = null;
        this.alive = true;
        
        // 根据方向设置速度和角度
        this.setDirection(direction);
        
        // 车头朝向
        this.heading = this.dirToAngle(direction);
    }

    /**
     * 设置方向并更新速度和角度
     */
    setDirection(dir) {
        this.direction = dir;
        this.heading = this.dirToAngle(dir);
    }

    /**
     * 方向转角度
     */
    dirToAngle(dir) {
        switch (dir) {
            case 'north': return -Math.PI / 2;  // 朝上
            case 'south': return Math.PI / 2;   // 朝下
            case 'east':  return 0;              // 朝右
            case 'west':  return Math.PI;         // 朝左
            default: return -Math.PI / 2;
        }
    }

    /**
     * 获取方向对应的速度向量
     */
    dirToVelocity(dir) {
        switch (dir) {
            case 'north': return { vx: 0, vy: -this.speed };
            case 'south': return { vx: 0, vy: this.speed };
            case 'east':  return { vx: this.speed, vy: 0 };
            case 'west':  return { vx: -this.speed, vy: 0 };
            default: return { vx: 0, vy: -this.speed };
        }
    }

    /**
     * 更新AI车辆
     * @param {number} dt - 帧时间差
     * @param {TrafficLightSystem} trafficLightSystem - 交通灯系统
     * @param {Array} allAICars - 所有AI车辆列表
     * @param {CityMap} map - 地图
     * @param {PlayerCar} player - 玩家车辆
     */
    update(dt, trafficLightSystem, allAICars, map, player) {
        if (!this.alive) return;

        // 如果是停止状态，等待
        if (this.stopped) {
            this.stopTimer -= dt;
            if (this.stopTimer <= 0) {
                this.stopped = false;
            }
            return;
        }

        // 检查前方是否有其他车辆
        const frontCar = this.getFrontVehicle(allAICars, player);
        if (frontCar) {
            const dist = distance(this.x, this.y, frontCar.x, frontCar.y);
            if (dist < AI_STOP_DIST) {
                this.stopped = true;
                this.stopTimer = randomFloat(0.5, 1.5);
                return;
            }
            // 前方有车时减速
            if (dist < AI_VIEW_DIST) {
                const speedFactor = (dist - AI_STOP_DIST) / (AI_VIEW_DIST - AI_STOP_DIST);
                this.speed = clamp(this.speed * 0.95, AI_SPEED_MIN * 0.5, AI_SPEED_MAX);
            }
        } else {
            // 恢复正常速度
            const targetSpeed = randomFloat(AI_SPEED_MIN, AI_SPEED_MAX);
            this.speed = lerp(this.speed, targetSpeed, dt * 0.5);
        }

        // 检查是否接近路口
        const tile = map.getTileAt(this.x, this.y);
        if (tile && tile.type === 'intersection') {
            this.currentIntersection = tile;
            
            // 检查交通灯
            const isGreen = trafficLightSystem.isGreen(tile.col, tile.row, this.direction);
            if (!isGreen) {
                // 红灯，在路口前停止
                const distToCenter = distance(this.x, this.y, 
                    tile.x + TILE_SIZE / 2, tile.y + TILE_SIZE / 2);
                if (distToCenter < TILE_SIZE * 0.4) {
                    this.stopped = true;
                    this.stopTimer = 0.5; // 短暂停止，下帧会再次检查
                    this.waitingForLight = true;
                    return;
                }
            } else {
                this.waitingForLight = false;
            }
        }

        // 检查是否到达路口中心，决定转向
        if (tile && tile.type === 'intersection') {
            const cx = tile.x + TILE_SIZE / 2;
            const cy = tile.y + TILE_SIZE / 2;
            const distToCenter = distance(this.x, this.y, cx, cy);
            
            if (distToCenter < 15) {
                // 随机选择新方向
                this.chooseNewDirection(tile);
            }
        }

        // 检查是否到达地图边缘，移除
        if (this.x < -50 || this.x > WORLD_WIDTH + 50 ||
            this.y < -50 || this.y > WORLD_HEIGHT + 50) {
            this.alive = false;
            return;
        }

        // 移动
        const vel = this.dirToVelocity(this.direction);
        this.x += vel.vx * dt;
        this.y += vel.vy * dt;
    }

    /**
     * 在路口选择新方向
     */
    chooseNewDirection(tile) {
        const row = tile.row;
        const col = tile.col;
        
        // 根据当前方向，确定可转向的方向
        let options = [];
        
        switch (this.direction) {
            case 'north':
                // 从北向南来，可以：继续直行（北）、左转（西）、右转（东）
                options = ['north', 'west', 'east'];
                break;
            case 'south':
                options = ['south', 'east', 'west'];
                break;
            case 'east':
                options = ['east', 'north', 'south'];
                break;
            case 'west':
                options = ['west', 'south', 'north'];
                break;
        }
        
        // 直行概率更高
        const newDir = options[0]; // 大部分直行
        // 偶尔转向
        if (Math.random() < 0.3) {
            this.setDirection(randomChoice(options));
        }
    }

    /**
     * 获取前方最近的车辆
     */
    getFrontVehicle(allAICars, player) {
        let nearest = null;
        let nearestDist = AI_VIEW_DIST;
        
        const vel = this.dirToVelocity(this.direction);
        const lookX = this.x + vel.vx * 0.1;
        const lookY = this.y + vel.vy * 0.1;
        
        // 检查AI车辆
        for (const car of allAICars) {
            if (car === this || !car.alive) continue;
            
            // 只检查同方向的车
            if (car.direction !== this.direction) continue;
            
            const dist = distance(this.x, this.y, car.x, car.y);
            if (dist < nearestDist && dist > 5) {
                // 确保在前方（根据方向检查）
                const inFront = this.isInFront(car.x, car.y);
                if (inFront) {
                    nearest = car;
                    nearestDist = dist;
                }
            }
        }
        
        // 检查玩家车辆
        if (player) {
            const dist = distance(this.x, this.y, player.x, player.y);
            if (dist < nearestDist && dist > 5) {
                const inFront = this.isInFront(player.x, player.y);
                if (inFront) {
                    nearest = player;
                    nearestDist = dist;
                }
            }
        }
        
        return nearest;
    }

    /**
     * 判断目标是否在当前车辆前方
     */
    isInFront(targetX, targetY) {
        switch (this.direction) {
            case 'north': return targetY < this.y;
            case 'south': return targetY > this.y;
            case 'east':  return targetX > this.x;
            case 'west':  return targetX < this.x;
            default: return false;
        }
    }

    /**
     * 渲染AI车辆
     */
    render(ctx, camera) {
        if (!this.alive) return;
        if (!camera.isVisible(this.x, this.y, 50)) return;

        const sp = camera.worldToScreen(this.x, this.y);

        ctx.save();
        ctx.translate(sp.x, sp.y);
        ctx.rotate(this.heading);

        const w = this.width / 2;
        const h = this.height / 2;

        // 车身
        ctx.fillStyle = this.color;
        ctx.fillRect(-w, -h, this.width, this.height);

        // 挡风玻璃
        ctx.fillStyle = '#AED6F1';
        ctx.fillRect(-w + 2, -h + 5, this.width - 4, 7);

        // 后窗
        ctx.fillStyle = '#AED6F1';
        ctx.fillRect(-w + 2, h - 12, this.width - 4, 6);

        // 车轮
        ctx.fillStyle = '#222';
        ctx.fillRect(-w - 1, -h + 3, 3, 6);
        ctx.fillRect(w - 2, -h + 3, 3, 6);
        ctx.fillRect(-w - 1, h - 9, 3, 6);
        ctx.fillRect(w - 2, h - 9, 3, 6);

        // 前灯
        ctx.fillStyle = '#FFFFAA';
        ctx.fillRect(-w + 2, -h - 1, 4, 2);
        ctx.fillRect(w - 6, -h - 1, 4, 2);

        // 尾灯
        ctx.fillStyle = '#E74C3C';
        ctx.fillRect(-w + 2, h - 1, 4, 2);
        ctx.fillRect(w - 6, h - 1, 4, 2);

        // 车身轮廓
        ctx.strokeStyle = 'rgba(0,0,0,0.3)';
        ctx.lineWidth = 1;
        ctx.strokeRect(-w, -h, this.width, this.height);

        ctx.restore();
    }
}

// ============================================================
// AI车辆管理器
// ============================================================
class AICarManager {
    constructor() {
        this.cars = [];
        this.spawnTimer = 0;
    }

    /**
     * 更新所有AI车辆
     */
    update(dt, trafficLightSystem, map, player) {
        // 生成新AI车辆
        this.spawnTimer += dt;
        if (this.spawnTimer >= AI_SPAWN_INTERVAL && this.cars.length < MAX_AI_CARS) {
            this.spawnCar(map);
            this.spawnTimer = 0;
        }

        // 更新所有AI车辆
        for (const car of this.cars) {
            car.update(dt, trafficLightSystem, this.cars, map, player);
        }

        // 移除失效的车辆
        this.cars = this.cars.filter(car => car.alive);
    }

    /**
     * 在地图边缘生成一辆AI车辆
     */
    spawnCar(map) {
        // 随机选择方向
        const directions = ['north', 'south', 'east', 'west'];
        const dir = randomChoice(directions);
        
        let x, y;
        const margin = 100;
        
        // 随机选择一条道路车道
        const roadCol = randomInt(0, 4) * 2; // 0,2,4,6,8
        const roadRow = randomInt(0, 4) * 2;
        
        switch (dir) {
            case 'north':
                // 从底部生成，朝北行驶
                x = roadCol * TILE_SIZE + TILE_SIZE / 2 + LANE_WIDTH * 1.5;
                y = WORLD_HEIGHT - margin;
                break;
            case 'south':
                // 从顶部生成，朝南行驶
                x = roadCol * TILE_SIZE + TILE_SIZE / 2 - LANE_WIDTH * 1.5;
                y = margin;
                break;
            case 'east':
                // 从左侧生成，朝东行驶
                x = margin;
                y = roadRow * TILE_SIZE + TILE_SIZE / 2 + LANE_WIDTH * 1.5;
                break;
            case 'west':
                // 从右侧生成，朝西行驶
                x = WORLD_WIDTH - margin;
                y = roadRow * TILE_SIZE + TILE_SIZE / 2 - LANE_WIDTH * 1.5;
                break;
        }

        // 检查该位置是否已被其他车辆占据
        for (const car of this.cars) {
            if (distance(car.x, car.y, x, y) < 100) {
                return; // 位置被占，不生成
            }
        }

        const aiCar = new AIVehicle(x, y, dir);
        this.cars.push(aiCar);
    }

    /**
     * 渲染所有AI车辆
     */
    render(ctx, camera) {
        for (const car of this.cars) {
            car.render(ctx, camera);
        }
    }
}