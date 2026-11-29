// ============================================================
// 城市地图 - 生成和管理城市街区、道路、建筑
// ============================================================
class CityMap {
    constructor() {
        this.tiles = [];            // 所有格子的数组
        this.buildings = [];        // 建筑数据
        this.trees = [];            // 树木数据
        this.generateMap();
    }

    /**
     * 生成整个地图（11x11网格）
     * 偶数行/列 = 道路，奇数行/列 = 建筑
     */
    generateMap() {
        for (let row = 0; row < GRID_ROWS; row++) {
            for (let col = 0; col < GRID_COLS; col++) {
                const isRoadRow = row % 2 === 0;
                const isRoadCol = col % 2 === 0;

                let type;
                if (isRoadRow && isRoadCol) type = 'intersection';
                else if (isRoadRow) type = 'road_h';   // 水平道路
                else if (isRoadCol) type = 'road_v';   // 垂直道路
                else type = 'building';

                const tile = {
                    type,
                    row,
                    col,
                    x: col * TILE_SIZE,
                    y: row * TILE_SIZE
                };
                this.tiles.push(tile);

                if (type === 'building') {
                    this.buildings.push(this.generateBuilding(row, col));
                }
            }
        }
        // 生成树木
        this.generateTrees();
    }

    /**
     * 生成建筑（带类型分配）
     * 为每个建筑随机分配类型和变体，使城市建筑多样化
     */
    generateBuilding(row, col) {
        // 建筑在格子内的尺寸（留出边距作为人行道/绿地）
        const margin = 14;
        const w = TILE_SIZE - margin * 2;
        const h = TILE_SIZE - margin * 2;
        const bx = col * TILE_SIZE + margin;
        const by = row * TILE_SIZE + margin;

        // 随机选择建筑类型（8种均匀分布）
        const bldType = ALL_BUILDING_TYPES[randomInt(0, ALL_BUILDING_TYPES.length - 1)];

        // 随机选择变体（每种类型有3个变体）
        const bldVariant = randomInt(0, 2);

        // 创建基础建筑对象
        const building = {
            x: bx, y: by, w, h,
            row, col
        };

        // 使用 BuildingRenderer 初始化类型特定的渲染数据
        BuildingRenderer.initBuildingData(building, bldType, bldVariant);

        return building;
    }

    /**
     * 生成树木（沿道路种植）
     */
    generateTrees() {
        // 在道路两侧的非路口位置种树
        for (let row = 0; row < GRID_ROWS; row++) {
            for (let col = 0; col < GRID_COLS; col++) {
                const isRoadRow = row % 2 === 0;
                const isRoadCol = col % 2 === 0;
                const isIntersection = isRoadRow && isRoadCol;

                if (!isIntersection && (isRoadRow || isRoadCol)) {
                    // 在道路格子的两侧种树
                    const tileX = col * TILE_SIZE;
                    const tileY = row * TILE_SIZE;

                    if (isRoadRow) {
                        // 水平道路：上下两侧种树
                        this.trees.push({
                            x: tileX + randomFloat(30, TILE_SIZE - 30),
                            y: tileY + ROAD_OFFSET / 2,
                            size: randomFloat(8, 14)
                        });
                        this.trees.push({
                            x: tileX + randomFloat(30, TILE_SIZE - 30),
                            y: tileY + TILE_SIZE - ROAD_OFFSET / 2,
                            size: randomFloat(8, 14)
                        });
                    } else {
                        // 垂直道路：左右两侧种树
                        this.trees.push({
                            x: tileX + ROAD_OFFSET / 2,
                            y: tileY + randomFloat(30, TILE_SIZE - 30),
                            size: randomFloat(8, 14)
                        });
                        this.trees.push({
                            x: tileX + TILE_SIZE - ROAD_OFFSET / 2,
                            y: tileY + randomFloat(30, TILE_SIZE - 30),
                            size: randomFloat(8, 14)
                        });
                    }
                }
            }
        }
    }

