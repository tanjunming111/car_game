// ============================================================
// 碰撞检测系统
// ============================================================
class CollisionSystem {
    constructor() {
        // 碰撞结果回调
        this.onCollision = null;
    }

    /**
     * 检查玩家车辆与地图的碰撞（建筑、人行道等）
     * @param {PlayerCar} player - 玩家车辆
     * @param {CityMap} map - 城市地图
     * @returns {boolean} 是否发生碰撞
     */
    checkMapCollision(player, map) {
        const bounds = player.getBounds();
        // 给碰撞盒缩小一点，让驾驶更宽容
        const margin = 3;
        const carRect = {
            x: bounds.x + margin,
            y: bounds.y + margin,
            w: bounds.w - margin * 2,
            h: bounds.h - margin * 2
        };

        // 检查玩家所在的格子及周围格子
        const col = Math.floor(player.x / TILE_SIZE);
        const row = Math.floor(player.y / TILE_SIZE);

        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                const tile = map.getTile(col + dc, row + dr);
                if (!tile) continue;

                if (tile.type === 'building') {
                    // 检查与建筑格子的碰撞（建筑本身有边距）
                    const building = map.buildings.find(b => b.row === tile.row && b.col === tile.col);
                    if (building) {
                        const buildingRect = {
                            x: building.x,
                            y: building.y,
                            w: building.w,
                            h: building.h
                        };
                        if (rectCollide(carRect, buildingRect)) {
                            this.resolveCollision(player, carRect, buildingRect);
                            return true;
                        }
                    }
                }
            }
        }
        return false;
    }

    /**
     * 检查玩家车辆与AI车辆的碰撞
     * @param {PlayerCar} player - 玩家车辆
     * @param {Array} aiCars - AI车辆列表
     * @returns {boolean} 是否发生碰撞
     */
    checkAICollision(player, aiCars) {
        const playerBounds = player.getBounds();
        const margin = 2;
        const playerRect = {
            x: playerBounds.x + margin,
            y: playerBounds.y + margin,
            w: playerBounds.w - margin * 2,
            h: playerBounds.h - margin * 2
        };

        for (const aiCar of aiCars) {
            if (!aiCar.alive) continue;

            const aiBounds = {
                x: aiCar.x - aiCar.width / 2,
                y: aiCar.y - aiCar.height / 2,
                w: aiCar.width,
                h: aiCar.height
            };
            const aiRect = {
                x: aiBounds.x + margin,
                y: aiBounds.y + margin,
                w: aiBounds.w - margin * 2,
                h: aiBounds.h - margin * 2
            };

            if (rectCollide(playerRect, aiRect)) {
                // 碰撞后两车都停止
                player.speed = 0;
                player.targetSpeed = 0;
                aiCar.speed = 0;
                aiCar.stopped = true;
                aiCar.stopTimer = 1.0;
                return true;
            }
        }
        return false;
    }

    /**
     * 碰撞后把玩家推出去
     */
    resolveCollision(player, carRect, obstacleRect) {
        // 计算重叠量
        const overlapX = Math.min(
            carRect.x + carRect.w - obstacleRect.x,
            obstacleRect.x + obstacleRect.w - carRect.x
        );
        const overlapY = Math.min(
            carRect.y + carRect.h - obstacleRect.y,
            obstacleRect.y + obstacleRect.h - carRect.y
        );

        // 沿重叠较小的方向推开
        if (overlapX < overlapY) {
            if (carRect.x < obstacleRect.x) {
                player.x = obstacleRect.x - player.width / 2 - 2;
            } else {
                player.x = obstacleRect.x + obstacleRect.w + player.width / 2 + 2;
            }
        } else {
            if (carRect.y < obstacleRect.y) {
                player.y = obstacleRect.y - player.height / 2 - 2;
            } else {
                player.y = obstacleRect.y + obstacleRect.h + player.height / 2 + 2;
            }
        }

        // 停止车辆
        player.speed = 0;
        player.targetSpeed = 0;
    }

    /**
     * 检查AI车辆之间的碰撞
     */
    checkAIAICollision(aiCars) {
        for (let i = 0; i < aiCars.length; i++) {
            for (let j = i + 1; j < aiCars.length; j++) {
                const a = aiCars[i];
                const b = aiCars[j];
                if (!a.alive || !b.alive) continue;

                const dist = distance(a.x, a.y, b.x, b.y);
                if (dist < CAR_WIDTH) {
                    a.speed = 0;
                    b.speed = 0;
                    a.stopped = true;
                    b.stopped = true;
                    a.stopTimer = 0.5;
                    b.stopTimer = 0.5;
                }
            }
        }
    }
}