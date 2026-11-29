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
        
        // 状态
        this.stopped = false;
        this.stopTimer = 0;
        this.waitingForLight = false;
        this.currentIntersection = null;
        this.alive = true;
        // 转弯动画状态
        this.isTurning = false;
        this.turnTargetDir = null;
        // 转弯冷却：转弯完成后短时间内不再触发方向决策，防止在路口中心重复转弯（原地乱转）
        this.turnCooldown = 0;
        // 转弯决策标记：同一路口只决策一次，驶离路口后重置
        this.turnDecided = false;
        // 被顶出机动车道状态（停在原地，30 秒后消失）
        this.offRoad = false;
        this.offRoadTimer = 0;
        // 非主动停车删除：voluntaryStop = 主动停车标记（等红灯置 true，后续可扩展）；
        // 非主动停车且 20 秒内位置几乎不动（路程 ≤20px）→ 自行删除
        // （用路程而非速度：避让停车时 speed 不清零但位置不动，旧 speed 判断会漏删）
        this.voluntaryStop = false;
        this.lastX = x;
        this.lastY = y;
        this.stillDist = 0;
        this.stillTimer = 0;
        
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
     * @param {Array} [pedestrians] - 行人列表（可选，用于 AI 主动让行人）
     */
    update(dt, trafficLightSystem, allAICars, map, player, pedestrians) {
        if (!this.alive) return;

        // 超出机动车道：停在外面，30 秒后自动消失
        if (this.offRoad) {
            this.offRoadTimer -= dt;
            if (this.offRoadTimer <= 0) {
                this.alive = false;
            }
            return;
        }

        // 非主动停车删除：20 秒窗口内位置几乎不动（路程 ≤20px）且非主动停车 → 自行删除
        // （用路程而非速度：被玩家挡住时避让停车 speed 不清零但位置不动，也能正确检测；
        //   等红灯等主动停车不删；正常行驶路程大不删）
        this.stillDist += Math.hypot(this.x - this.lastX, this.y - this.lastY);
        this.lastX = this.x;
        this.lastY = this.y;
        this.stillTimer += dt;
        if (this.stillTimer >= 20) {
            // 非主动删除只针对"明确停车"状态（stopped=true）：
            // 行驶中的车（含等红灯恢复的瞬间、黄灯 clamp 帧）即使路程小也不删，避免误删
            if (this.stillDist <= 20 && !this.voluntaryStop && this.stopped) {
                this.alive = false;
                return;
            }
            this.stillTimer = 0;
            this.stillDist = 0;
        }
        // 恢复行驶 → 清除主动停车标记
        if (Math.abs(this.speed) >= 1) this.voluntaryStop = false;

        // 如果是停止状态，等待
        if (this.stopped) {
            // 红灯等待：必须等到绿灯才恢复
            if (this.waitingForLight) {
                if (this.currentIntersection) {
                    const green = trafficLightSystem.isGreen(
                        this.currentIntersection.col,
                        this.currentIntersection.row,
                        this.direction
                    );
                    if (green) {
                        this.waitingForLight = false;
                        this.currentIntersection = null;
                        this.stopped = false;
                    }
                }
                return;
            }
            // 普通停止（避让前车等）：计时后恢复
            this.stopTimer -= dt;
            if (this.stopTimer <= 0) {
                this.stopped = false;
            }
            return;
        }

        // 转弯冷却递减
        if (this.turnCooldown > 0) {
            this.turnCooldown -= dt;
        }

        // 转弯动画：车头平滑旋转到目标方向，期间以弧线行驶到目标车道
        if (this.isTurning) {
            const targetHeading = this.dirToAngle(this.turnTargetDir);
            const diff = normalizeAngle(targetHeading - this.heading);
            const turnSpeed = 1.6; // 弧度/秒，转 90° 约 1 秒（更平滑）
            if (Math.abs(diff) < 0.05) {
                // 转弯完成：切换方向，恢复速度
                this.direction = this.turnTargetDir;
                this.heading = targetHeading;
                this.isTurning = false;
                this.turnTargetDir = null;
                this.speed = randomFloat(AI_SPEED_MIN, AI_SPEED_MAX);
                // 兜底对齐（正常情况转弯期间已到位，此处位移≈0，不产生瞬移）
                this.alignToLane(map);
            } else {
                // 继续旋转车头
                this.heading += Math.sign(diff) * Math.min(Math.abs(diff), turnSpeed * dt);
                this.heading = normalizeAngle(this.heading);
                // 转弯期间横向渐进对齐到目标车道中心（弧线行驶，转弯完成时正好在车道中央）
                this.alignTowardsLane(map, dt);
            }
            // 转弯期间跟随车头行驶（画出一条弧线）
            this.x += Math.cos(this.heading) * this.speed * dt;
            this.y += Math.sin(this.heading) * this.speed * dt;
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
                this.speed = clamp(this.speed * 0.95, AI_SPEED_MIN * 0.5, AI_SPEED_MAX);
            }
        } else {
            // 恢复正常速度
            const targetSpeed = randomFloat(AI_SPEED_MIN, AI_SPEED_MAX);
            this.speed = lerp(this.speed, targetSpeed, dt * 0.5);
        }

        // 尽量避让行人：前方路径带内有挡路行人 → 减速/停车（行人优先）
        // 注意：避让行人停车是"非主动停车"（不设 voluntaryStop）——若被行人挡住超过 15s，
        //       会被上面的非主动停车删除检测（15s 窗口路程 ≤20px）自动删除，避免永久卡死；
        //       这里 speed 必须清零，否则 0.3s 轮询醒来的帧会移动一小段，路程超 20px 导致删除漏掉
        const frontPed = this.getFrontPedestrian(pedestrians);
        if (frontPed) {
            const dist = distance(this.x, this.y, frontPed.x, frontPed.y);
            if (dist < AI_STOP_DIST + 20) {
                this.stopped = true;
                this.speed = 0;   // 位置锁定，保证 15s 删除检测稳定触发
                this.stopTimer = 0.3;   // 短停轮询：行人还在挡路就继续停
                return;
            }
            if (dist < AI_VIEW_DIST + 30) {
                this.speed = clamp(this.speed * 0.85, AI_SPEED_MIN * 0.3, AI_SPEED_MAX);
            }
        }

        // ---- 提前检测前方路口的红绿灯 ----
        // 在进入路口前就判断灯色，红灯时停在停止线外持续等待
        const ahead = 90;
        let aheadX = this.x, aheadY = this.y;
        switch (this.direction) {
            case 'north': aheadY = this.y - ahead; break;
            case 'south': aheadY = this.y + ahead; break;
            case 'east':  aheadX = this.x + ahead; break;
            case 'west':  aheadX = this.x - ahead; break;
        }

        const aheadTile = map.getTileAt(aheadX, aheadY);
        if (aheadTile && aheadTile.type === 'intersection') {
            const state = trafficLightSystem.getLightState(aheadTile.col, aheadTile.row, this.direction);
            const stopPos = this.getStopPosition(aheadTile);
            // 车头距停止线的距离（>0 未越过，<=0 已越过；与 getStopPosition 的 back 一致）
            const back = this.height / 2 + 4;
            let frontGap;
            switch (this.direction) {
                case 'north': frontGap = this.y - this.height / 2 - (stopPos.y - back); break;
                case 'south': frontGap = (stopPos.y + back) - (this.y + this.height / 2); break;
                case 'east':  frontGap = (stopPos.x + back) - (this.x + this.height / 2); break;
                case 'west':  frontGap = this.x - this.height / 2 - (stopPos.x - back); break;
                default:      frontGap = 0;
            }
            // 当前是否已进入路口格：进入后视为已获得通行权（绿灯进入/转弯后），
            // 不再被目标方向或随后变红的路口红绿灯挡住，继续通过路口
            const curTileForLight = map.getTileAt(this.x, this.y);
            const inIntersection = curTileForLight && curTileForLight.type === 'intersection';

            // 红灯/黄灯停车：只在车尚未进入路口（车头未越过停止线）时执行
            const mustStop = !inIntersection && frontGap > 0 && (
                state === 'red' ||
                (state === 'yellow' && this.isBeforeStopLine(stopPos))
            );
            if (mustStop) {
                // 按原速度继续行驶，直到车头即将越过停止线（距停止线 4px 内）才停车
                if (frontGap <= 4) {
                    // 车头已贴近停止线（后方 4px 内）：停车等待（主动停车，不计入 15s 删除计时）
                    this.speed = 0;
                    this.waitingForLight = true;
                    this.currentIntersection = aheadTile;
                    this.stopped = true;
                    this.voluntaryStop = true;
                    return;
                }
                // 还没到停止线：继续行驶，但防止本帧移动越过停止线（车头 clamp 在停止线外 2px）
                switch (this.direction) {
                    case 'north': this.y = Math.max(this.y, stopPos.y - 2); break;
                    case 'south': this.y = Math.min(this.y, stopPos.y + 2); break;
                    case 'east':  this.x = Math.min(this.x, stopPos.x + 2); break;
                    case 'west':  this.x = Math.max(this.x, stopPos.x - 2); break;
                }
            }

            // 转弯决策：绿灯（或黄灯已越线可通行）且车头越过停止线后（车中心进入路口格）
            // 立即预判转弯（左转/右转），从入口区开始平滑弧线转弯
            if (this.turnCooldown <= 0 && !this.turnDecided &&
                frontGap <= -14 && frontGap > -70) {
                this.chooseNewDirection(aheadTile);
            }
        }

        // 兜底：若在停止线处因冷却等原因未决策，到达路口中心附近仍有最后一次机会
        const tile = map.getTileAt(this.x, this.y);
        if (tile && tile.type === 'intersection') {
            const cx = tile.x + TILE_SIZE / 2;
            const cy = tile.y + TILE_SIZE / 2;
            const distToCenter = distance(this.x, this.y, cx, cy);

            if (distToCenter < 20 && this.turnCooldown <= 0 && !this.turnDecided) {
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

        // 检查是否仍在机动车道（沥青区）内；被顶出车道则停在外面，30 秒后消失
        // 路口按十字形判断：x 在垂直带内 或 y 在水平带内 均视为在道路上（可正常穿行）
        const currentTile = map.getTileAt(this.x, this.y);
        // 已驶离路口：允许在下一个路口重新决策转弯
        if (currentTile && currentTile.type !== 'intersection') {
            this.turnDecided = false;
        }
        if (currentTile) {
            const road = map.getRoadBounds(currentTile);
            let onRoad = false;
            if (road) {
                if (currentTile.type === 'intersection') {
                    onRoad = (this.x >= road.x && this.x <= road.x + road.w) ||
                             (this.y >= road.y && this.y <= road.y + road.h);
                } else {
                    onRoad = this.x >= road.x && this.x <= road.x + road.w &&
                             this.y >= road.y && this.y <= road.y + road.h;
                }
            }
            if (!onRoad) {
                this.offRoad = true;
                this.offRoadTimer = 30;
                this.stopped = true;
                return;
            }
        }

        // 自适应车道居中：正常行驶时若横向偏离车道中心（如被撞偏），缓慢回正
        this.autoCenterLane(map, dt);

        // 移动
        const vel = this.dirToVelocity(this.direction);
        this.x += vel.vx * dt;
        this.y += vel.vy * dt;
    }

    /**
     * 在路口选择新方向（直行概率更高，转向时触发转弯动画）
     */
    chooseNewDirection(tile) {
        // 本路口只决策一次（驶离路口后重置）
        this.turnDecided = true;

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

        // 方向概率：直行 60%、左转 20%、右转 20%
        const roll = Math.random();
        let newDir;
        if (roll < 0.6) {
            newDir = options[0];  // 直行
        } else if (roll < 0.8) {
            newDir = options[1];  // 左转
        } else {
            newDir = options[2];  // 右转
        }
        if (newDir !== this.direction) {
            this.startTurn(newDir);
        }
    }

    /**
     * 开始转弯动画：减速并平滑旋转车头到目标方向
     */
    startTurn(targetDir) {
        this.isTurning = true;
        this.turnTargetDir = targetDir;
        this.speed = 25; // 转弯时低速行驶（画弧线），配合横向渐进对齐平滑切入目标车道
        // 转弯完成后 2 秒内不再触发方向决策，确保车驶离路口中心后再考虑下一次转向
        this.turnCooldown = 2.0;
    }

    /**
     * 转弯期间：横向渐进对齐到目标方向的车道中心线
     * （右行制：north/east 走右侧车道，south/west 走左侧车道）
     * 让转弯弧线平滑切入目标车道，转完时正好在车道中间（无瞬移）
     */
    alignTowardsLane(map, dt) {
        const tile = map.getTileAt(this.x, this.y);
        if (!tile) return;
        const laneOffset = LANE_WIDTH * 1.5;  // 车道中心距路中心的偏移
        const centerX = tile.x + TILE_SIZE / 2;
        const centerY = tile.y + TILE_SIZE / 2;
        const alignSpeed = 130; // px/s 横向对齐速度（转弯期间快速到位，避免转弯完成时瞬移）
        let targetX = null, targetY = null;
        switch (this.turnTargetDir) {
            case 'north': targetX = centerX + laneOffset; break;
            case 'south': targetX = centerX - laneOffset; break;
            case 'east':  targetY = centerY + laneOffset; break;
            case 'west':  targetY = centerY - laneOffset; break;
        }
        if (targetX !== null) {
            const d = targetX - this.x;
            if (Math.abs(d) < alignSpeed * dt) this.x = targetX;
            else this.x += Math.sign(d) * alignSpeed * dt;
        }
        if (targetY !== null) {
            const d = targetY - this.y;
            if (Math.abs(d) < alignSpeed * dt) this.y = targetY;
            else this.y += Math.sign(d) * alignSpeed * dt;
        }
    }

    /**
     * 转弯完成：横向对齐到目标方向的车道中心线（兜底，确保正好在车道中间行驶）
     */
    alignToLane(map) {
        const tile = map.getTileAt(this.x, this.y);
        if (!tile) return;
        const laneOffset = LANE_WIDTH * 1.5;  // 车道中心距路中心的偏移
        const centerX = tile.x + TILE_SIZE / 2;
        const centerY = tile.y + TILE_SIZE / 2;
        switch (this.direction) {
            case 'north': this.x = centerX + laneOffset; break;
            case 'south': this.x = centerX - laneOffset; break;
            case 'east':  this.y = centerY + laneOffset; break;
            case 'west':  this.y = centerY - laneOffset; break;
        }
    }

    /**
     * 自适应车道居中：正常行驶时若横向偏离当前行驶方向的车道中心
     * （如被玩家撞偏到对向车道、生成偏移等），缓慢自行回归车道中央，
     * 避免在被撞到逆向车道后继续逆向行驶
     */
    autoCenterLane(map, dt) {
        // 转弯、出车道时不调整（停止等红灯时也回正：停在车道中间更自然）
        if (this.isTurning || this.offRoad) return;
        const tile = map.getTileAt(this.x, this.y);
        if (!tile || tile.type === 'building') return;
        const laneOffset = LANE_WIDTH * 1.5;
        const centerX = tile.x + TILE_SIZE / 2;
        const centerY = tile.y + TILE_SIZE / 2;
        let targetX = null, targetY = null;
        switch (this.direction) {
            case 'north': targetX = centerX + laneOffset; break;
            case 'south': targetX = centerX - laneOffset; break;
            case 'east':  targetY = centerY + laneOffset; break;
            case 'west':  targetY = centerY - laneOffset; break;
        }
        // 拉回范围：覆盖对向车道（两车道中心距 = 2*laneOffset ≈ 90px），
        // 被撞到逆向车道也能回正；速度 80px/s 约 1.1s 完成 90px 回归（不突兀）
        const rate = 80; // px/s 回归速度
        const maxPull = laneOffset * 3;  // 约 135px：本车道 ± 对向车道范围内都拉回
        if (targetX !== null) {
            const d = targetX - this.x;
            if (Math.abs(d) > 2 && Math.abs(d) < maxPull) {
                if (Math.abs(d) < rate * dt) this.x = targetX;
                else this.x += Math.sign(d) * rate * dt;
            }
        }
        if (targetY !== null) {
            const d = targetY - this.y;
            if (Math.abs(d) > 2 && Math.abs(d) < maxPull) {
                if (Math.abs(d) < rate * dt) this.y = targetY;
                else this.y += Math.sign(d) * rate * dt;
            }
        }
    }

    /**
     * 计算红灯时应在的停止位置（停在"本方向"的停止线外半个车长，不越过停止线）
     * 本方向停止线：north 车从南来 -> 南侧停止线；south 车从北来 -> 北侧停止线；
     * east 车从西来 -> 西侧停止线；west 车从东来 -> 东侧停止线
     */
    getStopPosition(tile) {
        const stopLine = STOP_LINE_OFFSET;  // 停止线到格子边缘的距离（与渲染一致）
        const back = this.height / 2 + 4;
        switch (this.direction) {
            case 'north': return { x: this.x, y: tile.y + TILE_SIZE - stopLine + back };
            case 'south': return { x: this.x, y: tile.y + stopLine - back };
            case 'east':  return { x: tile.x + stopLine - back, y: this.y };
            case 'west':  return { x: tile.x + TILE_SIZE - stopLine + back, y: this.y };
            default:      return { x: this.x, y: this.y };
        }
    }

    /**
     * 判断车辆是否还未越过停止线（用车头与停止线比较，只允许在停止线外停车）
     */
    isBeforeStopLine(stopPos) {
        const back = this.height / 2 + 4;
        switch (this.direction) {
            case 'north': return this.y - this.height / 2 > stopPos.y - back;  // 车头在停止线外（未越过）
            case 'south': return this.y + this.height / 2 < stopPos.y + back;
            case 'east':  return this.x + this.height / 2 < stopPos.x + back;
            case 'west':  return this.x - this.height / 2 > stopPos.x - back;
            default: return false;
        }
    }

    /**
     * 获取前方最近的障碍车辆（任意方向，只要在本车前进路径的矩形带内）
     * 用于提前减速/停车避让，避免碰撞
     */
    getFrontVehicle(allAICars, player) {
        let nearest = null;
        let nearestDist = AI_VIEW_DIST;
        const dirVec = this.getDirVec();
        const pathHalfW = this.width / 2 + 10;  // 路径带半宽（车宽 + 余量）

        const checkCar = (car) => {
            if (car === this || car.alive === false) return;
            const dx = car.x - this.x;
            const dy = car.y - this.y;
            // 沿行驶方向的前方投影距离
            const proj = dx * dirVec.x + dy * dirVec.y;
            if (proj <= 0 || proj >= nearestDist) return;
            // 横向偏移（垂直于行驶方向）
            const perp = dx * dirVec.y - dy * dirVec.x;
            if (Math.abs(perp) > pathHalfW + car.width / 2) return;
            nearest = car;
            nearestDist = proj;
        };

        for (const car of allAICars) checkCar(car);
        if (player) checkCar(player);
        return nearest;
    }

    /**
     * 获取前方挡路的行人（AI 尽量避让行人：横穿/等灯/走向斑马线/倒地等所有挡路状态都让）
     * 与车辆避让共用"前进路径矩形带"判定
     * @param {Array} [pedestrians] - 行人列表（可选）
     * @returns {Pedestrian|null}
     */
    getFrontPedestrian(pedestrians) {
        if (!pedestrians) return null;
        let nearest = null;
        let nearestDist = AI_VIEW_DIST + 30;
        const dirVec = this.getDirVec();
        const pathHalfW = this.width / 2 + 12;  // 路径带略宽（给行人留余量）

        for (const p of pedestrians) {
            // 尽量避让：crossing 横穿/approach 走向斑马线/down 倒地/walk 散步都让；
            // flying 瞬态（正被撞飞，轨迹不可预测）与 waiting（在路边等灯未上路）不让——
            // 让 waiting 行人会过度避让，且长红灯时可能误触发 15s 非主动删除
            if (!p.alive || p.state === 'flying' || p.state === 'waiting') continue;
            const dx = p.x - this.x;
            const dy = p.y - this.y;
            const proj = dx * dirVec.x + dy * dirVec.y;
            if (proj <= 0 || proj >= nearestDist) continue;
            const perp = dx * dirVec.y - dy * dirVec.x;
            if (Math.abs(perp) > pathHalfW + p.width / 2) continue;
            nearest = p;
            nearestDist = proj;
        }
        return nearest;
    }

    /**
     * 获取当前行驶方向的单位向量
     */
    getDirVec() {
        switch (this.direction) {
            case 'north': return { x: 0, y: -1 };
            case 'south': return { x: 0, y: 1 };
            case 'east':  return { x: 1, y: 0 };
            case 'west':  return { x: -1, y: 0 };
            default:      return { x: 0, y: -1 };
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
        // 车身局部车头朝 -y；加 90° 使渲染车头指向物理行驶方向（heading）
        ctx.rotate(this.heading + Math.PI / 2);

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

        // 车轮（四轮统一：轮心 ±w，前后对齐、微微露出车身）
        ctx.fillStyle = '#222';
        ctx.fillRect(-w - 1.5, -h + 3, 3, 6);
        ctx.fillRect(w - 1.5, -h + 3, 3, 6);
        ctx.fillRect(-w - 1.5, h - 9, 3, 6);
        ctx.fillRect(w - 1.5, h - 9, 3, 6);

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
     * @param {Array} [pedestrians] - 行人列表（可选，用于 AI 主动让行人）
     */
    update(dt, trafficLightSystem, map, player, pedestrians) {
        // 生成新AI车辆
        this.spawnTimer += dt;
        if (this.spawnTimer >= AI_SPAWN_INTERVAL && this.cars.length < MAX_AI_CARS) {
            this.spawnCar(map);
            this.spawnTimer = 0;
        }

        // 更新所有AI车辆
        for (const car of this.cars) {
            car.update(dt, trafficLightSystem, this.cars, map, player, pedestrians);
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