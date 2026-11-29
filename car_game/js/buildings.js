// ============================================================
// 建筑类型定义系统
// 为城市地图提供8种建筑类型，每种类型有3个变体
// 包括：加油站、餐厅、酒店、图书馆、便利店、医院、学校、警察局
// ============================================================

// ---- 建筑类型枚举 ----
const BUILDING_TYPE = {
    GAS_STATION: 'gas_station',
    RESTAURANT: 'restaurant',
    HOTEL: 'hotel',
    LIBRARY: 'library',
    CONVENIENCE_STORE: 'convenience_store',
    HOSPITAL: 'hospital',
    SCHOOL: 'school',
    POLICE_STATION: 'police_station'
};

// ---- 建筑类型中文名称 ----
const BUILDING_TYPE_NAME = {
    gas_station: '加油站',
    restaurant: '餐厅',
    hotel: '酒店',
    library: '图书馆',
    convenience_store: '便利店',
    hospital: '医院',
    school: '学校',
    police_station: '警察局'
};

// ---- 所有建筑类型数组（用于随机分配） ----
const ALL_BUILDING_TYPES = Object.values(BUILDING_TYPE);

// ============================================================
// BuildingRenderer — 建筑渲染器
// 根据建筑类型和变体，调用对应的渲染函数
// ============================================================
class BuildingRenderer {

    /**
     * 初始化建筑的类型特定数据
     * 在 generateBuilding() 中调用，为建筑对象添加类型相关的渲染数据
     * @param {Object} building - 建筑对象（已包含 x, y, w, h, row, col）
     * @param {string} bldType - 建筑类型
     * @param {number} bldVariant - 变体索引 (0, 1, 2)
     */
    static initBuildingData(building, bldType, bldVariant) {
        building.bldType = bldType;
        building.bldVariant = bldVariant;
        building.bldName = BUILDING_TYPE_NAME[bldType];

        // 根据类型和变体设置特定颜色和属性
        switch (bldType) {
            case BUILDING_TYPE.GAS_STATION:
                BuildingRenderer._initGasStation(building, bldVariant);
                break;
            case BUILDING_TYPE.RESTAURANT:
                BuildingRenderer._initRestaurant(building, bldVariant);
                break;
            case BUILDING_TYPE.HOTEL:
                BuildingRenderer._initHotel(building, bldVariant);
                break;
            case BUILDING_TYPE.LIBRARY:
                BuildingRenderer._initLibrary(building, bldVariant);
                break;
            case BUILDING_TYPE.CONVENIENCE_STORE:
                BuildingRenderer._initConvenienceStore(building, bldVariant);
                break;
            case BUILDING_TYPE.HOSPITAL:
                BuildingRenderer._initHospital(building, bldVariant);
                break;
            case BUILDING_TYPE.SCHOOL:
                BuildingRenderer._initSchool(building, bldVariant);
                break;
            case BUILDING_TYPE.POLICE_STATION:
                BuildingRenderer._initPoliceStation(building, bldVariant);
                break;
        }
    }

    /**
     * 主渲染入口：根据建筑类型分发到对应的渲染函数
     * @param {CanvasRenderingContext2D} ctx - 画布上下文
     * @param {Object} building - 建筑对象
     * @param {Object} sp - 屏幕坐标 { x, y }
     */
    static render(ctx, building, sp) {
        const { w, h } = building;

        // 先绘制地面（覆盖草地）
        BuildingRenderer._drawGround(ctx, sp, w, h, building);

        switch (building.bldType) {
            case BUILDING_TYPE.GAS_STATION:
                BuildingRenderer._renderGasStation(ctx, building, sp);
                break;
            case BUILDING_TYPE.RESTAURANT:
                BuildingRenderer._renderRestaurant(ctx, building, sp);
                break;
            case BUILDING_TYPE.HOTEL:
                BuildingRenderer._renderHotel(ctx, building, sp);
                break;
            case BUILDING_TYPE.LIBRARY:
                BuildingRenderer._renderLibrary(ctx, building, sp);
                break;
            case BUILDING_TYPE.CONVENIENCE_STORE:
                BuildingRenderer._renderConvenienceStore(ctx, building, sp);
                break;
            case BUILDING_TYPE.HOSPITAL:
                BuildingRenderer._renderHospital(ctx, building, sp);
                break;
            case BUILDING_TYPE.SCHOOL:
                BuildingRenderer._renderSchool(ctx, building, sp);
                break;
            case BUILDING_TYPE.POLICE_STATION:
                BuildingRenderer._renderPoliceStation(ctx, building, sp);
                break;
            default:
                // 回退到默认建筑渲染
                BuildingRenderer._renderDefault(ctx, building, sp);
        }

        // 建筑轮廓线
        ctx.strokeStyle = '#444';
        ctx.lineWidth = 1;
        ctx.strokeRect(sp.x, sp.y, w, h);

        // 底部阴影
        ctx.fillStyle = 'rgba(0,0,0,0.12)';
        ctx.fillRect(sp.x, sp.y + h - 2, w, 2);
    }

    // ============================================================
    // 地面绘制
    // ============================================================
    static _drawGround(ctx, sp, w, h, building) {
        let groundColor = null;

        switch (building.bldType) {
            case BUILDING_TYPE.GAS_STATION:
                groundColor = '#c8c0b0'; // 混凝土色
                break;
            case BUILDING_TYPE.SCHOOL:
                groundColor = '#8a9a5b'; // 校园绿地
                break;
            case BUILDING_TYPE.HOSPITAL:
                groundColor = '#d8d8d0'; // 浅灰
                break;
            case BUILDING_TYPE.POLICE_STATION:
                groundColor = '#c8c8c0'; // 浅灰蓝
                break;
            default:
                groundColor = '#b8b090'; // 默认人行道色
        }

        ctx.fillStyle = groundColor;
        ctx.fillRect(sp.x, sp.y, w, h);
    }

    // ============================================================
    // 1. 加油站 (Gas Station) — 3个变体
    // ============================================================

    static _initGasStation(building, variant) {
        const variants = [
            {
                // 变体0：社区加油站 — 小型便利店 + 单侧加油区
                canopyColor: '#e74c3c',
                canopyStripe: '#c0392b',
                shopColor: '#ecf0f1',
                shopRoof: '#7f8c8d',
                pumpColor: '#555',
                signColor: '#e74c3c'
            },
            {
                // 变体1：大型服务区加油站 — 中央便利店 + 两侧加油区
                canopyColor: '#2980b9',
                canopyStripe: '#1a5276',
                shopColor: '#f5f5f5',
                shopRoof: '#95a5a6',
                pumpColor: '#444',
                signColor: '#2980b9'
            },
            {
                // 变体2：现代简约加油站 — 大面积顶棚 + 便利店在后方
                canopyColor: '#2c3e50',
                canopyStripe: '#1a252f',
                shopColor: '#e8e8e8',
                shopRoof: '#7f8c8d',
                pumpColor: '#555',
                signColor: '#27ae60'
            }
        ];
        Object.assign(building, variants[variant]);
    }

