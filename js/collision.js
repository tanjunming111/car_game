// ============================================================
// 碰撞检测系统
// ============================================================
class CollisionSystem {
    constructor() {
    }

    /**
     * 检查玩家车辆与地图的碰撞（建筑、人行道、草地等）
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

        let collided = false;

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
                            collided = true;
                        }
                    }
                }
            }
        }

        // 可行驶区域约束：允许驶入人行道，越界时挡停（位置贴边 + 速度清零），不弹回道路
        this.constrainToRoad(player, map);

        return collided;
    }

    /**
     * 可行驶区域约束（含人行道带 0-22）：
     * - 玩家中心允许开到人行道上（含人行道区域）
     * - 道路格子：禁止越过格子边缘（路缘挡停），只允许从道路开进停车场（公园/球场不可进入）
     * - 垂直路约束X、水平路约束Y、路口全格可行驶
     */
    constrainToRoad(player, map) {
        const col = Math.floor(player.x / TILE_SIZE);
        const row = Math.floor(player.y / TILE_SIZE);
        const tile = map.getTile(col, row);
        if (!tile || tile.type === 'building') return;

        // 可行驶范围：整个人行道+路肩+车道（格子边缘 0 到 TILE_SIZE）
        const halfW = player.width / 2 - 3;
        const halfH = player.height / 2 - 3;

        // 玩家从道路越界方向上的相邻格子是否可驶入（仅停车场和路口；公园/球场不可进入）
        const driveable = (t) => t && (t.type === 'parking' || t.type === 'intersection');

        let corrected = false;

        if (tile.type === 'road_v') {
            const minX = tile.x + halfW;
            const maxX = tile.x + TILE_SIZE - halfW;
            let nx = player.x;
            if (nx < minX) {
                // 向左越界：仅当左侧是可驶入格子（垂直路左右邻格是设施）才放行
                if (!driveable(map.getTile(col - 1, row))) nx = minX;
            } else if (nx > maxX) {
                if (!driveable(map.getTile(col + 1, row))) nx = maxX;
            }
            if (nx !== player.x) { player.x = nx; corrected = true; }
        } else if (tile.type === 'road_h') {
            const minY = tile.y + halfH;
            const maxY = tile.y + TILE_SIZE - halfH;
            let ny = player.y;
            if (ny < minY) {
                // 向上越界：仅当上方是可驶入格子（水平路上下邻格是设施）才放行
                if (!driveable(map.getTile(col, row - 1))) ny = minY;
            } else if (ny > maxY) {
                if (!driveable(map.getTile(col, row + 1))) ny = maxY;
            }
            if (ny !== player.y) { player.y = ny; corrected = true; }
        }
        // intersection：路口内全格可行驶，不约束

        // 挡停：位置被修正说明撞上了路缘，清空速度（不允许继续前进）
        if (corrected) {
            player.speed = 0;
            player.targetSpeed = 0;
        }
    }

    /**
     * 检查任意车辆与建筑格子的碰撞（贴墙分离 + 挡停，保证零重叠）
     * 供 AI 车使用；玩家走 checkMapCollision
     * @param {Object} car - 车辆对象，需有 x/y/width/height/speed
     * @param {CityMap} map - 城市地图
     * @returns {boolean} 是否发生碰撞
     */
    checkCarBuildingCollision(car, map) {
        const bounds = {
            x: car.x - car.width / 2,
            y: car.y - car.height / 2,
            w: car.width,
            h: car.height
        };
        const margin = 2;
        const carRect = {
            x: bounds.x + margin,
            y: bounds.y + margin,
            w: bounds.w - margin * 2,
            h: bounds.h - margin * 2
        };

        const col = Math.floor(car.x / TILE_SIZE);
        const row = Math.floor(car.y / TILE_SIZE);

        for (let dr = -1; dr <= 1; dr++) {
            for (let dc = -1; dc <= 1; dc++) {
                const tile = map.getTile(col + dc, row + dr);
                if (!tile || tile.type !== 'building') continue;

                const building = map.buildings.find(b => b.row === tile.row && b.col === tile.col);
                if (!building) continue;

                const buildingRect = {
                    x: building.x,
                    y: building.y,
                    w: building.w,
                    h: building.h
                };

                if (rectCollide(carRect, buildingRect)) {
                    this.resolveCollision(car, carRect, buildingRect);
                    car.speed = 0;
                    if (car.stopped !== undefined) {
                        car.stopped = true;
                        car.stopTimer = 1.0;
                    }
                    return true;
                }
            }
        }
        return false;
    }