    /**
     * 获取指定网格位置的格子
     */
    getTile(col, row) {
        if (col < 0 || col >= GRID_COLS || row < 0 || row >= GRID_ROWS) return null;
        return this.tiles[row * GRID_COLS + col];
    }

    /**
     * 根据世界坐标获取格子
     */
    getTileAt(worldX, worldY) {
        const col = Math.floor(worldX / TILE_SIZE);
        const row = Math.floor(worldY / TILE_SIZE);
        return this.getTile(col, row);
    }

    // ============== 渲染方法 ==============

    /**
     * 渲染整个地图
     */
    render(ctx, camera) {
        // 先渲染草地背景
        this.renderGrassBackground(ctx, camera);

        // 渲染建筑
        for (const building of this.buildings) {
            if (!camera.isRectVisible(building.x, building.y, building.w, building.h)) continue;
            this.renderBuilding(ctx, building, camera);
        }

        // 渲染道路
        for (const tile of this.tiles) {
            if (tile.type === 'building') continue;
            if (!camera.isRectVisible(tile.x, tile.y, TILE_SIZE, TILE_SIZE)) continue;

            switch (tile.type) {
                case 'road_h':
                    this.renderHorizontalRoad(ctx, tile, camera);
                    break;
                case 'road_v':
                    this.renderVerticalRoad(ctx, tile, camera);
                    break;
                case 'intersection':
                    this.renderIntersection(ctx, tile, camera);
                    break;
            }
        }

        // 渲染树木（在道路之上）
        for (const tree of this.trees) {
            if (!camera.isVisible(tree.x, tree.y, 30)) continue;
            this.renderTree(ctx, tree, camera);
        }
    }

    /**
     * 渲染草地背景
     */
    renderGrassBackground(ctx, camera) {
        // 只渲染可见区域的草地
        const startCol = Math.max(0, Math.floor(camera.x / TILE_SIZE));
        const endCol = Math.min(GRID_COLS - 1, Math.ceil((camera.x + camera.canvas.width) / TILE_SIZE));
        const startRow = Math.max(0, Math.floor(camera.y / TILE_SIZE));
        const endRow = Math.min(GRID_ROWS - 1, Math.ceil((camera.y + camera.canvas.height) / TILE_SIZE));

        for (let row = startRow; row <= endRow; row++) {
            for (let col = startCol; col <= endCol; col++) {
                const tile = this.getTile(col, row);
                if (!tile) continue;

                const screenPos = camera.worldToScreen(tile.x, tile.y);

                // 建筑格子画草地，道路格子画灰色
                if (tile.type === 'building') {
                    // 草地纹理：交替深浅
                    const isDark = (row + col) % 2 === 0;
                    ctx.fillStyle = isDark ? COLORS.grass : COLORS.grassDark;
                    ctx.fillRect(screenPos.x, screenPos.y, TILE_SIZE, TILE_SIZE);
                } else {
                    ctx.fillStyle = COLORS.asphalt;
                    ctx.fillRect(screenPos.x, screenPos.y, TILE_SIZE, TILE_SIZE);
                }
            }
        }
    }

    /**
     * 渲染建筑（委托给 BuildingRenderer 按类型绘制）
     */
    renderBuilding(ctx, building, camera) {
        const sp = camera.worldToScreen(building.x, building.y);
        BuildingRenderer.render(ctx, building, sp);
    }