    static _renderGasStation(ctx, bld, sp) {
        const { w, h } = bld;

        if (bld.bldVariant === 0) {
            // ---- 变体0：社区加油站 ----
            // 顶棚（上半部分，覆盖加油区）
            const canopyH = h * 0.42;
            const canopyY = sp.y + 8;
            ctx.fillStyle = bld.canopyColor;
            ctx.fillRect(sp.x + 4, canopyY, w - 8, canopyH);

            // 顶棚条纹
            ctx.fillStyle = bld.canopyStripe;
            const stripeCount = 5;
            for (let i = 0; i < stripeCount; i++) {
                ctx.fillRect(sp.x + 4, canopyY + i * (canopyH / stripeCount), w - 8, 2);
            }

            // 顶棚支柱
            ctx.fillStyle = '#888';
            ctx.fillRect(sp.x + 12, canopyY + canopyH, 4, 8);
            ctx.fillRect(sp.x + w - 16, canopyY + canopyH, 4, 8);

            // 加油机（3个）
            ctx.fillStyle = bld.pumpColor;
            const pumpW = 8, pumpH = 16;
            for (let i = 0; i < 3; i++) {
                const px = sp.x + 24 + i * (w - 48) / 2;
                ctx.fillRect(px, canopyY + canopyH + 4, pumpW, pumpH);
                // 加油机顶部（油枪位置）
                ctx.fillStyle = '#333';
                ctx.fillRect(px, canopyY + canopyH + 4, pumpW, 4);
                ctx.fillStyle = bld.pumpColor;
            }

            // 便利店（下半部分）
            const shopW = w * 0.5, shopH = h * 0.32;
            const shopX = sp.x + (w - shopW) / 2;
            const shopY = sp.y + h - shopH - 6;
            ctx.fillStyle = bld.shopColor;
            ctx.fillRect(shopX, shopY, shopW, shopH);

            // 便利店窗户
            ctx.fillStyle = '#87CEEB';
            ctx.fillRect(shopX + 6, shopY + 6, shopW - 12, shopH * 0.4);

            // 便利店门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(shopX + shopW * 0.3, shopY + shopH * 0.5, shopW * 0.4, shopH * 0.45);

            // 便利店屋顶
            ctx.fillStyle = bld.shopRoof;
            ctx.fillRect(shopX - 2, shopY, shopW + 4, 3);

            // 标识牌
            ctx.fillStyle = bld.signColor;
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 7);
            ctx.fillStyle = '#fff';
            ctx.fillRect(sp.x + w * 0.25, sp.y + 3, w * 0.5, 2);

        } else if (bld.bldVariant === 1) {
            // ---- 变体1：大型服务区加油站 ----
            // 中央便利店
            const shopW = w * 0.4, shopH = h * 0.55;
            const shopX = sp.x + (w - shopW) / 2;
            const shopY = sp.y + h - shopH - 6;
            ctx.fillStyle = bld.shopColor;
            ctx.fillRect(shopX, shopY, shopW, shopH);

            // 便利店细节
            ctx.fillStyle = '#87CEEB';
            ctx.fillRect(shopX + 5, shopY + 5, shopW - 10, shopH * 0.35);
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(shopX + shopW * 0.25, shopY + shopH * 0.45, shopW * 0.22, shopH * 0.5);
            ctx.fillRect(shopX + shopW * 0.55, shopY + shopH * 0.45, shopW * 0.22, shopH * 0.5);
            ctx.fillStyle = bld.shopRoof;
            ctx.fillRect(shopX - 2, shopY, shopW + 4, 3);

            // 左侧顶棚
            const lCanopyW = w * 0.28, canopyH = h * 0.4;
            ctx.fillStyle = bld.canopyColor;
            ctx.fillRect(sp.x + 4, sp.y + 10, lCanopyW, canopyH);
            ctx.fillStyle = bld.canopyStripe;
            for (let i = 0; i < 4; i++) {
                ctx.fillRect(sp.x + 4, sp.y + 10 + i * (canopyH / 4), lCanopyW, 2);
            }

            // 右侧顶棚
            ctx.fillStyle = bld.canopyColor;
            ctx.fillRect(sp.x + w - lCanopyW - 4, sp.y + 10, lCanopyW, canopyH);
            ctx.fillStyle = bld.canopyStripe;
            for (let i = 0; i < 4; i++) {
                ctx.fillRect(sp.x + w - lCanopyW - 4, sp.y + 10 + i * (canopyH / 4), lCanopyW, 2);
            }

            // 支柱
            ctx.fillStyle = '#888';
            ctx.fillRect(sp.x + 10, sp.y + 10 + canopyH, 4, 6);
            ctx.fillRect(sp.x + lCanopyW - 6, sp.y + 10 + canopyH, 4, 6);
            ctx.fillRect(sp.x + w - lCanopyW + 2, sp.y + 10 + canopyH, 4, 6);
            ctx.fillRect(sp.x + w - 14, sp.y + 10 + canopyH, 4, 6);

            // 加油机
            ctx.fillStyle = bld.pumpColor;
            const pumpH = 14;
            for (let side = 0; side < 2; side++) {
                const baseX = side === 0 ? sp.x + 8 : sp.x + w - lCanopyW;
                for (let i = 0; i < 2; i++) {
                    ctx.fillRect(baseX + 14 + i * 20, sp.y + 10 + canopyH + 4, 8, pumpH);
                }
            }

            // 标识牌
            ctx.fillStyle = bld.signColor;
            ctx.fillRect(sp.x + w * 0.15, sp.y + 3, w * 0.7, 8);

        } else {
            // ---- 变体2：现代简约加油站 ----
            // 大面积顶棚（覆盖大部分区域）
            const canopyY = sp.y + 6;
            const canopyH = h * 0.5;
            ctx.fillStyle = bld.canopyColor;
            ctx.fillRect(sp.x + 4, canopyY, w - 8, canopyH);

            // 顶棚边缘高光
            ctx.fillStyle = bld.canopyStripe;
            ctx.fillRect(sp.x + 4, canopyY, w - 8, 2);
            ctx.fillRect(sp.x + 4, canopyY + canopyH - 2, w - 8, 2);

            // 太阳能板纹理
            ctx.fillStyle = '#3d5a80';
            for (let i = 0; i < 4; i++) {
                ctx.fillRect(sp.x + 16, canopyY + 10 + i * (canopyH - 24) / 4, w - 32, 3);
            }

            // 支柱（4根）
            ctx.fillStyle = '#999';
            const pillarPositions = [0.15, 0.4, 0.6, 0.85];
            for (const pp of pillarPositions) {
                ctx.fillRect(sp.x + w * pp - 2, canopyY + canopyH, 4, 6);
            }

            // 加油机（4个，排列整齐）
            ctx.fillStyle = bld.pumpColor;
            const pumpW = 6, pumpH = 18;
            for (let i = 0; i < 4; i++) {
                const px = sp.x + 30 + i * (w - 60) / 3;
                ctx.fillRect(px, canopyY + canopyH + 4, pumpW, pumpH);
                ctx.fillStyle = '#333';
                ctx.fillRect(px - 1, canopyY + canopyH + 4, pumpW + 2, 3);
                ctx.fillStyle = bld.pumpColor;
            }

            // 便利店（后方角落）
            const shopW = w * 0.35, shopH = h * 0.3;
            const shopX = sp.x + w - shopW - 6;
            const shopY = sp.y + h - shopH - 6;
            ctx.fillStyle = bld.shopColor;
            ctx.fillRect(shopX, shopY, shopW, shopH);
            ctx.fillStyle = '#87CEEB';
            ctx.fillRect(shopX + 4, shopY + 4, shopW - 8, shopH * 0.35);
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(shopX + shopW * 0.3, shopY + shopH * 0.4, shopW * 0.4, shopH * 0.55);
            ctx.fillStyle = bld.shopRoof;
            ctx.fillRect(shopX - 1, shopY, shopW + 2, 2);

            // 标识牌
            ctx.fillStyle = bld.signColor;
            ctx.fillRect(sp.x + 10, sp.y + 2, w * 0.5, 6);
        }
    }

    // ============================================================
    // 2. 餐厅 (Restaurant) — 3个变体
    // ============================================================

    static _initRestaurant(building, variant) {
        const variants = [
            {
                // 变体0：小餐馆 — 主体建筑 + 遮阳棚 + 户外座位
                bodyColor: '#d4a574',
                roofColor: '#8B4513',
                awningColor: '#e74c3c',
                awningStripe: '#ffffff',
                tableColor: '#8B4513',
                chairColor: '#A0522D',
                windowColor: '#FFE4B5'
            },
            {
                // 变体1：大型餐厅 — 主体建筑 + 大户外用餐区
                bodyColor: '#c9a96e',
                roofColor: '#6B3A2A',
                awningColor: '#2ecc71',
                awningStripe: '#ffffff',
                tableColor: '#6B3A2A',
                chairColor: '#8B4513',
                windowColor: '#F0E68C'
            },
            {
                // 变体2：快餐店 — 小建筑 + 得来速车道
                bodyColor: '#f5cba7',
                roofColor: '#c0392b',
                awningColor: '#f39c12',
                awningStripe: '#ffffff',
                tableColor: '#c0392b',
                chairColor: '#e74c3c',
                windowColor: '#FFE4B5'
            }
        ];
        Object.assign(building, variants[variant]);
    }

    static _renderRestaurant(ctx, bld, sp) {
        const { w, h } = bld;

        if (bld.bldVariant === 0) {
            // ---- 变体0：小餐馆 ----
            // 主体建筑
            const bodyW = w * 0.65, bodyH = h * 0.55;
            const bodyX = sp.x + 6;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 窗户
            ctx.fillStyle = bld.windowColor;
            ctx.fillRect(bodyX + 8, bodyY + 8, bodyW * 0.35, bodyH * 0.3);
            ctx.fillRect(bodyX + bodyW * 0.55, bodyY + 8, bodyW * 0.35, bodyH * 0.3);

            // 门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.35, bodyY + bodyH * 0.2, bodyW * 0.3, bodyH * 0.75);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 3);

            // 遮阳棚（户外用餐区）
            const awningY = sp.y + 8, awningW = w * 0.55, awningH = h * 0.25;
            const awningX = sp.x + w - awningW - 6;
            ctx.fillStyle = bld.awningColor;
            ctx.fillRect(awningX, awningY, awningW, awningH);

            // 遮阳棚条纹
            ctx.fillStyle = bld.awningStripe;
            for (let i = 0; i < 5; i++) {
                ctx.fillRect(awningX, awningY + i * (awningH / 5), awningW, 2);
            }

            // 户外桌椅
            for (let i = 0; i < 3; i++) {
                const tx = awningX + 10 + i * (awningW - 20) / 2;
                const ty = awningY + awningH + 8;
                ctx.fillStyle = bld.tableColor;
                ctx.fillRect(tx, ty, 10, 6);
                ctx.fillStyle = bld.chairColor;
                ctx.fillRect(tx - 4, ty + 2, 4, 4);
                ctx.fillRect(tx + 10, ty + 2, 4, 4);
            }

            // 招牌
            ctx.fillStyle = bld.awningColor;
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 7);
            ctx.fillStyle = '#fff';
            ctx.fillRect(sp.x + w * 0.25, sp.y + 3, w * 0.5, 2);

        } else if (bld.bldVariant === 1) {
            // ---- 变体1：大型餐厅 ----
            // 主体建筑
            const bodyW = w * 0.7, bodyH = h * 0.5;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 大窗户
            ctx.fillStyle = bld.windowColor;
            ctx.fillRect(bodyX + 8, bodyY + 8, bodyW * 0.28, bodyH * 0.35);
            ctx.fillRect(bodyX + bodyW * 0.38, bodyY + 8, bodyW * 0.24, bodyH * 0.35);
            ctx.fillRect(bodyX + bodyW * 0.66, bodyY + 8, bodyW * 0.28, bodyH * 0.35);

            // 双门入口
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.2, bodyY + bodyH * 0.4, bodyW * 0.25, bodyH * 0.55);
            ctx.fillRect(bodyX + bodyW * 0.55, bodyY + bodyH * 0.4, bodyW * 0.25, bodyH * 0.55);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 4);

            // 户外用餐区（遮阳棚）
            const patioW = w * 0.75, patioH = h * 0.22;
            const patioX = sp.x + (w - patioW) / 2;
            const patioY = sp.y + 8;
            ctx.fillStyle = bld.awningColor;
            ctx.fillRect(patioX, patioY, patioW, patioH);
            ctx.fillStyle = bld.awningStripe;
            for (let i = 0; i < 4; i++) {
                ctx.fillRect(patioX, patioY + i * (patioH / 4), patioW, 2);
            }

            // 多张户外桌椅
            for (let row = 0; row < 2; row++) {
                for (let col = 0; col < 4; col++) {
                    const tx = patioX + 10 + col * (patioW - 20) / 3;
                    const ty = patioY + patioH + 4 + row * 18;
                    ctx.fillStyle = bld.tableColor;
                    ctx.fillRect(tx, ty, 8, 5);
                    ctx.fillStyle = bld.chairColor;
                    ctx.fillRect(tx - 3, ty + 2, 3, 3);
                    ctx.fillRect(tx + 8, ty + 2, 3, 3);
                }
            }

            // 招牌
            ctx.fillStyle = bld.awningColor;
            ctx.fillRect(sp.x + w * 0.15, sp.y + 2, w * 0.7, 8);

        } else {
            // ---- 变体2：快餐店 + 得来速 ----
            // 主体建筑（小）
            const bodyW = w * 0.45, bodyH = h * 0.45;
            const bodyX = sp.x + 8;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 窗户
            ctx.fillStyle = bld.windowColor;
            ctx.fillRect(bodyX + 6, bodyY + 6, bodyW - 12, bodyH * 0.3);

            // 取餐窗口
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW - 14, bodyY + bodyH * 0.4, 10, bodyH * 0.3);

            // 门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + 8, bodyY + bodyH * 0.4, bodyW * 0.35, bodyH * 0.55);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 3);

            // 得来速车道（环绕建筑的灰色车道）
            ctx.fillStyle = '#555';
            // 右侧车道
            ctx.fillRect(sp.x + bodyX + bodyW - sp.x + 4, sp.y + 6, 14, h - 12);
            // 上方车道
            ctx.fillRect(sp.x + bodyX + bodyW - sp.x + 4, sp.y + 6, w - (bodyX + bodyW - sp.x) - 8, 14);

            // 得来速菜单牌
            ctx.fillStyle = '#e74c3c';
            ctx.fillRect(sp.x + bodyX + bodyW - sp.x + 8, sp.y + 24, 8, 12);

            // 遮阳棚
            const awningW = w * 0.4, awningH = h * 0.18;
            const awningX = sp.x + w - awningW - 6;
            const awningY = sp.y + 30;
            ctx.fillStyle = bld.awningColor;
            ctx.fillRect(awningX, awningY, awningW, awningH);
            ctx.fillStyle = bld.awningStripe;
            for (let i = 0; i < 3; i++) {
                ctx.fillRect(awningX, awningY + i * (awningH / 3), awningW, 2);
            }

            // 招牌
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(sp.x + 6, sp.y + 2, w * 0.5, 7);
            ctx.fillStyle = '#fff';
            ctx.fillRect(sp.x + 8, sp.y + 3, w * 0.46, 2);
        }
    }

    // ============================================================
    // 3. 酒店 (Hotel) — 3个变体
    // ============================================================

    static _initHotel(building, variant) {
        const variants = [
            {
                // 变体0：高层酒店 — 许多窗户，门廊入口
                bodyColor: '#d5c4a1',
                roofColor: '#5C4033',
                windowColor: '#FFE4B5',
                entranceColor: '#8B4513',
                signColor: '#c0392b'
            },
            {
                // 变体1：汽车旅馆 — 长条形，多个房门
                bodyColor: '#e8dcc8',
                roofColor: '#6B3A2A',
                windowColor: '#87CEEB',
                entranceColor: '#A0522D',
                signColor: '#2980b9'
            },
            {
                // 变体2：豪华酒店 — 大型建筑 + 泳池/花园
                bodyColor: '#f0e6d3',
                roofColor: '#4A3728',
                windowColor: '#F0E68C',
                entranceColor: '#8B4513',
                signColor: '#8e44ad'
            }
        ];
        Object.assign(building, variants[variant]);
    }

    static _renderHotel(ctx, bld, sp) {
        const { w, h } = bld;

        if (bld.bldVariant === 0) {
            // ---- 变体0：高层酒店 ----
            // 主体建筑（占大部分面积）
            const bodyW = w * 0.75, bodyH = h * 0.7;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 多排窗户（模拟高层）
            const winCols = 3, winRows = 5;
            const winW = (bodyW - 16) / winCols;
            const winH = (bodyH - 12) / winRows;
            for (let wy = 0; wy < winRows; wy++) {
                for (let wx = 0; wx < winCols; wx++) {
                    const lit = (wx + wy) % 3 !== 0;
                    ctx.fillStyle = lit ? bld.windowColor : '#2a2a2a';
                    ctx.fillRect(
                        bodyX + 6 + wx * winW,
                        bodyY + 6 + wy * winH,
                        winW - 3, winH - 3
                    );
                }
            }

            // 入口门廊
            const entranceW = bodyW * 0.35, entranceH = bodyH * 0.2;
            const entranceX = bodyX + (bodyW - entranceW) / 2;
            const entranceY = bodyY - entranceH;
            ctx.fillStyle = bld.entranceColor;
            ctx.fillRect(entranceX, entranceY, entranceW, entranceH);

            // 门廊屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(entranceX - 3, entranceY, entranceW + 6, 3);

            // 门廊柱子
            ctx.fillStyle = '#d5c4a1';
            ctx.fillRect(entranceX + 4, entranceY + 4, 3, entranceH - 4);
            ctx.fillRect(entranceX + entranceW - 7, entranceY + 4, 3, entranceH - 4);

            // 旋转门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(entranceX + entranceW * 0.35, entranceY + 6, entranceW * 0.3, entranceH - 6);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 4);

            // 酒店招牌
            ctx.fillStyle = bld.signColor;
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 8);
            ctx.fillStyle = '#fff';
            ctx.fillRect(sp.x + w * 0.25, sp.y + 3, w * 0.5, 2);

        } else if (bld.bldVariant === 1) {
            // ---- 变体1：汽车旅馆 ----
            // 长条形建筑
            const bodyW = w * 0.85, bodyH = h * 0.45;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 多个房间：窗户 + 门交替
            const roomCount = 5;
            const roomW = bodyW / roomCount;
            for (let i = 0; i < roomCount; i++) {
                const rx = bodyX + roomW * i;
                // 窗户
                ctx.fillStyle = bld.windowColor;
                ctx.fillRect(rx + 4, bodyY + 4, roomW - 8, bodyH * 0.35);
                // 房门
                ctx.fillStyle = bld.entranceColor;
                ctx.fillRect(rx + roomW * 0.2, bodyY + bodyH * 0.4, roomW * 0.6, bodyH * 0.55);
                // 门牌号
                ctx.fillStyle = '#FFD700';
                ctx.fillRect(rx + roomW * 0.35, bodyY + bodyH * 0.45, roomW * 0.3, 3);
            }

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 3);

            // 停车场标志
            ctx.fillStyle = '#555';
            const parkingW = w * 0.6, parkingH = h * 0.2;
            const parkingX = sp.x + (w - parkingW) / 2;
            const parkingY = sp.y + 8;
            ctx.fillRect(parkingX, parkingY, parkingW, parkingH);

            // 停车位标线
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            for (let i = 1; i < 4; i++) {
                const lx = parkingX + i * (parkingW / 4);
                ctx.beginPath();
                ctx.moveTo(lx, parkingY + 4);
                ctx.lineTo(lx, parkingY + parkingH - 4);
                ctx.stroke();
            }

            // 招牌
            ctx.fillStyle = bld.signColor;
            ctx.fillRect(sp.x + w * 0.1, sp.y + 2, w * 0.8, 7);

        } else {
            // ---- 变体2：豪华酒店 ----
            // 主体建筑
            const bodyW = w * 0.7, bodyH = h * 0.55;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 窗户（整齐排列）
            const winCols = 3, winRows = 4;
            const winW = (bodyW - 16) / winCols;
            const winH = (bodyH - 12) / winRows;
            for (let wy = 0; wy < winRows; wy++) {
                for (let wx = 0; wx < winCols; wx++) {
                    ctx.fillStyle = bld.windowColor;
                    ctx.fillRect(
                        bodyX + 6 + wx * winW,
                        bodyY + 6 + wy * winH,
                        winW - 3, winH - 3
                    );
                }
            }

            // 豪华入口 — 弧形门廊
            const entranceW = bodyW * 0.4, entranceH = bodyH * 0.25;
            const entranceX = bodyX + (bodyW - entranceW) / 2;
            const entranceY = bodyY - entranceH;
            ctx.fillStyle = bld.entranceColor;
            ctx.fillRect(entranceX, entranceY, entranceW, entranceH);

            // 弧形门廊顶
            ctx.fillStyle = bld.roofColor;
            ctx.beginPath();
            ctx.arc(entranceX + entranceW / 2, entranceY, entranceW / 2 + 3, Math.PI, 0);
            ctx.fill();

            // 柱子
            ctx.fillStyle = '#f0e6d3';
            ctx.fillRect(entranceX + 6, entranceY + 4, 3, entranceH - 4);
            ctx.fillRect(entranceX + entranceW - 9, entranceY + 4, 3, entranceH - 4);

            // 旋转门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(entranceX + entranceW * 0.3, entranceY + 6, entranceW * 0.4, entranceH - 6);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 4);

            // 泳池（左侧）
            ctx.fillStyle = '#5DADE2';
            const poolW = w * 0.2, poolH = h * 0.3;
            const poolX = sp.x + 6;
            const poolY = sp.y + 10;
            ctx.fillRect(poolX, poolY, poolW, poolH);
            // 泳池边框
            ctx.strokeStyle = '#2980b9';
            ctx.lineWidth = 1;
            ctx.strokeRect(poolX, poolY, poolW, poolH);

            // 花园（右侧）
            ctx.fillStyle = '#7DCEA0';
            const gardenW = w * 0.2, gardenH = h * 0.3;
            const gardenX = sp.x + w - gardenW - 6;
            const gardenY = sp.y + 10;
            ctx.fillRect(gardenX, gardenY, gardenW, gardenH);
            // 花朵
            ctx.fillStyle = '#e74c3c';
            ctx.beginPath();
            ctx.arc(gardenX + 8, gardenY + 8, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#f39c12';
            ctx.beginPath();
            ctx.arc(gardenX + gardenW - 8, gardenY + gardenH - 8, 3, 0, Math.PI * 2);
            ctx.fill();

            // 招牌
            ctx.fillStyle = bld.signColor;
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 8);
        }
    }

    // ============================================================
    // 4. 图书馆 (Library) — 3个变体
    // ============================================================

    static _initLibrary(building, variant) {
        const variants = [
            {
                // 变体0：古典图书馆 — 柱子 + 台阶 + 大窗户
                bodyColor: '#c4b5a5',
                roofColor: '#5C4033',
                columnColor: '#e8dcc8',
                windowColor: '#FFE4B5',
                stepColor: '#b0a090'
            },
            {
                // 变体1：现代图书馆 — 大面积玻璃幕墙
                bodyColor: '#d5d5d5',
                roofColor: '#4A4A4A',
                columnColor: '#bdc3c7',
                windowColor: '#87CEEB',
                stepColor: '#c0c0c0'
            },
            {
                // 变体2：社区图书馆 — 小型建筑 + 小花园
                bodyColor: '#e8d5b7',
                roofColor: '#8B4513',
                columnColor: '#d5c4a1',
                windowColor: '#F0E68C',
                stepColor: '#c8b898'
            }
        ];
        Object.assign(building, variants[variant]);
    }

    static _renderLibrary(ctx, bld, sp) {
        const { w, h } = bld;

        if (bld.bldVariant === 0) {
            // ---- 变体0：古典图书馆 ----
            // 台阶
            const stepW = w * 0.7, stepH = h * 0.12;
            const stepX = sp.x + (w - stepW) / 2;
            const stepY = sp.y + h - stepH - 6;
            for (let s = 0; s < 3; s++) {
                const sy = stepY + s * (stepH / 3);
                const sw = stepW - s * 8;
                ctx.fillStyle = bld.stepColor;
                ctx.fillRect(stepX + (stepW - sw) / 2, sy, sw, stepH / 3 + 1);
            }

            // 主体建筑
            const bodyW = w * 0.7, bodyH = h * 0.55;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = stepY - bodyH;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 柱子（4根）
            const colW = 5, colH = bodyH * 0.7;
            const colSpacing = (bodyW - 16) / 3;
            for (let i = 0; i < 4; i++) {
                const cx = bodyX + 6 + i * colSpacing;
                ctx.fillStyle = bld.columnColor;
                ctx.fillRect(cx, bodyY + bodyH * 0.15, colW, colH);
                // 柱头
                ctx.fillStyle = bld.roofColor;
                ctx.fillRect(cx - 1, bodyY + bodyH * 0.15, colW + 2, 2);
            }

            // 大窗户（在柱子之间）
            ctx.fillStyle = bld.windowColor;
            for (let i = 0; i < 3; i++) {
                const wx = bodyX + 14 + i * colSpacing;
                ctx.fillRect(wx, bodyY + bodyH * 0.25, colSpacing - 12, bodyH * 0.45);
            }

            // 门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.35, bodyY + bodyH * 0.55, bodyW * 0.3, bodyH * 0.4);

            // 三角屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.beginPath();
            ctx.moveTo(bodyX - 4, bodyY + 4);
            ctx.lineTo(bodyX + bodyW / 2, bodyY - 14);
            ctx.lineTo(bodyX + bodyW + 4, bodyY + 4);
            ctx.closePath();
            ctx.fill();
            ctx.strokeStyle = '#3a2a1a';
            ctx.lineWidth = 1;
            ctx.stroke();

            // 装饰线条
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 2);

            // 招牌
            ctx.fillStyle = '#8B4513';
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 7);

        } else if (bld.bldVariant === 1) {
            // ---- 变体1：现代图书馆 ----
            // 主体建筑（不规则形状，玻璃幕墙）
            const bodyW = w * 0.75, bodyH = h * 0.6;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 大面积玻璃幕墙
            ctx.fillStyle = bld.windowColor;
            ctx.fillRect(bodyX + 6, bodyY + 6, bodyW - 12, bodyH * 0.5);

            // 玻璃幕墙分隔线
            ctx.strokeStyle = '#999';
            ctx.lineWidth = 1;
            for (let i = 1; i < 4; i++) {
                const lx = bodyX + i * (bodyW / 4);
                ctx.beginPath();
                ctx.moveTo(lx, bodyY + 6);
                ctx.lineTo(lx, bodyY + 6 + bodyH * 0.5);
                ctx.stroke();
            }
            for (let i = 1; i < 3; i++) {
                const ly = bodyY + 6 + i * (bodyH * 0.5 / 3);
                ctx.beginPath();
                ctx.moveTo(bodyX + 6, ly);
                ctx.lineTo(bodyX + bodyW - 6, ly);
                ctx.stroke();
            }

            // 入口
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.35, bodyY + bodyH * 0.55, bodyW * 0.3, bodyH * 0.4);

            // 屋顶（平顶）
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 3);

            // 突出部分（阅览室延伸）
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(sp.x + 4, sp.y + 8, bodyX - sp.x, bodyH * 0.4);
            ctx.fillStyle = bld.windowColor;
            ctx.fillRect(sp.x + 6, sp.y + 10, bodyX - sp.x - 4, bodyH * 0.4 - 4);

            // 招牌
            ctx.fillStyle = '#4A4A4A';
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 7);

        } else {
            // ---- 变体2：社区图书馆 ----
            // 主体建筑
            const bodyW = w * 0.6, bodyH = h * 0.5;
            const bodyX = sp.x + 8;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 窗户
            ctx.fillStyle = bld.windowColor;
            ctx.fillRect(bodyX + 6, bodyY + 6, bodyW * 0.38, bodyH * 0.35);
            ctx.fillRect(bodyX + bodyW * 0.56, bodyY + 6, bodyW * 0.38, bodyH * 0.35);

            // 门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.35, bodyY + bodyH * 0.4, bodyW * 0.3, bodyH * 0.55);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 3);

            // 小花园（右侧）
            ctx.fillStyle = '#7DCEA0';
            const gardenW = w * 0.3, gardenH = h * 0.35;
            const gardenX = sp.x + w - gardenW - 6;
            const gardenY = sp.y + h - gardenH - 6;
            ctx.fillRect(gardenX, gardenY, gardenW, gardenH);

            // 花园小径
            ctx.fillStyle = '#c8b898';
            ctx.fillRect(gardenX + gardenW * 0.3, gardenY, 4, gardenH);

            // 花朵
            ctx.fillStyle = '#e74c3c';
            ctx.beginPath();
            ctx.arc(gardenX + 8, gardenY + 8, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#f39c12';
            ctx.beginPath();
            ctx.arc(gardenX + gardenW - 8, gardenY + gardenH - 8, 3, 0, Math.PI * 2);
            ctx.fill();
            ctx.fillStyle = '#9b59b6';
            ctx.beginPath();
            ctx.arc(gardenX + 8, gardenY + gardenH - 8, 3, 0, Math.PI * 2);
            ctx.fill();

            // 长椅
            ctx.fillStyle = '#8B4513';
            ctx.fillRect(gardenX + 4, gardenY + gardenH * 0.5, gardenW - 8, 4);

            // 招牌
            ctx.fillStyle = '#8B4513';
            ctx.fillRect(sp.x + w * 0.25, sp.y + 2, w * 0.5, 6);
        }
    }

    // ============================================================
    // 5. 便利店 (Convenience Store) — 3个变体
    // ============================================================

    static _initConvenienceStore(building, variant) {
        const variants = [
            {
                // 变体0：街角便利店 — 小建筑 + 遮阳棚
                bodyColor: '#ecf0f1',
                roofColor: '#7f8c8d',
                awningColor: '#e74c3c',
                awningStripe: '#ffffff',
                windowColor: '#87CEEB',
                signColor: '#e74c3c'
            },
            {
                // 变体1：现代便利店 — 玻璃门面 + 明亮灯光
                bodyColor: '#f5f5f5',
                roofColor: '#95a5a6',
                awningColor: '#27ae60',
                awningStripe: '#ffffff',
                windowColor: '#AED6F1',
                signColor: '#27ae60'
            },
            {
                // 变体2：小型超市 — 稍大建筑 + 停车场
                bodyColor: '#e8e8e8',
                roofColor: '#7f8c8d',
                awningColor: '#2980b9',
                awningStripe: '#ffffff',
                windowColor: '#87CEEB',
                signColor: '#2980b9'
            }
        ];
        Object.assign(building, variants[variant]);
    }

    static _renderConvenienceStore(ctx, bld, sp) {
        const { w, h } = bld;

        if (bld.bldVariant === 0) {
            // ---- 变体0：街角便利店 ----
            // 主体建筑
            const bodyW = w * 0.6, bodyH = h * 0.5;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 大玻璃窗
            ctx.fillStyle = bld.windowColor;
            ctx.fillRect(bodyX + 4, bodyY + 4, bodyW - 8, bodyH * 0.4);

            // 玻璃反光
            ctx.fillStyle = 'rgba(255,255,255,0.3)';
            ctx.fillRect(bodyX + 4, bodyY + 4, bodyW * 0.3, bodyH * 0.4);

            // 门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.35, bodyY + bodyH * 0.45, bodyW * 0.3, bodyH * 0.5);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 3);

            // 遮阳棚
            const awningW = bodyW + 16, awningH = h * 0.15;
            const awningX = bodyX - 8;
            const awningY = bodyY - awningH;
            ctx.fillStyle = bld.awningColor;
            ctx.fillRect(awningX, awningY, awningW, awningH);
            ctx.fillStyle = bld.awningStripe;
            for (let i = 0; i < 4; i++) {
                ctx.fillRect(awningX, awningY + i * (awningH / 4), awningW, 2);
            }

            // 招牌
            ctx.fillStyle = bld.signColor;
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 8);
            ctx.fillStyle = '#fff';
            ctx.fillRect(sp.x + w * 0.25, sp.y + 3, w * 0.5, 2);

        } else if (bld.bldVariant === 1) {
            // ---- 变体1：现代便利店 ----
            // 主体建筑
            const bodyW = w * 0.65, bodyH = h * 0.5;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 大面积玻璃门面
            ctx.fillStyle = bld.windowColor;
            ctx.fillRect(bodyX + 4, bodyY + 4, bodyW - 8, bodyH * 0.5);

            // 玻璃反光效果
            ctx.fillStyle = 'rgba(255,255,255,0.4)';
            ctx.fillRect(bodyX + 4, bodyY + 4, bodyW * 0.25, bodyH * 0.5);

            // 滑动门
            ctx.fillStyle = '#bdc3c7';
            ctx.fillRect(bodyX + bodyW * 0.3, bodyY + bodyH * 0.55, bodyW * 0.4, bodyH * 0.4);
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.35, bodyY + bodyH * 0.55, bodyW * 0.14, bodyH * 0.4);
            ctx.fillRect(bodyX + bodyW * 0.51, bodyY + bodyH * 0.55, bodyW * 0.14, bodyH * 0.4);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 3);

            // 发光招牌
            ctx.fillStyle = bld.signColor;
            ctx.fillRect(sp.x + w * 0.15, sp.y + 2, w * 0.7, 9);
            ctx.fillStyle = '#fff';
            ctx.fillRect(sp.x + w * 0.2, sp.y + 3, w * 0.6, 3);

            // 灯光效果（发光点）
            ctx.fillStyle = '#FFD700';
            ctx.beginPath();
            ctx.arc(sp.x + w * 0.15, sp.y + 5, 2, 0, Math.PI * 2);
            ctx.fill();
            ctx.beginPath();
            ctx.arc(sp.x + w * 0.85, sp.y + 5, 2, 0, Math.PI * 2);
            ctx.fill();

        } else {
            // ---- 变体2：小型超市 ----
            // 主体建筑（稍大）
            const bodyW = w * 0.7, bodyH = h * 0.5;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 窗户（分两段）
            ctx.fillStyle = bld.windowColor;
            ctx.fillRect(bodyX + 4, bodyY + 4, bodyW * 0.42, bodyH * 0.35);
            ctx.fillRect(bodyX + bodyW * 0.54, bodyY + 4, bodyW * 0.42, bodyH * 0.35);

            // 双门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.2, bodyY + bodyH * 0.4, bodyW * 0.25, bodyH * 0.55);
            ctx.fillRect(bodyX + bodyW * 0.55, bodyY + bodyH * 0.4, bodyW * 0.25, bodyH * 0.55);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 3);

            // 遮阳棚
            const awningW = bodyW + 10, awningH = h * 0.12;
            const awningX = bodyX - 5;
            const awningY = bodyY - awningH + 4;
            ctx.fillStyle = bld.awningColor;
            ctx.fillRect(awningX, awningY, awningW, awningH);
            ctx.fillStyle = bld.awningStripe;
            for (let i = 0; i < 3; i++) {
                ctx.fillRect(awningX, awningY + i * (awningH / 3), awningW, 2);
            }

            // 停车场
            ctx.fillStyle = '#666';
            const parkingW = w * 0.5, parkingH = h * 0.18;
            const parkingX = sp.x + (w - parkingW) / 2;
            const parkingY = sp.y + 8;
            ctx.fillRect(parkingX, parkingY, parkingW, parkingH);

            // 停车位标线
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            for (let i = 1; i < 3; i++) {
                const lx = parkingX + i * (parkingW / 3);
                ctx.beginPath();
                ctx.moveTo(lx, parkingY + 3);
                ctx.lineTo(lx, parkingY + parkingH - 3);
                ctx.stroke();
            }

            // 招牌
            ctx.fillStyle = bld.signColor;
            ctx.fillRect(sp.x + w * 0.15, sp.y + 2, w * 0.7, 8);
        }
    }

    // ============================================================
    // 6. 医院 (Hospital) — 3个变体
    // ============================================================

    static _initHospital(building, variant) {
        const variants = [
            {
                // 变体0：大型医院 — 主楼 + 翼楼 + 红十字
                bodyColor: '#f5f5f0',
                roofColor: '#7f8c8d',
                wingColor: '#e8e8e0',
                windowColor: '#87CEEB',
                crossColor: '#e74c3c',
                signColor: '#2980b9'
            },
            {
                // 变体1：诊所 — 小型建筑 + 十字标志
                bodyColor: '#f0f0e8',
                roofColor: '#8B4513',
                wingColor: '#e8e8d8',
                windowColor: '#AED6F1',
                crossColor: '#27ae60',
                signColor: '#27ae60'
            },
            {
                // 变体2：现代医疗中心 — 多层 + 玻璃幕墙 + 直升机坪
                bodyColor: '#e8e8e8',
                roofColor: '#4A4A4A',
                wingColor: '#ddd',
                windowColor: '#87CEEB',
                crossColor: '#e74c3c',
                signColor: '#e74c3c'
            }
        ];
        Object.assign(building, variants[variant]);
    }

    static _renderHospital(ctx, bld, sp) {
        const { w, h } = bld;

        if (bld.bldVariant === 0) {
            // ---- 变体0：大型医院 ----
            // 主楼
            const mainW = w * 0.45, mainH = h * 0.6;
            const mainX = sp.x + (w - mainW) / 2;
            const mainY = sp.y + h - mainH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(mainX, mainY, mainW, mainH);

            // 左翼楼
            const wingW = w * 0.22, wingH = h * 0.4;
            ctx.fillStyle = bld.wingColor;
            ctx.fillRect(mainX - wingW, mainY + mainH * 0.2, wingW, wingH);
            // 右翼楼
            ctx.fillRect(mainX + mainW, mainY + mainH * 0.2, wingW, wingH);

            // 窗户（主楼）
            const winCols = 2, winRows = 4;
            const winW = (mainW - 12) / winCols;
            const winH = (mainH - 12) / winRows;
            for (let wy = 0; wy < winRows; wy++) {
                for (let wx = 0; wx < winCols; wx++) {
                    ctx.fillStyle = bld.windowColor;
                    ctx.fillRect(
                        mainX + 4 + wx * winW,
                        mainY + 4 + wy * winH,
                        winW - 3, winH - 3
                    );
                }
            }

            // 翼楼窗户
            for (let wy = 0; wy < 3; wy++) {
                ctx.fillStyle = bld.windowColor;
                ctx.fillRect(mainX - wingW + 4, mainY + mainH * 0.2 + 4 + wy * (wingH - 12) / 3, wingW - 8, (wingH - 12) / 3 - 3);
                ctx.fillRect(mainX + mainW + 4, mainY + mainH * 0.2 + 4 + wy * (wingH - 12) / 3, wingW - 8, (wingH - 12) / 3 - 3);
            }

            // 主入口
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(mainX + mainW * 0.3, mainY + mainH * 0.55, mainW * 0.4, mainH * 0.4);

            // 红十字标志（屋顶）
            ctx.fillStyle = bld.crossColor;
            const crossX = mainX + mainW / 2 - 5;
            const crossY = mainY - 12;
            ctx.fillRect(crossX, crossY - 6, 10, 18);  // 竖
            ctx.fillRect(crossX - 6, crossY, 22, 6);   // 横

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(mainX - 2, mainY, mainW + 4, 3);

            // 急诊入口
            ctx.fillStyle = bld.crossColor;
            ctx.fillRect(mainX - wingW + 4, mainY + mainH * 0.2 - 4, wingW - 8, 3);

            // 招牌
            ctx.fillStyle = bld.signColor;
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 7);

        } else if (bld.bldVariant === 1) {
            // ---- 变体1：诊所 ----
            // 主体建筑
            const bodyW = w * 0.6, bodyH = h * 0.5;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 窗户
            ctx.fillStyle = bld.windowColor;
            ctx.fillRect(bodyX + 6, bodyY + 6, bodyW * 0.38, bodyH * 0.35);
            ctx.fillRect(bodyX + bodyW * 0.56, bodyY + 6, bodyW * 0.38, bodyH * 0.35);

            // 门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.35, bodyY + bodyH * 0.4, bodyW * 0.3, bodyH * 0.55);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 3);

            // 十字标志
            ctx.fillStyle = bld.crossColor;
            const crossX = bodyX + bodyW / 2 - 4;
            const crossY = bodyY - 10;
            ctx.fillRect(crossX, crossY - 5, 8, 15);   // 竖
            ctx.fillRect(crossX - 5, crossY, 18, 5);    // 横

            // 小停车场
            ctx.fillStyle = '#666';
            ctx.fillRect(sp.x + 6, sp.y + 8, w * 0.35, h * 0.15);
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(sp.x + 6 + (w * 0.35) / 2, sp.y + 8);
            ctx.lineTo(sp.x + 6 + (w * 0.35) / 2, sp.y + 8 + h * 0.15);
            ctx.stroke();

            // 招牌
            ctx.fillStyle = bld.signColor;
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 6);

        } else {
            // ---- 变体2：现代医疗中心 ----
            // 主楼
            const mainW = w * 0.5, mainH = h * 0.55;
            const mainX = sp.x + (w - mainW) / 2;
            const mainY = sp.y + h - mainH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(mainX, mainY, mainW, mainH);

            // 玻璃幕墙
            ctx.fillStyle = bld.windowColor;
            ctx.fillRect(mainX + 6, mainY + 6, mainW - 12, mainH * 0.4);
            // 玻璃分隔线
            ctx.strokeStyle = '#aaa';
            ctx.lineWidth = 1;
            for (let i = 1; i < 3; i++) {
                const lx = mainX + i * (mainW / 3);
                ctx.beginPath();
                ctx.moveTo(lx, mainY + 6);
                ctx.lineTo(lx, mainY + 6 + mainH * 0.4);
                ctx.stroke();
            }

            // 入口
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(mainX + mainW * 0.3, mainY + mainH * 0.45, mainW * 0.4, mainH * 0.5);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(mainX - 2, mainY, mainW + 4, 3);

            // 红十字
            ctx.fillStyle = bld.crossColor;
            const crossX = mainX + mainW / 2 - 5;
            const crossY = mainY - 12;
            ctx.fillRect(crossX, crossY - 6, 10, 18);
            ctx.fillRect(crossX - 6, crossY, 22, 6);

            // 直升机停机坪
            ctx.fillStyle = '#999';
            const padX = sp.x + w - 30;
            const padY = sp.y + 8;
            ctx.beginPath();
            ctx.arc(padX, padY, 14, 0, Math.PI * 2);
            ctx.fill();
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(padX, padY, 14, 0, Math.PI * 2);
            ctx.stroke();
            // H标志
            ctx.fillStyle = '#e74c3c';
            ctx.fillRect(padX - 3, padY - 6, 6, 12);
            ctx.fillRect(padX - 6, padY - 1, 12, 3);

            // 招牌
            ctx.fillStyle = bld.signColor;
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 7);
        }
    }

    // ============================================================
    // 7. 学校 (School) — 3个变体
    // ============================================================

    static _initSchool(building, variant) {
        const variants = [
            {
                // 变体0：小学 — 主教学楼 + 操场 + 旗杆
                bodyColor: '#e8c9a0',
                roofColor: '#c0392b',
                windowColor: '#87CEEB',
                playgroundColor: '#c0392b',
                trackColor: '#e67e22',
                flagColor: '#e74c3c'
            },
            {
                // 变体1：中学 — 大型建筑 + 运动场
                bodyColor: '#d5c4a1',
                roofColor: '#8B4513',
                windowColor: '#AED6F1',
                playgroundColor: '#27ae60',
                trackColor: '#e67e22',
                flagColor: '#e74c3c'
            },
            {
                // 变体2：校园 — 多栋建筑 + 跑道 + 绿化
                bodyColor: '#f0e6d3',
                roofColor: '#5C4033',
                windowColor: '#FFE4B5',
                playgroundColor: '#2ecc71',
                trackColor: '#c0392b',
                flagColor: '#e74c3c'
            }
        ];
        Object.assign(building, variants[variant]);
    }

    static _renderSchool(ctx, bld, sp) {
        const { w, h } = bld;

        if (bld.bldVariant === 0) {
            // ---- 变体0：小学 ----
            // 操场（下半部分）
            const pgW = w * 0.7, pgH = h * 0.35;
            const pgX = sp.x + (w - pgW) / 2;
            const pgY = sp.y + h - pgH - 6;
            ctx.fillStyle = bld.playgroundColor;
            ctx.fillRect(pgX, pgY, pgW, pgH);

            // 操场标线
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.strokeRect(pgX + 6, pgY + 6, pgW - 12, pgH - 12);
            ctx.setLineDash([]);

            // 教学楼
            const bodyW = w * 0.65, bodyH = h * 0.35;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = pgY - bodyH;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 窗户
            const winCols = 5, winRows = 2;
            const winW = (bodyW - 12) / winCols;
            const winH = (bodyH - 10) / winRows;
            for (let wy = 0; wy < winRows; wy++) {
                for (let wx = 0; wx < winCols; wx++) {
                    ctx.fillStyle = bld.windowColor;
                    ctx.fillRect(
                        bodyX + 4 + wx * winW,
                        bodyY + 4 + wy * winH,
                        winW - 3, winH - 3
                    );
                }
            }

            // 门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.35, bodyY + bodyH * 0.4, bodyW * 0.3, bodyH * 0.55);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 3);

            // 旗杆
            ctx.fillStyle = '#888';
            ctx.fillRect(sp.x + 20, sp.y + 4, 2, bodyY - sp.y - 4);
            // 旗帜
            ctx.fillStyle = bld.flagColor;
            ctx.beginPath();
            ctx.moveTo(sp.x + 22, sp.y + 4);
            ctx.lineTo(sp.x + 34, sp.y + 10);
            ctx.lineTo(sp.x + 22, sp.y + 16);
            ctx.fill();

            // 招牌
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 6);

        } else if (bld.bldVariant === 1) {
            // ---- 变体1：中学 ----
            // 主教学楼
            const bodyW = w * 0.7, bodyH = h * 0.45;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 窗户
            const winCols = 4, winRows = 3;
            const winW = (bodyW - 12) / winCols;
            const winH = (bodyH - 10) / winRows;
            for (let wy = 0; wy < winRows; wy++) {
                for (let wx = 0; wx < winCols; wx++) {
                    ctx.fillStyle = bld.windowColor;
                    ctx.fillRect(
                        bodyX + 4 + wx * winW,
                        bodyY + 4 + wy * winH,
                        winW - 3, winH - 3
                    );
                }
            }

            // 门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.35, bodyY + bodyH * 0.55, bodyW * 0.3, bodyH * 0.4);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 3);

            // 运动场（上方）
            ctx.fillStyle = bld.playgroundColor;
            ctx.fillRect(sp.x + 6, sp.y + 6, w - 12, bodyY - sp.y - 12);

            // 跑道
            ctx.strokeStyle = bld.trackColor;
            ctx.lineWidth = 2;
            ctx.strokeRect(sp.x + 10, sp.y + 10, w - 20, bodyY - sp.y - 20);

            // 足球场中线
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.beginPath();
            ctx.moveTo(sp.x + w / 2, sp.y + 10);
            ctx.lineTo(sp.x + w / 2, bodyY - 10);
            ctx.stroke();
            ctx.setLineDash([]);

            // 中圈
            ctx.beginPath();
            ctx.arc(sp.x + w / 2, sp.y + (bodyY - sp.y) / 2, 16, 0, Math.PI * 2);
            ctx.stroke();

            // 旗杆
            ctx.fillStyle = '#888';
            ctx.fillRect(sp.x + 16, sp.y + 3, 2, bodyY - sp.y - 8);
            ctx.fillStyle = bld.flagColor;
            ctx.beginPath();
            ctx.moveTo(sp.x + 18, sp.y + 3);
            ctx.lineTo(sp.x + 28, sp.y + 8);
            ctx.lineTo(sp.x + 18, sp.y + 13);
            ctx.fill();

            // 招牌
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 6);

        } else {
            // ---- 变体2：校园 ----
            // 主教学楼
            const mainW = w * 0.45, mainH = h * 0.45;
            const mainX = sp.x + 6;
            const mainY = sp.y + h - mainH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(mainX, mainY, mainW, mainH);

            // 副楼（右侧）
            const subW = w * 0.35, subH = h * 0.35;
            const subX = sp.x + w - subW - 6;
            const subY = sp.y + h - subH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(subX, subY, subW, subH);

            // 窗户
            ctx.fillStyle = bld.windowColor;
            for (let i = 0; i < 3; i++) {
                ctx.fillRect(mainX + 6 + i * (mainW - 12) / 2, mainY + 6, (mainW - 12) / 2 - 3, mainH * 0.3);
                ctx.fillRect(subX + 6 + i * (subW - 12) / 2, subY + 6, (subW - 12) / 2 - 3, subH * 0.3);
            }

            // 门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(mainX + 6, mainY + mainH * 0.4, mainW * 0.3, mainH * 0.55);
            ctx.fillRect(subX + subW * 0.35, subY + subH * 0.4, subW * 0.3, subH * 0.55);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(mainX - 2, mainY, mainW + 4, 3);
            ctx.fillRect(subX - 2, subY, subW + 4, 3);

            // 跑道（上方）
            ctx.fillStyle = bld.trackColor;
            ctx.fillRect(sp.x + 6, sp.y + 6, w - 12, mainY - sp.y - 16);

            // 跑道标线
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.setLineDash([4, 4]);
            ctx.strokeRect(sp.x + 10, sp.y + 10, w - 20, mainY - sp.y - 24);
            ctx.beginPath();
            ctx.moveTo(sp.x + w / 2, sp.y + 10);
            ctx.lineTo(sp.x + w / 2, mainY - 14);
            ctx.stroke();
            ctx.setLineDash([]);

            // 绿化带
            ctx.fillStyle = '#7DCEA0';
            ctx.fillRect(sp.x + 6, mainY - 10, 8, 8);
            ctx.fillRect(sp.x + w - 14, mainY - 10, 8, 8);

            // 旗杆
            ctx.fillStyle = '#888';
            ctx.fillRect(sp.x + 20, sp.y + 3, 2, mainY - sp.y - 16);
            ctx.fillStyle = bld.flagColor;
            ctx.beginPath();
            ctx.moveTo(sp.x + 22, sp.y + 3);
            ctx.lineTo(sp.x + 32, sp.y + 8);
            ctx.lineTo(sp.x + 22, sp.y + 13);
            ctx.fill();

            // 招牌
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 6);
        }
    }

    // ============================================================
    // 8. 警察局 (Police Station) — 3个变体
    // ============================================================

    static _initPoliceStation(building, variant) {
        const variants = [
            {
                // 变体0：经典警察局 — 正式建筑 + 警徽 + 旗杆
                bodyColor: '#d5d0c8',
                roofColor: '#4A4A4A',
                badgeColor: '#FFD700',
                badgeBg: '#2980b9',
                windowColor: '#87CEEB',
                flagColor: '#e74c3c'
            },
            {
                // 变体1：现代警局 — 现代建筑 + 停车场
                bodyColor: '#e0e0e0',
                roofColor: '#34495e',
                badgeColor: '#FFD700',
                badgeBg: '#2c3e50',
                windowColor: '#AED6F1',
                flagColor: '#e74c3c'
            },
            {
                // 变体2：派出所 — 小型建筑 + 蓝白配色
                bodyColor: '#ecf0f1',
                roofColor: '#2980b9',
                badgeColor: '#FFD700',
                badgeBg: '#2980b9',
                windowColor: '#87CEEB',
                flagColor: '#e74c3c'
            }
        ];
        Object.assign(building, variants[variant]);
    }

    static _renderPoliceStation(ctx, bld, sp) {
        const { w, h } = bld;

        if (bld.bldVariant === 0) {
            // ---- 变体0：经典警察局 ----
            // 主体建筑
            const bodyW = w * 0.7, bodyH = h * 0.55;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 窗户
            const winCols = 3, winRows = 2;
            const winW = (bodyW - 14) / winCols;
            const winH = (bodyH - 12) / winRows;
            for (let wy = 0; wy < winRows; wy++) {
                for (let wx = 0; wx < winCols; wx++) {
                    ctx.fillStyle = bld.windowColor;
                    ctx.fillRect(
                        bodyX + 5 + wx * winW,
                        bodyY + 5 + wy * winH,
                        winW - 3, winH - 3
                    );
                }
            }

            // 正式入口
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.35, bodyY + bodyH * 0.45, bodyW * 0.3, bodyH * 0.5);

            // 入口上方装饰
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX + bodyW * 0.3, bodyY + bodyH * 0.4, bodyW * 0.4, 3);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 4);

            // 警徽
            const badgeX = bodyX + bodyW / 2 - 8;
            const badgeY = bodyY - 18;
            ctx.fillStyle = bld.badgeBg;
            ctx.beginPath();
            // 六角星（简化盾牌形状）
            const cx = badgeX + 8, cy = badgeY + 8;
            ctx.moveTo(cx, cy - 8);
            ctx.lineTo(cx + 8, cy - 3);
            ctx.lineTo(cx + 8, cy + 5);
            ctx.lineTo(cx, cy + 8);
            ctx.lineTo(cx - 8, cy + 5);
            ctx.lineTo(cx - 8, cy - 3);
            ctx.closePath();
            ctx.fill();
            ctx.fillStyle = bld.badgeColor;
            ctx.beginPath();
            ctx.arc(cx, cy, 4, 0, Math.PI * 2);
            ctx.fill();

            // 旗杆
            ctx.fillStyle = '#888';
            ctx.fillRect(sp.x + 16, sp.y + 4, 2, bodyY - sp.y - 4);
            ctx.fillStyle = bld.flagColor;
            ctx.beginPath();
            ctx.moveTo(sp.x + 18, sp.y + 4);
            ctx.lineTo(sp.x + 28, sp.y + 9);
            ctx.lineTo(sp.x + 18, sp.y + 14);
            ctx.fill();

            // 招牌
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 7);

        } else if (bld.bldVariant === 1) {
            // ---- 变体1：现代警局 ----
            // 主体建筑
            const bodyW = w * 0.7, bodyH = h * 0.5;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 玻璃幕墙
            ctx.fillStyle = bld.windowColor;
            ctx.fillRect(bodyX + 6, bodyY + 6, bodyW - 12, bodyH * 0.35);
            ctx.strokeStyle = '#aaa';
            ctx.lineWidth = 1;
            for (let i = 1; i < 3; i++) {
                const lx = bodyX + i * (bodyW / 3);
                ctx.beginPath();
                ctx.moveTo(lx, bodyY + 6);
                ctx.lineTo(lx, bodyY + 6 + bodyH * 0.35);
                ctx.stroke();
            }

            // 入口
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.35, bodyY + bodyH * 0.4, bodyW * 0.3, bodyH * 0.55);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 3);

            // 警徽
            ctx.fillStyle = bld.badgeBg;
            const badgeX = bodyX + bodyW / 2 - 7;
            const badgeY = bodyY - 16;
            ctx.fillRect(badgeX, badgeY, 14, 14);
            ctx.fillStyle = bld.badgeColor;
            ctx.beginPath();
            const starX = badgeX + 7, starY = badgeY + 7;
            for (let i = 0; i < 5; i++) {
                const angle = (i * 4 * Math.PI) / 5 - Math.PI / 2;
                const px = starX + Math.cos(angle) * 5;
                const py = starY + Math.sin(angle) * 5;
                if (i === 0) ctx.moveTo(px, py);
                else ctx.lineTo(px, py);
                const innerAngle = angle + (2 * Math.PI) / 5;
                const ix = starX + Math.cos(innerAngle) * 2;
                const iy = starY + Math.sin(innerAngle) * 2;
                ctx.lineTo(ix, iy);
            }
            ctx.closePath();
            ctx.fill();

            // 停车场
            ctx.fillStyle = '#666';
            ctx.fillRect(sp.x + 6, sp.y + 6, bodyX - sp.x - 12, bodyY - sp.y - 12);
            ctx.strokeStyle = '#fff';
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.moveTo(sp.x + 6 + (bodyX - sp.x - 12) / 2, sp.y + 6);
            ctx.lineTo(sp.x + 6 + (bodyX - sp.x - 12) / 2, bodyY - 6);
            ctx.stroke();

            // 旗杆
            ctx.fillStyle = '#888';
            ctx.fillRect(sp.x + w - 16, sp.y + 4, 2, bodyY - sp.y - 4);
            ctx.fillStyle = bld.flagColor;
            ctx.beginPath();
            ctx.moveTo(sp.x + w - 14, sp.y + 4);
            ctx.lineTo(sp.x + w - 6, sp.y + 9);
            ctx.lineTo(sp.x + w - 14, sp.y + 14);
            ctx.fill();

            // 招牌
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(sp.x + w * 0.2, sp.y + 2, w * 0.6, 7);

        } else {
            // ---- 变体2：派出所 ----
            // 主体建筑
            const bodyW = w * 0.6, bodyH = h * 0.5;
            const bodyX = sp.x + (w - bodyW) / 2;
            const bodyY = sp.y + h - bodyH - 6;
            ctx.fillStyle = bld.bodyColor;
            ctx.fillRect(bodyX, bodyY, bodyW, bodyH);

            // 蓝色腰线
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX, bodyY + bodyH * 0.35, bodyW, 4);

            // 窗户
            ctx.fillStyle = bld.windowColor;
            ctx.fillRect(bodyX + 6, bodyY + 6, bodyW * 0.38, bodyH * 0.25);
            ctx.fillRect(bodyX + bodyW * 0.56, bodyY + 6, bodyW * 0.38, bodyH * 0.25);

            // 门
            ctx.fillStyle = '#5D4037';
            ctx.fillRect(bodyX + bodyW * 0.35, bodyY + bodyH * 0.45, bodyW * 0.3, bodyH * 0.5);

            // 屋顶
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(bodyX - 2, bodyY, bodyW + 4, 3);

            // 警徽
            ctx.fillStyle = bld.badgeBg;
            const badgeX = bodyX + bodyW / 2 - 6;
            const badgeY = bodyY - 14;
            ctx.fillRect(badgeX, badgeY, 12, 12);
            ctx.fillStyle = bld.badgeColor;
            ctx.fillRect(badgeX + 2, badgeY + 4, 8, 4);
            ctx.fillRect(badgeX + 4, badgeY + 2, 4, 8);

            // 旗杆
            ctx.fillStyle = '#888';
            ctx.fillRect(sp.x + 16, sp.y + 4, 2, bodyY - sp.y - 4);
            ctx.fillStyle = bld.flagColor;
            ctx.beginPath();
            ctx.moveTo(sp.x + 18, sp.y + 4);
            ctx.lineTo(sp.x + 26, sp.y + 8);
            ctx.lineTo(sp.x + 18, sp.y + 12);
            ctx.fill();

            // 蓝白条纹装饰
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(sp.x + 6, sp.y + 2, w - 12, 3);

            // 招牌
            ctx.fillStyle = bld.roofColor;
            ctx.fillRect(sp.x + w * 0.25, sp.y + 5, w * 0.5, 5);
            ctx.fillStyle = '#fff';
            ctx.fillRect(sp.x + w * 0.28, sp.y + 6, w * 0.44, 2);
        }
    }

    // ============================================================
    // 默认建筑渲染（回退方案）
    // ============================================================
    static _renderDefault(ctx, building, sp) {
        // 建筑主体
        ctx.fillStyle = building.color || '#8B7355';
        ctx.fillRect(sp.x, sp.y, building.w, building.h);

        // 窗户
        if (building.winCols && building.winRows && building.windowLitStates) {
            const winW = (building.w - 12) / building.winCols;
            const winH = (building.h - 8) / building.winRows;
            for (let wy = 0; wy < building.winRows; wy++) {
                for (let wx = 0; wx < building.winCols; wx++) {
                    const lit = building.windowLitStates[wy][wx];
                    ctx.fillStyle = lit ? (building.windowColor || '#FFE4B5') : '#2a2a2a';
                    ctx.fillRect(
                        sp.x + 4 + wx * (winW + 4),
                        sp.y + 4 + wy * (winH + 3),
                        winW, winH
                    );
                }
            }
        }

        // 屋顶
        if (building.hasFlatRoof !== false) {
            ctx.fillStyle = building.roofColor || '#5C4033';
            ctx.fillRect(sp.x, sp.y, building.w, 3);
        }
    }
}