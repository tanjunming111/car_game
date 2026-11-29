// ============================================================
// 城市地图 - 生成和管理城市街区、道路、建筑
// ============================================================

/**
 * 点到线段的最短距离（公园树避让小路用）
 */
function distToSegment(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    const len2 = dx * dx + dy * dy;
    let t = len2 > 0 ? ((px - x1) * dx + (py - y1) * dy) / len2 : 0;
    t = Math.max(0, Math.min(1, t));
    const cx = x1 + t * dx;
    const cy = y1 + t * dy;
    return Math.hypot(px - cx, py - cy);
}

/**
 * 确定性伪随机数（基于格子坐标，保证每帧渲染结果一致、海浪不闪烁）
 * @returns 0~1 的伪随机数
 */
function hash2(a, b) {
    const h = (a * 374761393 + b * 668265263) | 0;
    return (h >>> 0) / 4294967295;
}

/**
 * 圆角弧线段逼近（整体环形沙滩带外边界用）
 * 世界坐标圆弧 → 用直线段逼近：线段在世界→屏幕（平移+旋转+缩放）变换下投影仍为直线，
 * 任意视角下都正确；r=120 的 90° 弧分 16 段，弦高误差 <0.2px（zoom=5 时屏幕误差 <1px），视觉光滑
 * @param ctx canvas 上下文
 * @param s 世界坐标→屏幕坐标函数（camera.worldToScreen）
 * @param cx,cy 圆心（世界坐标）
 * @param r 半径
 * @param a0 起始角度（弧度，0=右，逆时针正）
 * @param a1 结束角度（顺时针方向递增，与外边界顺时针一致）
 * @param seg 段数（90° 分 16 段）
 */
function beachArcSegments(ctx, s, cx, cy, r, a0, a1, seg) {
    seg = seg || 16;
    for (let i = 1; i <= seg; i++) {
        const a = a0 + (a1 - a0) * i / seg;
        const p = s(cx + r * Math.cos(a), cy + r * Math.sin(a));
        ctx.lineTo(p.x, p.y);
    }
}

/**
 * 沙滩家具：遮阳伞 + 沙滩椅配套单元（椅在伞正下方），且单元不能离大海太近
 * 大海方向决定家具可放置范围（朝大海一侧留出安全边距）
 */
function drawBeachFurniture(ctx, x, y, col, row) {
    // 家具单元中心可放置范围（伞面宽约 26；椅在伞柄左/右侧 ±24、椅宽 22，需保证不超格）
    // 大海方向偏移加大（70/90），避开 BEACH_CORNER_R=120 圆角外的海洋缺口（圆弧伸入角格 120px）
    let xA = 35, xB = TILE_SIZE - 35;
    let yA = 24, yB = TILE_SIZE - 52;
    if (col < 0) xA = 70;                       // 大海在左：单元偏右
    if (col >= GRID_COLS) xB = TILE_SIZE - 70;  // 大海在右：单元偏左
    if (row < 0) yA = 76;                       // 大海在上：单元偏下
    if (row >= GRID_ROWS) yB = TILE_SIZE - 90;  // 大海在下：单元偏上

    const count = Math.floor(hash2(col * 5 + 3, row) * 3);   // 每个沙滩格 0~2 个单元
    for (let i = 0; i < count; i++) {
        const px = x + xA + hash2(col + i * 13, row + 3) * (xB - xA);
        const py = y + yA + hash2(col + i * 7, row + 19) * (yB - yA);
        // 配套单元：遮阳伞在上，沙滩椅放在伞柄左侧或右侧（随机，不放伞下方）
        const colors = ['#E74C3C', '#2980B9', '#F39C12', '#27AE60'];
        const c = colors[Math.floor(hash2(col + i * 17, row + 31) * colors.length)];
        // 伞杆
        ctx.strokeStyle = '#8a5a2b';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(px, py);
        ctx.lineTo(px, py - 16);
        ctx.stroke();
        // 伞面（半圆）
        ctx.fillStyle = c;
        ctx.beginPath();
        ctx.arc(px, py - 16, 13, Math.PI, 0);
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.45)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(px, py - 29);
        ctx.lineTo(px, py - 16);
        ctx.stroke();
        // 沙滩椅（伞柄左侧或右侧，与伞柄同高）
        const side = hash2(col + i * 19, row + 41) < 0.5 ? -1 : 1;
        const cx = px + side * 24;
        ctx.fillStyle = '#E8E0D0';
        ctx.fillRect(cx - 11, py, 22, 4);       // 椅面
        ctx.fillRect(cx - 11, py - 6, 22, 3);   // 椅背
        ctx.fillStyle = '#8a5a2b';
        ctx.fillRect(cx - 11, py + 4, 2, 5);    // 椅腿
        ctx.fillRect(cx + 9, py + 4, 2, 5);
        ctx.fillStyle = 'rgba(230,126,34,0.7)';
        ctx.fillRect(cx - 3, py - 6, 3, 10);    // 条纹
    }
    ctx.lineWidth = 1;
}

/**
 * 大海浪花：每组两条同心弧（外圈淡白 + 内圈亮白泡沫），弧线中点朝向沙滩方向
 */