    /**
     * 渲染水平道路
     * 从上到下：人行道、西行车道（2条）、东行车道（2条）、人行道
     */
    renderHorizontalRoad(ctx, tile, camera) {
        const sp = camera.worldToScreen(tile.x, tile.y);

        // 道路已经画了灰色背景，现在画人行道
        const topSidewalk = sp.y + ROAD_OFFSET;
        const bottomSidewalk = sp.y + TILE_SIZE - ROAD_OFFSET;

        // 人行道
        ctx.fillStyle = COLORS.sidewalk;
        ctx.fillRect(sp.x, topSidewalk, TILE_SIZE, SIDEWALK_WIDTH);
        ctx.fillRect(sp.x, bottomSidewalk, TILE_SIZE, SIDEWALK_WIDTH);

        // 人行道边缘线
        ctx.fillStyle = COLORS.sidewalkEdge;
        ctx.fillRect(sp.x, topSidewalk + SIDEWALK_WIDTH, TILE_SIZE, 1);
        ctx.fillRect(sp.x, bottomSidewalk - 1, TILE_SIZE, 1);

        // 车道分隔线（虚线，中间分隔双向）
        const roadCenter = sp.y + ROAD_OFFSET + SIDEWALK_WIDTH + ROAD_WIDTH / 2;
        ctx.strokeStyle = COLORS.roadLine;
        ctx.lineWidth = 1;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.moveTo(sp.x, roadCenter);
        ctx.lineTo(sp.x + TILE_SIZE, roadCenter);
        ctx.stroke();
        ctx.setLineDash([]);

        // 车道内虚线（分隔同向车道）
        const lane1Top = sp.y + ROAD_OFFSET + SIDEWALK_WIDTH + LANE_WIDTH;
        const lane3Top = sp.y + ROAD_OFFSET + SIDEWALK_WIDTH + LANE_WIDTH * 3;
        ctx.strokeStyle = COLORS.roadLine;
        ctx.lineWidth = 1;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.moveTo(sp.x, lane1Top);
        ctx.lineTo(sp.x + TILE_SIZE, lane1Top);
        ctx.moveTo(sp.x, lane3Top);
        ctx.lineTo(sp.x + TILE_SIZE, lane3Top);
        ctx.stroke();
        ctx.setLineDash([]);

        // 道路边缘实线
        const roadTop = sp.y + ROAD_OFFSET + SIDEWALK_WIDTH;
        const roadBottom = sp.y + ROAD_OFFSET + SIDEWALK_WIDTH + ROAD_WIDTH;
        ctx.strokeStyle = COLORS.roadEdge;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(sp.x, roadTop);
        ctx.lineTo(sp.x + TILE_SIZE, roadTop);
        ctx.moveTo(sp.x, roadBottom);
        ctx.lineTo(sp.x + TILE_SIZE, roadBottom);
        ctx.stroke();
    }

    /**
     * 渲染垂直道路
     * 从左到右：人行道、南行车道（2条）、北行车道（2条）、人行道
     */
    renderVerticalRoad(ctx, tile, camera) {
        const sp = camera.worldToScreen(tile.x, tile.y);

        // 人行道
        const leftSidewalk = sp.x + ROAD_OFFSET;
        const rightSidewalk = sp.x + TILE_SIZE - ROAD_OFFSET;

        ctx.fillStyle = COLORS.sidewalk;
        ctx.fillRect(leftSidewalk, sp.y, SIDEWALK_WIDTH, TILE_SIZE);
        ctx.fillRect(rightSidewalk, sp.y, SIDEWALK_WIDTH, TILE_SIZE);

        // 人行道边缘线
        ctx.fillStyle = COLORS.sidewalkEdge;
        ctx.fillRect(leftSidewalk + SIDEWALK_WIDTH, sp.y, 1, TILE_SIZE);
        ctx.fillRect(rightSidewalk - 1, sp.y, 1, TILE_SIZE);

        // 车道分隔线（虚线，中间分隔双向）
        const roadCenter = sp.x + ROAD_OFFSET + SIDEWALK_WIDTH + ROAD_WIDTH / 2;
        ctx.strokeStyle = COLORS.roadLine;
        ctx.lineWidth = 1;
        ctx.setLineDash([12, 10]);
        ctx.beginPath();
        ctx.moveTo(roadCenter, sp.y);
        ctx.lineTo(roadCenter, sp.y + TILE_SIZE);
        ctx.stroke();
        ctx.setLineDash([]);

        // 车道内虚线
        const lane1Left = sp.x + ROAD_OFFSET + SIDEWALK_WIDTH + LANE_WIDTH;
        const lane3Left = sp.x + ROAD_OFFSET + SIDEWALK_WIDTH + LANE_WIDTH * 3;
        ctx.strokeStyle = COLORS.roadLine;
        ctx.lineWidth = 1;
        ctx.setLineDash([6, 8]);
        ctx.beginPath();
        ctx.moveTo(lane1Left, sp.y);
        ctx.lineTo(lane1Left, sp.y + TILE_SIZE);
        ctx.moveTo(lane3Left, sp.y);
        ctx.lineTo(lane3Left, sp.y + TILE_SIZE);
        ctx.stroke();
        ctx.setLineDash([]);

        // 道路边缘实线
        const roadLeft = sp.x + ROAD_OFFSET + SIDEWALK_WIDTH;
        const roadRight = sp.x + ROAD_OFFSET + SIDEWALK_WIDTH + ROAD_WIDTH;
        ctx.strokeStyle = COLORS.roadEdge;
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(roadLeft, sp.y);
        ctx.lineTo(roadLeft, sp.y + TILE_SIZE);
        ctx.moveTo(roadRight, sp.y);
        ctx.lineTo(roadRight, sp.y + TILE_SIZE);
        ctx.stroke();
    }