    /**
     * 检查玩家车辆与AI车辆的碰撞（旋转矩形 OBB 精确检测，分离后严格零重叠）
     * 用 SAT（分离轴定理）代替旋转外接 AABB：
     * - 碰撞体与车身大小完全相同（hw/hh = width/2, height/2，无 margin），车斜着也不会有"没碰到也碰撞"
     * - 顶车推动先执行（推回产生的重叠由随后的分离一并处理）；分离沿最小穿透轴各半 + 余量，
     *   最多两轮分离，保证分离后 obbOverlap 严格为 null（零重叠）
     * @param {PlayerCar} player - 玩家车辆
     * @param {Array} aiCars - AI车辆列表
     * @param {number} dt - 帧时间差（用于顶车推动）
     * @returns {boolean} 是否发生碰撞
     */
    checkAICollision(player, aiCars, dt = 1 / 60) {
        // 玩家旋转矩形（与渲染 rotate(heading+PI/2) 一致；与车身同尺寸）
        const playerRect = () => ({
            x: player.x, y: player.y,
            hw: player.width / 2,
            hh: player.height / 2,
            angle: player.heading + Math.PI / 2
        });

        for (const aiCar of aiCars) {
            if (!aiCar.alive) continue;

            // AI 旋转矩形（转弯期间 heading 旋转，同样精确；与车身同尺寸）
            const aiRect = () => ({
                x: aiCar.x, y: aiCar.y,
                hw: aiCar.width / 2,
                hh: aiCar.height / 2,
                angle: aiCar.heading + Math.PI / 2
            });

            if (!obbOverlap(playerRect(), aiRect())) continue;

            // 顶车效果先执行：玩家顶住 AI 车时，AI 车沿玩家行驶方向被轻微推动（约 18px/s）
            // 推回产生的重叠会在下面的分离中一并处理，不会残留
            const pushDir = player.speed >= 0 ? 1 : -1;
            aiCar.x += Math.cos(player.heading) * pushDir * 18 * dt;
            aiCar.y += Math.sin(player.heading) * pushDir * 18 * dt;

            // 分离：沿最小穿透轴两车各半 + 1px 余量；最多两轮，保证严格零重叠
            for (let k = 0; k < 2; k++) {
                const m = obbOverlap(playerRect(), aiRect());
                if (!m) break;
                const depth = m.depth + 1;
                const dir = (player.x * m.axis.x + player.y * m.axis.y) <
                            (aiCar.x * m.axis.x + aiCar.y * m.axis.y) ? -1 : 1;
                player.x += m.axis.x * dir * depth / 2;
                player.y += m.axis.y * dir * depth / 2;
                aiCar.x -= m.axis.x * dir * depth / 2;
                aiCar.y -= m.axis.y * dir * depth / 2;
            }

            // 碰撞后两车都停止
            player.speed = 0;
            player.targetSpeed = 0;
            aiCar.speed = 0;
            aiCar.stopped = true;
            aiCar.stopTimer = 1.0;
            return true;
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
     * 检查AI车辆之间的碰撞（矩形检测 + 推开，避免路口交叉穿模）
     */
    checkAIAICollision(aiCars) {
        for (let i = 0; i < aiCars.length; i++) {
            for (let j = i + 1; j < aiCars.length; j++) {
                const a = aiCars[i];
                const b = aiCars[j];
                if (!a.alive || !b.alive) continue;

                const ar = {
                    x: a.x - a.width / 2, y: a.y - a.height / 2,
                    w: a.width, h: a.height
                };
                const br = {
                    x: b.x - b.width / 2, y: b.y - b.height / 2,
                    w: b.width, h: b.height
                };

                if (!rectCollide(ar, br)) continue;

                // 沿重叠最小的方向把两车推开
                const overlapX = Math.min(
                    ar.x + ar.w - br.x,
                    br.x + br.w - ar.x
                );
                const overlapY = Math.min(
                    ar.y + ar.h - br.y,
                    br.y + br.h - ar.y
                );

                if (overlapX < overlapY) {
                    const push = overlapX / 2;
                    if (ar.x < br.x) { a.x -= push; b.x += push; }
                    else { a.x += push; b.x -= push; }
                } else {
                    const push = overlapY / 2;
                    if (ar.y < br.y) { a.y -= push; b.y += push; }
                    else { a.y += push; b.y -= push; }
                }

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