function drawOceanWaves(ctx, x, y, col, row) {
    // 朝向沙滩的方向：海格子在地图某侧外 → 指向地图内侧（沙滩）的方向
    // 左右分量 dx（col<0 朝右、col 超界朝左）+ 上下分量 dy（row<0 朝下、row 超界朝上）
    const dx = col < 0 ? 1 : (col >= GRID_COLS ? -1 : 0);
    const dy = row < 0 ? 1 : (row >= GRID_ROWS ? -1 : 0);
    const theta = Math.atan2(dy, dx);      // 浪花弧线中点方向（指向沙滩）
    const halfSpan = 0.65;                 // 弧线半幅角

    const groups = 2 + Math.floor(hash2(col * 3 + 1, row) * 2);   // 2~3 组
    for (let g = 0; g < groups; g++) {
        const wx = x + 14 + hash2(col + g * 7, row + 13) * (TILE_SIZE - 28);
        const wy = y + 14 + hash2(col + g * 11, row + 29) * (TILE_SIZE - 28);
        const wr = 9 + hash2(col + g * 3, row + 5) * 10;          // 主弧半径 9~19
        // 外圈淡白
        ctx.strokeStyle = 'rgba(255,255,255,0.35)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(wx, wy, wr + 3, theta - halfSpan, theta + halfSpan);
        ctx.stroke();
        // 内圈亮白（泡沫感）
        ctx.strokeStyle = 'rgba(255,255,255,0.75)';
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(wx, wy, wr, theta - halfSpan + 0.15, theta + halfSpan - 0.15);
        ctx.stroke();
    }
    ctx.lineWidth = 1;
}

class CityMap {
    constructor() {
        this.tiles = [];            // 所有格子的数组
        this.facilities = [];       // 设施数据（公园/球场/停车场）
        this.buildings = [];        // 保留空数组（兼容旧碰撞引用）
        this.trees = [];            // 树木数据
        this.generateMap();
    }