    /**
     * 渲染十字路口
     * 四边各有：停止线（实线）+ 斑马线，斑马线缩短避免角落交叉
     */
    renderIntersection(ctx, tile, camera) {
        const sp = camera.worldToScreen(tile.x, tile.y);

        // 路口地面（灰色沥青）
        ctx.fillStyle = COLORS.asphalt;
        ctx.fillRect(sp.x, sp.y, TILE_SIZE, TILE_SIZE);

        // 道路边缘位置（相对于 tile 局部坐标）
        const roadLeft = ROAD_OFFSET + SIDEWALK_WIDTH;                              // 40
        const roadRight = TILE_SIZE - ROAD_OFFSET - SIDEWALK_WIDTH;                 // 160
        const roadTop = ROAD_OFFSET + SIDEWALK_WIDTH;                               // 40
        const roadBottom = TILE_SIZE - ROAD_OFFSET - SIDEWALK_WIDTH;                // 160

        // 斑马线设置
        const crosswalkW = 4;       // 每条斑马线的宽度
        const crosswalkGap = 4;     // 斑马线间距
        const crosswalkLen = 20;    // 斑马线长度（缩短，避免四角交叉）
        const stopLineW = 3;        // 停止线宽度

        // ---- 上边（北向）：停止线 + 斑马线 ----
        // 停止线：在道路边缘，横跨整个道路宽度
        ctx.fillStyle = COLORS.roadLine;
        ctx.fillRect(sp.x + roadLeft, sp.y + roadTop, roadRight - roadLeft, stopLineW);
        // 斑马线：从停止线内侧向路口中心延伸，水平范围缩短避免与左右斑马线交叉
        ctx.fillStyle = COLORS.crosswalk;
        for (let i = roadLeft + crosswalkLen; i < roadRight - crosswalkLen; i += crosswalkW + crosswalkGap) {
            ctx.fillRect(sp.x + i, sp.y + roadTop + stopLineW + 2, crosswalkW, crosswalkLen);
        }

        // ---- 下边（南向） ----
        ctx.fillStyle = COLORS.roadLine;
        ctx.fillRect(sp.x + roadLeft, sp.y + roadBottom - stopLineW, roadRight - roadLeft, stopLineW);
        ctx.fillStyle = COLORS.crosswalk;
        for (let i = roadLeft + crosswalkLen; i < roadRight - crosswalkLen; i += crosswalkW + crosswalkGap) {
            ctx.fillRect(sp.x + i, sp.y + roadBottom - stopLineW - 2 - crosswalkLen, crosswalkW, crosswalkLen);
        }

        // ---- 左边（西向） ----
        ctx.fillStyle = COLORS.roadLine;
        ctx.fillRect(sp.x + roadLeft, sp.y + roadTop, stopLineW, roadBottom - roadTop);
        ctx.fillStyle = COLORS.crosswalk;
        for (let i = roadTop + crosswalkLen; i < roadBottom - crosswalkLen; i += crosswalkW + crosswalkGap) {
            ctx.fillRect(sp.x + roadLeft + stopLineW + 2, sp.y + i, crosswalkLen, crosswalkW);
        }

        // ---- 右边（东向） ----
        ctx.fillStyle = COLORS.roadLine;
        ctx.fillRect(sp.x + roadRight - stopLineW, sp.y + roadTop, stopLineW, roadBottom - roadTop);
        ctx.fillStyle = COLORS.crosswalk;
        for (let i = roadTop + crosswalkLen; i < roadBottom - crosswalkLen; i += crosswalkW + crosswalkGap) {
            ctx.fillRect(sp.x + roadRight - stopLineW - 2 - crosswalkLen, sp.y + i, crosswalkLen, crosswalkW);
        }

        // 人行道转角
        ctx.fillStyle = COLORS.sidewalk;
        ctx.fillRect(sp.x, sp.y + roadTop - 4, roadLeft, 8);
        ctx.fillRect(sp.x + roadRight, sp.y + roadTop - 4, roadLeft, 8);
        ctx.fillRect(sp.x + roadTop - 4, sp.y, 8, roadTop);
        ctx.fillRect(sp.x + roadTop - 4, sp.y + roadBottom, 8, roadTop);
    }

    /**
     * 渲染树木
     */
    renderTree(ctx, tree, camera) {
        const sp = camera.worldToScreen(tree.x, tree.y);
        const size = tree.size;

        // 树冠（圆形）
        ctx.fillStyle = COLORS.treeCrownLight;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, size, 0, Math.PI * 2);
        ctx.fill();

        // 树冠阴影（下半部分深色）
        ctx.fillStyle = COLORS.treeCrown;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y + size * 0.2, size * 0.85, 0, Math.PI);
        ctx.fill();

        // 树干
        ctx.fillStyle = COLORS.treeTrunk;
        ctx.fillRect(sp.x - 1.5, sp.y + size * 0.3, 3, size * 0.5);
    }

    /**
     * 获取道路区域的世界坐标范围（用于碰撞检测）
     * 返回道路的矩形区域
     */
    getRoadBounds(tile) {
        if (!tile || tile.type === 'building') return null;

        const roadLeft = tile.x + ROAD_OFFSET + SIDEWALK_WIDTH;
        const roadRight = tile.x + TILE_SIZE - ROAD_OFFSET - SIDEWALK_WIDTH;
        const roadTop = tile.y + ROAD_OFFSET + SIDEWALK_WIDTH;
        const roadBottom = tile.y + TILE_SIZE - ROAD_OFFSET - SIDEWALK_WIDTH;

        if (tile.type === 'road_v') {
            // 垂直道路：道路在整个垂直方向，但水平方向受限
            return {
                x: roadLeft,
                y: tile.y,
                w: roadRight - roadLeft,
                h: TILE_SIZE
            };
        } else if (tile.type === 'road_h') {
            // 水平道路：道路在整个水平方向，但垂直方向受限
            return {
                x: tile.x,
                y: roadTop,
                w: TILE_SIZE,
                h: roadBottom - roadTop
            };
        } else if (tile.type === 'intersection') {
            // 十字路口：整个区域都是道路
            return {
                x: roadLeft,
                y: roadTop,
                w: roadRight - roadLeft,
                h: roadBottom - roadTop
            };
        }
        return null;
    }

    /**
     * 获取建筑区域的边界
     */
    getBuildingBounds(tile) {
        if (!tile || tile.type !== 'building') return null;
        return { x: tile.x, y: tile.y, w: TILE_SIZE, h: TILE_SIZE };
    }
}