    /**
     * 生成整个地图（11x11网格）
     * 偶数行/列 = 道路，奇数行/列 = 设施（公园/球场/停车场，随机）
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
                else {
                    // 设施随机投放，概率 球场:停车场:公园 = 4:4:2
                    const r = Math.random();
                    if (r < 0.4) type = 'court';
                    else if (r < 0.8) type = 'parking';
                    else type = 'park';
                }

                const tile = {
                    type,
                    row,
                    col,
                    x: col * TILE_SIZE,
                    y: row * TILE_SIZE
                };
                this.tiles.push(tile);

                if (type === 'park' || type === 'court' || type === 'parking') {
                    const facility = this.generateFacility(type, row, col);
                    this.facilities.push(facility);
                    // 球场把 kind 同步到 tile，供 renderGrassBackground 按种类选颜色
                    if (type === 'court') tile.kind = facility.kind;
                }
            }
        }
        // 生成树木（道路两侧 + 公园内）
        this.generateTrees();
    }

    /**
     * 生成随机设施（公园/球场/停车场）
     */
    generateFacility(type, row, col) {
        const x = col * TILE_SIZE;
        const y = row * TILE_SIZE;
        if (type === 'park') {
            // 每个公园都有水景：随机湖（大水面） 或 喷泉（小圆池）
            // 湖放右下（避开对角小路），喷泉放左上（同样避开对角小路）
            const waterKind = randomChoice(['lake', 'fountain']);
            const water = waterKind === 'lake'
                ? { lx: TILE_SIZE - 45, ly: TILE_SIZE - 42, r: 16 }   // 湖在右下
                : { lx: 45, ly: 40, r: 12 };                           // 喷泉在左上
            const treeCount = randomInt(3, 5);
            const trees = [];
            for (let i = 0; i < treeCount; i++) {
                let tx, ty, tries = 0;
                do {
                    tx = randomFloat(30, TILE_SIZE - 30);
                    ty = randomFloat(30, TILE_SIZE - 30);
                    tries++;
                    // 避开水景（距水心 > 水半径+15）与对角小路（距路径 > 20）
                } while (tries < 30 && (
                    Math.hypot(tx - water.lx, ty - water.ly) < water.r + 15 ||
                    distToSegment(tx, ty, 25, TILE_SIZE - 25, TILE_SIZE - 25, 25) < 20
                ));
                trees.push({ x: x + tx, y: y + ty, size: randomFloat(10, 16) });
            }
            return {
                type, row, col, x, y,
                trees,
                benches: randomInt(1, 2),
                waterKind
            };
        }
        if (type === 'court') {
            // 球场：随机 篮球 / 足球 / 网球（按现实颜色绘制）
            const kinds = ['basketball', 'football', 'tennis'];
            return {
                type, row, col, x, y,
                kind: randomChoice(kinds)
            };
        }
        // 停车场：可驶入空间 + 入口标志（车位线框已删除，玩家自由进出）
        return { type, row, col, x, y };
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
                    // 在道路两侧的人行道区域（0-22，种树的部分）种树
                    const tileX = col * TILE_SIZE;
                    const tileY = row * TILE_SIZE;

                    if (isRoadRow) {
                        // 水平道路：上下两侧人行道种树
                        // 停车场入口缺口在格子中央（x≈TILE_SIZE/2±23），若邻接停车场则树需避开缺口带（含树冠缓冲）
                        const aboveTile = this.getTile(col, row - 1);
                        const belowTile = this.getTile(col, row + 1);
                        const entranceClear = 23 + 12;   // 缺口半宽 + 树冠半径
                        // 上侧（y 靠近顶部）
                        let tx1 = randomFloat(30, TILE_SIZE - 30);
                        if (aboveTile && aboveTile.type === 'parking' && Math.abs(tx1 - TILE_SIZE / 2) < entranceClear) {
                            tx1 = tx1 < TILE_SIZE / 2 ? randomFloat(30, TILE_SIZE / 2 - entranceClear - 6)
                                                       : randomFloat(TILE_SIZE / 2 + entranceClear + 6, TILE_SIZE - 30);
                        }
                        this.trees.push({
                            x: tileX + tx1,
                            y: tileY + ROAD_OFFSET / 2,
                            size: randomFloat(8, 14)
                        });
                        // 下侧（y 靠近底部）
                        let tx2 = randomFloat(30, TILE_SIZE - 30);
                        if (belowTile && belowTile.type === 'parking' && Math.abs(tx2 - TILE_SIZE / 2) < entranceClear) {
                            tx2 = tx2 < TILE_SIZE / 2 ? randomFloat(30, TILE_SIZE / 2 - entranceClear - 6)
                                                       : randomFloat(TILE_SIZE / 2 + entranceClear + 6, TILE_SIZE - 30);
                        }
                        this.trees.push({
                            x: tileX + tx2,
                            y: tileY + TILE_SIZE - ROAD_OFFSET / 2,
                            size: randomFloat(8, 14)
                        });
                    } else {
                        // 垂直道路：左右两侧人行道种树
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
        // 公园内的树（并入统一树木数组）
        for (const facility of this.facilities) {
            if (facility.type === 'park' && facility.trees) {
                for (const t of facility.trees) {
                    this.trees.push(t);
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
        // 先渲染草地/设施底色背景
        this.renderGrassBackground(ctx, camera);

        // 渲染设施细节（公园装饰/球场标线/停车场车位）
        for (const facility of this.facilities) {
            if (!camera.isRectVisible(facility.x, facility.y, TILE_SIZE, TILE_SIZE)) continue;
            switch (facility.type) {
                case 'park':
                    this.renderPark(ctx, facility, camera);
                    break;
                case 'court':
                    this.renderCourt(ctx, facility, camera);
                    break;
                case 'parking':
                    this.renderParkingLot(ctx, facility, camera);
                    break;
            }
        }

        // 渲染道路
        for (const tile of this.tiles) {
            if (tile.type === 'park' || tile.type === 'court' || tile.type === 'parking') continue;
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
     * 渲染草地/设施底色背景
     * 可视范围不再钳制在世界内：地图外的格子也用草地交替纹理填充（与公园草地一致），
     * 这样相机跟随玩家（不 clamp）时，玩家在边缘也能看到草地而不是虚空
     */
    renderGrassBackground(ctx, camera) {
        // 可视范围（含世界外，负/超界的行列为沙滩/大海）
        // 用旋转外接矩形（getViewBounds）保证车身中心视角旋转后屏幕边缘无空隙
        const vb = camera.getViewBounds();
        const startCol = Math.floor(vb.x / TILE_SIZE);
        const endCol = Math.ceil((vb.x + vb.w) / TILE_SIZE);
        const startRow = Math.floor(vb.y / TILE_SIZE);
        const endRow = Math.ceil((vb.y + vb.h) / TILE_SIZE);

        // 可视范围是否触及地图外（决定是否画海洋底 + 整体环形沙滩带）
        const touchesOutside = startCol < 0 || endCol > GRID_COLS ||
                               startRow < 0 || endRow > GRID_ROWS;

        if (touchesOutside) {
            // ---- 世界外底：先铺整层海洋，再画整体环形沙滩带 ----
            // 海洋底：覆盖整个可视范围（含地图内，之后会被环形带和地图格子覆盖）。
            // 用屏幕坐标 fillRect（worldToScreen 平移，旋转/缩放由 camera.begin 的 ctx 变换处理）
            ctx.fillStyle = COLORS.ocean;
            const ox = vb.x - camera.x;
            const oy = vb.y - camera.y;
            ctx.fillRect(ox - 2, oy - 2, vb.w + 4, vb.h + 4);

            // 整体环形沙滩带：外边界 = 圆角矩形（4 直线边 + 4 向外凸的圆角弧），
            // 内边界 = 地图矩形，evenodd 填充两者之间的环。
            // 一次性 fillPath 取代"逐格子 fillRect + fillBeachCorner + 外扩互相覆盖"，
            // 圆角与直线边在同一个 fill 里，衔接处天然光滑——消除格子边界造成的硬边/凸起（沙滩重构）
            const o = TILE_SIZE;          // 沙滩带宽 = 1 格（地图外一圈）
            const r = BEACH_CORNER_R;     // 圆角半径（constants.js）
            const w = WORLD_WIDTH, h = WORLD_HEIGHT;
            const s = (wx, wy) => camera.worldToScreen(wx, wy);

            ctx.fillStyle = COLORS.beach;
            ctx.beginPath();
            // 外边界（顺时针，从上边左端开始）
            let p = s(-o + r, -o);
            ctx.moveTo(p.x, p.y);
            p = s(w + o - r, -o);
            ctx.lineTo(p.x, p.y);
            // 右上圆角（圆心 (w+o-r, -o+r)，从顶部顺时针到右侧）
            beachArcSegments(ctx, s, w + o - r, -o + r, r, -Math.PI / 2, 0);
            p = s(w + o, h + o - r);
            ctx.lineTo(p.x, p.y);
            // 右下圆角（从右侧顺时针到底部）
            beachArcSegments(ctx, s, w + o - r, h + o - r, r, 0, Math.PI / 2);
            p = s(-o + r, h + o);
            ctx.lineTo(p.x, p.y);
            // 左下圆角（从底部顺时针到左侧）
            beachArcSegments(ctx, s, -o + r, h + o - r, r, Math.PI / 2, Math.PI);
            p = s(-o, -o + r);
            ctx.lineTo(p.x, p.y);
            // 左上圆角（从左侧顺时针到顶部，回到起点）
            beachArcSegments(ctx, s, -o + r, -o + r, r, Math.PI, Math.PI * 1.5);
            ctx.closePath();
            // 内边界（地图矩形）
            p = s(0, 0);
            ctx.moveTo(p.x, p.y);
            p = s(0, h);
            ctx.lineTo(p.x, p.y);
            p = s(w, h);
            ctx.lineTo(p.x, p.y);
            p = s(w, 0);
            ctx.lineTo(p.x, p.y);
            ctx.closePath();
            ctx.fill('evenodd');
        }

        const pad = 4;   // 世界单位（zoom 由 ctx.scale 处理：zoom1→4px、zoom5→20px 压抗锯齿）
        for (let row = startRow; row <= endRow; row++) {
            for (let col = startCol; col <= endCol; col++) {
                const tile = this.getTile(col, row);
                const screenPos = camera.worldToScreen(col * TILE_SIZE, row * TILE_SIZE);
                // 填充统一外扩（盖住格子间抗锯齿缝隙，保证无缝、无黑线）
                // 注意：不要用 Math.floor 取整——取整会让格子底色在帧间跳 1px，
                // 与浮点绘制的设施细节（球场标线/沙滩家具/浪花）错位 → 行驶时"抖动"；
                // 也会让格子与整体环形沙滩带（浮点边界）之间露出缝隙。
                // 直接用浮点坐标 + 外扩（4 倍于缩放，放大/高 DPI 下也能压住抗锯齿缝隙）
                const fx = screenPos.x - pad;
                const fy = screenPos.y - pad;
                const fw = TILE_SIZE + pad * 2;
                const fh = TILE_SIZE + pad * 2;
                // 草地交替纹理（含世界外格子，用 &1 保证负数行/列也正确交替）
                const isDark = ((row + col) & 1) === 0;

                if (!tile) {
                    // 世界外：距地图边缘 1 格内为沙滩带，更远为大海。
                    // 底色已由上面的"整层海洋 + 整体环形沙滩带"铺好，这里只画装饰
                    const horiz = col < 0 ? -col : (col >= GRID_COLS ? col - GRID_COLS + 1 : 0);
                    const vert = row < 0 ? -row : (row >= GRID_ROWS ? row - GRID_ROWS + 1 : 0);
                    if (Math.max(horiz, vert) <= 1) {
                        // 沙滩家具（遮阳伞 / 沙滩椅）
                        drawBeachFurniture(ctx, fx + 1, fy + 1, col, row);
                    } else {
                        // 大海浪花
                        drawOceanWaves(ctx, fx + 1, fy + 1, col, row);
                    }
                } else if (tile.type === 'park' || tile.type === 'court' || tile.type === 'parking') {
                    // 环境区域（公园/球场/停车场）：四角尖角（fillRect）
                    let color = COLORS.courtBasketball;
                    if (tile.type === 'park') {
                        color = isDark ? COLORS.grass : COLORS.grassDark;
                    } else if (tile.type === 'court') {
                        if (tile.kind === 'football') color = COLORS.courtFootball;
                        else if (tile.kind === 'tennis') color = COLORS.courtTennis;
                        else color = COLORS.courtBasketball;
                    } else {
                        color = COLORS.parkingSurface;
                    }
                    ctx.fillStyle = color;
                    ctx.fillRect(fx, fy, fw, fh);
                } else {
                    ctx.fillStyle = COLORS.asphalt;
                    ctx.fillRect(fx, fy, fw, fh);
                }
            }
        }
    }

    /**
     * 渲染公园：湖 / 喷泉（每个公园都有一种水景） + 长椅 + 小路（树已统一渲染）
     * - 湖（大水面）：放右下，与对角小路错开，长椅放湖边
     * - 喷泉（小圆池）：放左上，同样避开对角小路，长椅放右下空地
     */
    renderPark(ctx, facility, camera) {
        const sp = camera.worldToScreen(facility.x, facility.y);

        // 对角小路（左下 -> 右上）
        ctx.strokeStyle = COLORS.parkPath;
        ctx.lineWidth = 10;
        ctx.beginPath();
        ctx.moveTo(sp.x + 25, sp.y + TILE_SIZE - 25);
        ctx.lineTo(sp.x + TILE_SIZE - 25, sp.y + 25);
        ctx.stroke();
        ctx.lineWidth = 1;

        // 水景 + 长椅位置
        let benchSpots;
        if (facility.waterKind === 'lake') {
            benchSpots = [[95, 148], [140, 112]];   // 长椅在湖边
            // 湖：沙色湖岸 + 蓝色水面 + 高光 + 中央水柱
            const lx = sp.x + TILE_SIZE - 45;
            const ly = sp.y + TILE_SIZE - 42;
            ctx.fillStyle = '#d9cdab';
            ctx.beginPath(); ctx.arc(lx, ly, 20, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = COLORS.parkFountain;
            ctx.beginPath(); ctx.arc(lx, ly, 16, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            ctx.beginPath(); ctx.arc(lx - 5, ly - 5, 5, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#dff0ff';
            ctx.fillRect(lx - 1, ly - 16, 2, 6);
        } else {
            benchSpots = [[150, 150], [110, 160]];  // 长椅避开喷泉和小路
            // 喷泉：灰色池沿 + 蓝色水池 + 高光 + 中央水柱
            const lx = sp.x + 45;
            const ly = sp.y + 40;
            ctx.fillStyle = '#a8a8a8';
            ctx.beginPath(); ctx.arc(lx, ly, 14, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = COLORS.parkFountain;
            ctx.beginPath(); ctx.arc(lx, ly, 11, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.35)';
            ctx.beginPath(); ctx.arc(lx - 3, ly - 3, 4, 0, Math.PI * 2); ctx.fill();
            ctx.fillStyle = '#dff0ff';
            ctx.fillRect(lx - 1, ly - 12, 2, 5);
        }

        // 长椅
        for (let i = 0; i < facility.benches; i++) {
            const bx = sp.x + benchSpots[i][0];
            const by = sp.y + benchSpots[i][1];
            // 椅腿
            ctx.fillStyle = '#555';
            ctx.fillRect(bx, by + 4, 3, 6);
            ctx.fillRect(bx + 27, by + 4, 3, 6);
            // 椅面
            ctx.fillStyle = COLORS.parkBench;
            ctx.fillRect(bx, by, 30, 5);
            // 椅背
            ctx.fillRect(bx, by - 3, 30, 3);
        }
    }

    /**
     * 渲染球场：篮球场 / 足球场 / 网球场（按种类画对应标线 + 设施）
     * 地面颜色由 renderGrassBackground 按 kind 铺（篮球橙红 / 足球草地绿 / 网球硬地蓝）
     */
    renderCourt(ctx, facility, camera) {
        const sp = camera.worldToScreen(facility.x, facility.y);
        const lineColor = COLORS.courtLine;
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 2;

        if (facility.kind === 'basketball') {
            // 篮球场（橙红塑胶地面）：外框 + 中线 + 中圈 + 两端三分弧 + 篮架
            ctx.strokeRect(sp.x + 20, sp.y + 20, TILE_SIZE - 40, TILE_SIZE - 40);
            ctx.beginPath();
            ctx.moveTo(sp.x + 20, sp.y + TILE_SIZE / 2);
            ctx.lineTo(sp.x + TILE_SIZE - 20, sp.y + TILE_SIZE / 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(sp.x + TILE_SIZE / 2, sp.y + TILE_SIZE / 2, 22, 0, Math.PI * 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(sp.x + TILE_SIZE / 2, sp.y + 20, 40, 0, Math.PI);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(sp.x + TILE_SIZE / 2, sp.y + TILE_SIZE - 20, 40, Math.PI, 0);
            ctx.stroke();
            for (const by of [30, TILE_SIZE - 30]) {
                ctx.fillStyle = COLORS.courtBasket;
                ctx.fillRect(sp.x + TILE_SIZE / 2 - 3, sp.y + by - 14, 6, 14);
                ctx.fillRect(sp.x + TILE_SIZE / 2 - 12, sp.y + by - 14, 24, 2);
            }
        } else if (facility.kind === 'football') {
            // 足球场（草地绿）：外框 + 中线 + 中圈 + 两端禁区 + 球门（球门在场地底线上）
            ctx.strokeRect(sp.x + 20, sp.y + 20, TILE_SIZE - 40, TILE_SIZE - 40);
            ctx.beginPath();
            ctx.moveTo(sp.x + 20, sp.y + TILE_SIZE / 2);
            ctx.lineTo(sp.x + TILE_SIZE - 20, sp.y + TILE_SIZE / 2);
            ctx.stroke();
            ctx.beginPath();
            ctx.arc(sp.x + TILE_SIZE / 2, sp.y + TILE_SIZE / 2, 22, 0, Math.PI * 2);
            ctx.stroke();
            // 上下对称的禁区（上：y 20~44，下：y 156~180，关于中线 y=100 对称）
            ctx.strokeRect(sp.x + TILE_SIZE / 2 - 30, sp.y + 20, 60, 24);
            ctx.strokeRect(sp.x + TILE_SIZE / 2 - 30, sp.y + TILE_SIZE - 44, 60, 24);
            // 球门横梁画在场地底线外侧（两个都在场外，不伸进场内）
            ctx.fillStyle = '#f0f0f0';
            ctx.fillRect(sp.x + TILE_SIZE / 2 - 16, sp.y + 18, 32, 2);     // 上球门（底线外侧）
            ctx.fillRect(sp.x + TILE_SIZE / 2 - 16, sp.y + TILE_SIZE - 20, 32, 2);  // 下球门（底线外侧）
        } else {
            // 网球场（硬地蓝）：外框 + 中线 + 发球线 + 球网 + 网柱
            // 外框
            ctx.strokeRect(sp.x + 15, sp.y + 30, 170, 140);
            // 中线（上下半场分隔）
            ctx.beginPath();
            ctx.moveTo(sp.x + 100, sp.y + 30);
            ctx.lineTo(sp.x + 100, sp.y + 170);
            ctx.stroke();
            // 发球线（左右各一条短的横向线）
            ctx.beginPath();
            ctx.moveTo(sp.x + 15, sp.y + 75);
            ctx.lineTo(sp.x + 100, sp.y + 75);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(sp.x + 100, sp.y + 75);
            ctx.lineTo(sp.x + 185, sp.y + 75);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(sp.x + 15, sp.y + 125);
            ctx.lineTo(sp.x + 100, sp.y + 125);
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(sp.x + 100, sp.y + 125);
            ctx.lineTo(sp.x + 185, sp.y + 125);
            ctx.stroke();
            // 球网（中间横线 + 两端网柱）
            ctx.fillStyle = '#fff';
            ctx.fillRect(sp.x + 15, sp.y + 99, 170, 1.5);
            ctx.fillStyle = '#333';
            ctx.fillRect(sp.x + 13, sp.y + 95, 3, 10);
            ctx.fillRect(sp.x + 184, sp.y + 95, 3, 10);
        }
        ctx.lineWidth = 1;
    }

    /**
     * 渲染停车场：围栏 + 底部入口缺口 + 停车位（左右两列）
     * 四周白色虚线围栏（底部中央留入口缺口，对应下方道路人行道带开口）；
     * 场内：中间一条竖直通道，左侧 3 个倒车入库位（水平长条，车头朝右朝通道），
     * 右侧 3 个侧方停车位（竖直长条，车头朝上/下顺着通道方向）。车位无碰撞，玩家可从底部缺口开进自由停车。
     */
    renderParkingLot(ctx, facility, camera) {
        const sp = camera.worldToScreen(facility.x, facility.y);
        const lineColor = COLORS.parkingLine;
        const entX = sp.x + TILE_SIZE / 2;   // 入口中心 x
        const gapHalf = 23;                  // 缺口半宽（总宽 46）

        // 四周白色虚线围栏（顶部、底部中央都留入口缺口）
        ctx.strokeStyle = lineColor;
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 6]);
        // 顶部边：分两段，中间留入口缺口
        ctx.beginPath();
        ctx.moveTo(sp.x + 10, sp.y + 10);
        ctx.lineTo(entX - gapHalf, sp.y + 10);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(entX + gapHalf, sp.y + 10);
        ctx.lineTo(sp.x + TILE_SIZE - 10, sp.y + 10);
        ctx.stroke();
        // 底部边：分两段，中间留入口缺口
        ctx.beginPath();
        ctx.moveTo(sp.x + 10, sp.y + TILE_SIZE - 10);
        ctx.lineTo(entX - gapHalf, sp.y + TILE_SIZE - 10);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(entX + gapHalf, sp.y + TILE_SIZE - 10);
        ctx.lineTo(sp.x + TILE_SIZE - 10, sp.y + TILE_SIZE - 10);
        ctx.stroke();
        // 左边
        ctx.beginPath();
        ctx.moveTo(sp.x + 10, sp.y + 10);
        ctx.lineTo(sp.x + 10, sp.y + TILE_SIZE - 10);
        ctx.stroke();
        // 右边
        ctx.beginPath();
        ctx.moveTo(sp.x + TILE_SIZE - 10, sp.y + 10);
        ctx.lineTo(sp.x + TILE_SIZE - 10, sp.y + TILE_SIZE - 10);
        ctx.stroke();
        ctx.setLineDash([]);

        // ---- 停车位 ----
        // 左侧：倒车入库位 4 个（水平长条 50×32，紧凑排布，车头朝右朝通道）
        for (let i = 0; i < 4; i++) {
            const py = sp.y + 20 + i * 40;
            ctx.strokeRect(sp.x + 20, py, 50, 32);
        }
        // 右侧：侧方停车位 3 个（竖直长条 34×52，靠右，车头朝上/下顺着通道）
        for (let i = 0; i < 3; i++) {
            const py = sp.y + 20 + i * 58;
            ctx.strokeRect(sp.x + TILE_SIZE - 56, py, 34, 52);
        }
        // 中间竖直通道（虚线）
        ctx.setLineDash([10, 8]);
        ctx.beginPath();
        ctx.moveTo(entX, sp.y + 15);
        ctx.lineTo(entX, sp.y + TILE_SIZE - 15);
        ctx.stroke();
        ctx.setLineDash([]);

        // 车位内"P"字
        ctx.fillStyle = lineColor;
        ctx.font = '11px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let i = 0; i < 4; i++) {
            ctx.fillText('P', sp.x + 45, sp.y + 20 + i * 40 + 16);
        }
        for (let i = 0; i < 3; i++) {
            ctx.fillText('P', sp.x + TILE_SIZE - 39, sp.y + 20 + i * 58 + 26);
        }
    }

    /**
     * 渲染水平道路
     * 从上到下：人行道、西行车道（2条）、东行车道（2条）、人行道
     */
    renderHorizontalRoad(ctx, tile, camera) {
        const sp = camera.worldToScreen(tile.x, tile.y);

        // 人行道位于格子边缘（0-22，种树的部分），道路背景已铺沥青
        // 上人行道（0~ROAD_OFFSET）、下人行道（TILE_SIZE-ROAD_OFFSET~TILE_SIZE）
        ctx.fillStyle = COLORS.sidewalk;
        ctx.fillRect(sp.x, sp.y, TILE_SIZE, ROAD_OFFSET);
        ctx.fillRect(sp.x, sp.y + TILE_SIZE - ROAD_OFFSET, TILE_SIZE, ROAD_OFFSET);

        // 停车场入口缺口：上方或下方邻接停车场时，对应的人行道带中央断开（用沥青色填充），
        // 与停车场的围栏入口缺口对应，玩家可从上下两个入口驶入停车场
        const above = this.getTile(tile.col, tile.row - 1);
        const below = this.getTile(tile.col, tile.row + 1);
        const gapHalf = 23;
        if (above && above.type === 'parking') {
            ctx.fillStyle = COLORS.asphalt;
            ctx.fillRect(sp.x + TILE_SIZE / 2 - gapHalf, sp.y, gapHalf * 2, ROAD_OFFSET);
        }
        if (below && below.type === 'parking') {
            ctx.fillStyle = COLORS.asphalt;
            ctx.fillRect(sp.x + TILE_SIZE / 2 - gapHalf, sp.y + TILE_SIZE - ROAD_OFFSET, gapHalf * 2, ROAD_OFFSET);
        }

        // 人行道边缘线（内缘）——停车场入口缺口处路沿删除（缺口内不画线）
        const gapX1 = sp.x + TILE_SIZE / 2 - gapHalf;
        const gapX2 = sp.x + TILE_SIZE / 2 + gapHalf;
        ctx.fillStyle = COLORS.sidewalkEdge;
        if (above && above.type === 'parking') {
            ctx.fillRect(sp.x, sp.y + ROAD_OFFSET, gapX1 - sp.x, 1);
            ctx.fillRect(gapX2, sp.y + ROAD_OFFSET, sp.x + TILE_SIZE - gapX2, 1);
        } else {
            ctx.fillRect(sp.x, sp.y + ROAD_OFFSET, TILE_SIZE, 1);
        }
        if (below && below.type === 'parking') {
            ctx.fillRect(sp.x, sp.y + TILE_SIZE - ROAD_OFFSET - 1, gapX1 - sp.x, 1);
            ctx.fillRect(gapX2, sp.y + TILE_SIZE - ROAD_OFFSET - 1, sp.x + TILE_SIZE - gapX2, 1);
        } else {
            ctx.fillRect(sp.x, sp.y + TILE_SIZE - ROAD_OFFSET - 1, TILE_SIZE, 1);
        }

        // 车道分隔线（虚线，中间分隔双向 -> 黄色）
        const roadCenter = sp.y + ROAD_OFFSET + SIDEWALK_WIDTH + ROAD_WIDTH / 2;
        ctx.strokeStyle = COLORS.centerLine;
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

        // 人行道位于格子边缘（0-22，种树的部分）
        // 左人行道（0~ROAD_OFFSET）、右人行道（TILE_SIZE-ROAD_OFFSET~TILE_SIZE）
        ctx.fillStyle = COLORS.sidewalk;
        ctx.fillRect(sp.x, sp.y, ROAD_OFFSET, TILE_SIZE);
        ctx.fillRect(sp.x + TILE_SIZE - ROAD_OFFSET, sp.y, ROAD_OFFSET, TILE_SIZE);

        // 人行道边缘线（内缘）
        ctx.fillStyle = COLORS.sidewalkEdge;
        ctx.fillRect(sp.x + ROAD_OFFSET, sp.y, 1, TILE_SIZE);
        ctx.fillRect(sp.x + TILE_SIZE - ROAD_OFFSET - 1, sp.y, 1, TILE_SIZE);

        // 车道分隔线（虚线，中间分隔双向 -> 黄色）
        const roadCenter = sp.x + ROAD_OFFSET + SIDEWALK_WIDTH + ROAD_WIDTH / 2;
        ctx.strokeStyle = COLORS.centerLine;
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
     * 渲染路口（十字 / 丁字 / 角落 L 型）
     * 四向邻格存在对应道路才画该方向的入口虚线、斑马线、停止线：
     * - 内部路口：四向 → 十字
     * - 地图边缘路口：三向（地图外方向无路）→ 丁字
     * - 四角路口：两向 → L 型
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

        // 停止线位置（相对 tile 局部坐标）：斑马线（贴人行道）之后，向路口中心后移
        const stopTop = STOP_LINE_OFFSET;                                            // 80
        const stopBottom = TILE_SIZE - STOP_LINE_OFFSET;                             // 120
        const stopLeft = STOP_LINE_OFFSET;                                           // 80
        const stopRight = TILE_SIZE - STOP_LINE_OFFSET;                              // 120

        // 车道线位置（与相邻道路格子的车道线对齐）
        const lane1 = ROAD_OFFSET + SIDEWALK_WIDTH + LANE_WIDTH;                    // 70 同向车道分隔线
        const lane3 = ROAD_OFFSET + SIDEWALK_WIDTH + LANE_WIDTH * 3;                // 130
        const center = ROAD_OFFSET + SIDEWALK_WIDTH + ROAD_WIDTH / 2;               // 100 中心线

        // 四向邻格是否有路（地图边界外无路 → 边缘丁字路口，四角 L 型）
        // 注意：路口 (偶,偶) 的北/南邻格是 (偶,奇) = 垂直路 road_v；西/东邻格是 (奇,偶) = 水平路 road_h
        const hasNorth = (this.getTile(tile.col, tile.row - 1) || {}).type === 'road_v';
        const hasSouth = (this.getTile(tile.col, tile.row + 1) || {}).type === 'road_v';
        const hasWest  = (this.getTile(tile.col - 1, tile.row) || {}).type === 'road_h';
        const hasEast  = (this.getTile(tile.col + 1, tile.row) || {}).type === 'road_h';

        // ---- 入口区车道虚线：从格子边缘画到停止线为止（虚线末端 = 停止线，不延伸进路口） ----
        ctx.lineWidth = 1;

        // 北侧入口（北边缘 -> 北侧停止线）：中心线黄色、同向车道线白色
        if (hasNorth) {
            ctx.strokeStyle = COLORS.centerLine;
            ctx.setLineDash([12, 10]);
            ctx.beginPath();
            ctx.moveTo(sp.x + center, sp.y);
            ctx.lineTo(sp.x + center, sp.y + stopTop);
            ctx.stroke();
            ctx.strokeStyle = COLORS.roadLine;
            ctx.setLineDash([6, 8]);
            ctx.beginPath();
            ctx.moveTo(sp.x + lane1, sp.y);
            ctx.lineTo(sp.x + lane1, sp.y + stopTop);
            ctx.moveTo(sp.x + lane3, sp.y);
            ctx.lineTo(sp.x + lane3, sp.y + stopTop);
            ctx.stroke();
        }

        // 南侧入口（南侧停止线 -> 南边缘）
        if (hasSouth) {
            ctx.strokeStyle = COLORS.centerLine;
            ctx.setLineDash([12, 10]);
            ctx.beginPath();
            ctx.moveTo(sp.x + center, sp.y + stopBottom);
            ctx.lineTo(sp.x + center, sp.y + TILE_SIZE);
            ctx.stroke();
            ctx.strokeStyle = COLORS.roadLine;
            ctx.setLineDash([6, 8]);
            ctx.beginPath();
            ctx.moveTo(sp.x + lane1, sp.y + stopBottom);
            ctx.lineTo(sp.x + lane1, sp.y + TILE_SIZE);
            ctx.moveTo(sp.x + lane3, sp.y + stopBottom);
            ctx.lineTo(sp.x + lane3, sp.y + TILE_SIZE);
            ctx.stroke();
        }

        // 西侧入口（西边缘 -> 西侧停止线）
        if (hasWest) {
            ctx.strokeStyle = COLORS.centerLine;
            ctx.setLineDash([12, 10]);
            ctx.beginPath();
            ctx.moveTo(sp.x, sp.y + center);
            ctx.lineTo(sp.x + stopLeft, sp.y + center);
            ctx.stroke();
            ctx.strokeStyle = COLORS.roadLine;
            ctx.setLineDash([6, 8]);
            ctx.beginPath();
            ctx.moveTo(sp.x, sp.y + lane1);
            ctx.lineTo(sp.x + stopLeft, sp.y + lane1);
            ctx.moveTo(sp.x, sp.y + lane3);
            ctx.lineTo(sp.x + stopLeft, sp.y + lane3);
            ctx.stroke();
        }

        // 东侧入口（东侧停止线 -> 东边缘）
        if (hasEast) {
            ctx.strokeStyle = COLORS.centerLine;
            ctx.setLineDash([12, 10]);
            ctx.beginPath();
            ctx.moveTo(sp.x + stopRight, sp.y + center);
            ctx.lineTo(sp.x + TILE_SIZE, sp.y + center);
            ctx.stroke();
            ctx.strokeStyle = COLORS.roadLine;
            ctx.setLineDash([6, 8]);
            ctx.beginPath();
            ctx.moveTo(sp.x + stopRight, sp.y + lane1);
            ctx.lineTo(sp.x + TILE_SIZE, sp.y + lane1);
            ctx.moveTo(sp.x + stopRight, sp.y + lane3);
            ctx.lineTo(sp.x + TILE_SIZE, sp.y + lane3);
            ctx.stroke();
        }
        ctx.setLineDash([]);

        // ---- 斑马线：在停止线内侧，与停止线留出间隙（不贴合） ----
        // 四向都画（含丁字/L 路口向外的方向，保持路口视觉完整）；入口车道虚线仍按 hasXxx 判断
        // 2026-08-13 晚：斑马线再向路口中心移 5px（CROSS_TOWARD_CENTER，北/西 +、南/东 -），与 pedestrian.js CROSS_* 一致
        ctx.fillStyle = COLORS.crosswalk;
        const xwGap = STOP_LINE_W + 4;  // 斑马线起点距停止线的间隙
        const nStripes = 12;  // 斑马线条数（稀疏）
        const stripeSpan = (roadRight - roadLeft - CROSSWALK_W) / (nStripes - 1);
        const stripeSpanV = (roadBottom - roadTop - CROSSWALK_W) / (nStripes - 1);
        // 上边（北向）
        for (let k = 0; k < nStripes; k++) {
            ctx.fillRect(sp.x + roadLeft + k * stripeSpan, sp.y + stopTop + xwGap + CROSS_TOWARD_CENTER, CROSSWALK_W, CROSSWALK_LEN);
        }
        // 下边（南向）
        for (let k = 0; k < nStripes; k++) {
            ctx.fillRect(sp.x + roadLeft + k * stripeSpan, sp.y + stopBottom - xwGap - CROSSWALK_LEN - CROSS_TOWARD_CENTER, CROSSWALK_W, CROSSWALK_LEN);
        }
        // 左边（西向）
        for (let k = 0; k < nStripes; k++) {
            ctx.fillRect(sp.x + stopLeft + xwGap + CROSS_TOWARD_CENTER, sp.y + roadTop + k * stripeSpanV, CROSSWALK_LEN, CROSSWALK_W);
        }
        // 右边（东向）
        for (let k = 0; k < nStripes; k++) {
            ctx.fillRect(sp.x + stopRight - xwGap - CROSSWALK_LEN - CROSS_TOWARD_CENTER, sp.y + roadTop + k * stripeSpanV, CROSSWALK_LEN, CROSSWALK_W);
        }

        // ---- 停止线：在斑马线之后（远离红绿灯），浅色（四向都画） ----
        ctx.fillStyle = COLORS.stopLine;
        ctx.fillRect(sp.x + roadLeft, sp.y + stopTop, roadRight - roadLeft, STOP_LINE_W);
        ctx.fillRect(sp.x + roadLeft, sp.y + stopBottom, roadRight - roadLeft, STOP_LINE_W);
        ctx.fillRect(sp.x + stopLeft, sp.y + roadTop, STOP_LINE_W, roadBottom - roadTop);
        ctx.fillRect(sp.x + stopRight, sp.y + roadTop, STOP_LINE_W, roadBottom - roadTop);

        // 人行道转角（0-22 种树区）：靠近斑马线的内角（朝路口中心/斑马线方向的角）圆角，路缘石圆弧效果
        ctx.fillStyle = COLORS.sidewalk;
        // 左上块：右下内角圆角
        fillSelectiveRoundRect(ctx, sp.x, sp.y, ROAD_OFFSET, ROAD_OFFSET, 10, [false, false, false, true]);
        // 右上块：左下内角圆角
        fillSelectiveRoundRect(ctx, sp.x + TILE_SIZE - ROAD_OFFSET, sp.y, ROAD_OFFSET, ROAD_OFFSET, 10, [false, false, true, false]);
        // 左下块：右上内角圆角
        fillSelectiveRoundRect(ctx, sp.x, sp.y + TILE_SIZE - ROAD_OFFSET, ROAD_OFFSET, ROAD_OFFSET, 10, [false, true, false, false]);
        // 右下块：左上内角圆角
        fillSelectiveRoundRect(ctx, sp.x + TILE_SIZE - ROAD_OFFSET, sp.y + TILE_SIZE - ROAD_OFFSET, ROAD_OFFSET, ROAD_OFFSET, 10, [true, false, false, false]);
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

        // 树干（向下延伸穿过树冠/草地部分）
        ctx.fillStyle = COLORS.treeTrunk;
        ctx.fillRect(sp.x - 1.5, sp.y + size * 0.3, 3, size * 0.85);
    }

    /**
     * 获取道路区域的世界坐标范围（用于碰撞检测）
     * 返回道路的矩形区域
     */
    getRoadBounds(tile) {
        // 设施（公园/球场/停车场）不是道路，返回 null（AI 不驶入设施）
        if (!tile || tile.type === 'building' || tile.type === 'park' ||
            tile.type === 'court' || tile.type === 'parking') return null;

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