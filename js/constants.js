// ============================================================
// 游戏常量配置
// ============================================================

// ---- 世界地图 ----
// 街区数量 BLOCKS：每边设施格数。网格 = BLOCKS*2+1（奇行奇列是设施，偶行/偶列是道路）
// 想调整地图大小只需改 BLOCKS（例如 5 → 11×11 网格，7 → 15×15 网格），其余代码自动适配
const BLOCKS = 7;                   // 7×7 街区（含道路共 15×15 格）
const TILE_SIZE = 200;              // 每个格子的像素大小
const GRID_COLS = BLOCKS * 2 + 1;   // 网格列数
const GRID_ROWS = BLOCKS * 2 + 1;   // 网格行数
const WORLD_WIDTH = GRID_COLS * TILE_SIZE;   // 世界总宽度
const WORLD_HEIGHT = GRID_ROWS * TILE_SIZE;  // 世界总高度

// ---- 道路 ----
const LANE_WIDTH = 30;          // 每条车道宽度
const LANES_PER_DIR = 2;        // 每个方向车道数
const ROAD_WIDTH = LANE_WIDTH * LANES_PER_DIR * 2;  // 道路总宽度 (120)
const SIDEWALK_WIDTH = 18;      // 人行道宽度
const ROAD_TOTAL_WIDTH = ROAD_WIDTH + SIDEWALK_WIDTH * 2;  // 道路+人行道总宽 (156)
const ROAD_OFFSET = (TILE_SIZE - ROAD_TOTAL_WIDTH) / 2;    // 道路在格子内的偏移 (22)

// 车道索引（用于定位具体车道位置）
const LANE_LEFT_OUTER = 0;      // 左外侧车道（靠左）
const LANE_LEFT_INNER = 1;      // 左内侧车道
const LANE_RIGHT_INNER = 2;     // 右内侧车道
const LANE_RIGHT_OUTER = 3;     // 右外侧车道（靠右）

// ---- 玩家车辆 ----
const CAR_WIDTH = 15;           // 车宽（车身 = 车道宽 30 的 50%，用户要求更小）
const CAR_HEIGHT = 27;          // 车长（按车宽 18→15 同比例缩小：32×5/6）
const MAX_SPEED = 260;          // 最大前进速度 (像素/秒 = 130km/h，对应 4 档 N)
const MAX_REVERSE_SPEED = 260;  // 最大倒车速度 (像素/秒，倒车支持四档 -130km/h)
const ACCELERATION = 120;       // 加速度
const BRAKE_DECEL = 200;        // 刹车减速度
const FRICTION = 60;            // 滑行摩擦减速度

// ---- 档位系统（速度单位换算：HUD 显示 km/h = speed(px/s) * 0.5，即 200px/s = 100km/h）----
const IDLE_SPEED = 16;          // 怠速蠕行速度 (8km/h)，按 W/S 无档位时
const GEAR_SPEEDS = [60, 120, 200, 260];  // 1/2/3/4 档速度 (30/60/100/130 km/h)，4 档按键 N
const CRUISE_DECEL = 40;        // 缓慢降速减速度 (档位→蠕行、蠕行→0，px/s²)
// 方向盘系统：A/D = 方向盘打一圈(360°)，Q/E = 打一圈半(540°)
// 转向比 12:1：方向盘 360° → 车轮 30°；540° → 车轮 45°
const STEERING_RATIO = 12;      // 方向盘转角 : 车轮转角
const MAX_STEER_ANGLE = Math.PI / 4;  // 最大转向角 45°（对应方向盘一圈半）
// 沙滩带圆角半径（地图外沙滩带外边界四角的圆弧半径，改这一个数即可调整圆角大小）
// 注意：r 必须 <= TILE_SIZE*2（沙滩带宽 1 格 200px 时 r=120 圆弧伸入角格 120px，视觉为明显圆弧海湾）
const BEACH_CORNER_R = 120;

// 视角：车身中心视角的放大倍数（改这一个数即可调整放大比例）
const CAR_VIEW_ZOOM = 5;        // 放大 5 倍（可视范围缩小到 1/5）
// 车身中心视角下玩家在屏幕垂直方向的位置比例（1 = 屏幕底部，0.5 = 正中，0.75 = 中下方）
// 玩家偏下放置，车前方（屏幕上方）留出更多视野（如红绿灯）
const CAR_VIEW_Y_RATIO = 0.75;
// 比例尺：1 米对应的世界像素（HUD 左下角比例尺用，玩家中心 10m / 车身中心 1m）
const PX_PER_METER = 12;
const STEER_SPEED = 2.5;        // 转向速度 (弧度/秒，打满方向约 0.31 秒，转向响应更灵敏)
const TURN_DRAG = 100;          // 转弯阻力 (px/s²)：转向角越大减速越多，模拟过弯抓地，减弱漂移甩尾感
const WHEELBASE = 38;           // 轴距（影响转弯半径）

// ---- 交通灯 ----
const GREEN_DURATION = 8;       // 绿灯时长 (秒)
const YELLOW_DURATION = 2;      // 黄灯时长 (秒)
const RED_DURATION = 8;         // 红灯时长 (秒)
// 总周期 = 两个方向各绿+黄（一个方向红灯期间 = 对方绿+黄 = 10s）
// 例：南北绿 0-8 / 南北黄 8-10 / 南北红+东西绿 10-18 / 南北红+东西黄 18-20
// 确保两个方向都有黄灯过渡（不再从绿灯直接跳红灯）
const CYCLE_DURATION = (GREEN_DURATION + YELLOW_DURATION) * 2;  // 总周期 20s

// ---- 路口斑马线 / 停止线 ----
const CROSSWALK_LEN = 20;       // 斑马线长度
const CROSSWALK_W = 4;          // 每条斑马线的宽度
const CROSSWALK_GAP = 4;        // 斑马线间距
const STOP_LINE_W = 3;          // 停止线宽度
// 布局（北向，由外到内=远离红绿灯到靠近红绿灯）：
// 人行道(0~22,种树) -> 停止线(1) -> 斑马线(8~28) -> 红绿灯(路口中心)
// 停止线在斑马线"后面"（远离红绿灯），再后移半个 len（10px），且与斑马线留出间隙（不贴合）
// 分隔车道的虚线在停止线处截止（被覆盖位置不画虚线）
// 2026-08-13：用户要求"斑马线和停止线再远离路口 5px" → 原 STOP_LINE_OFFSET=6 减 5 = 1
const STOP_LINE_OFFSET = ROAD_OFFSET + SIDEWALK_WIDTH - 4 - CROSSWALK_LEN - CROSSWALK_LEN / 2 - 5;  // 1

// 2026-08-13 晚：行人过马路位置再向路口中心移 5px（减少过马路时撞到停止线后/路口边缘停的车）。
// 同时作用于 map.js 斑马线绘制（北/西 + 该值，南/东 - 该值）与 pedestrian.js 行人横穿路径：
// 斑马线中心 = STOP_LINE_OFFSET + (STOP_LINE_W+4) + CROSSWALK_LEN/2 + 本值 = 1+7+10+5 = 23
const CROSS_TOWARD_CENTER = 5;

// ---- AI车辆 ----
const AI_SPEED_MIN = 50;        // AI最小速度
const AI_SPEED_MAX = 100;       // AI最大速度
const AI_SPAWN_INTERVAL = 2.5;  // AI生成间隔 (秒)
const MAX_AI_CARS = 40;         // 最大AI数量
const AI_STOP_DIST = 50;        // 距前车/红灯停止距离
const AI_VIEW_DIST = 150;       // AI感知前车距离

// ---- 颜色 ----
const COLORS = {
    // 道路
    asphalt: '#3a3a3a',
    roadLine: '#ffffff',
    centerLine: '#FFC000',  // 分隔对向车道的中心虚线（黄色）
    roadEdge: '#f0f0f0',
    sidewalk: '#b0a090',
    sidewalkEdge: '#999080',
    crosswalk: '#E8E8E8',   // 斑马线（浅白）
    stopLine: '#E8E8E8',    // 停止线（浅白）
    
    // 建筑
    buildingColors: [
        '#8B7355', '#A0522D', '#696969', '#556B2F', 
        '#8B4513', '#708090', '#B8860B', '#6B8E23',
        '#7B68EE', '#CD853F', '#5F9EA0', '#BC8F8F'
    ],
    roofColors: [
        '#5C4033', '#8B0000', '#2F4F4F', '#4A4A4A',
        '#3B3B3B', '#6B3A3A'
    ],
    windowColors: ['#FFE4B5', '#87CEEB', '#F0E68C', '#E0F0FF'],
    windowDark: '#2a2a2a',

    // 设施（公园/球场/停车场）
    parkPath: '#c9b98a',        // 公园小路
    parkBench: '#8B5A2B',       // 长椅
    parkFountain: '#7ec8e3',    // 喷泉水池
    // 球场（按现实颜色：篮球橙红塑胶、足球草地绿、网球硬地蓝）
    courtBasketball: '#c2552f',  // 篮球场（橙红色塑胶地面）
    courtFootball:   '#4a8a35',  // 足球场（草地绿色）
    courtTennis:     '#2e6fa9',  // 网球场（硬地蓝色，参考澳网蓝）
    courtLine: '#f5f5f5',       // 球场标线（白）
    courtBasket: '#d35400',     // 篮球架
    parkingSurface: '#4a4a4a',  // 停车场地面（深灰）
    parkingLine: '#e8e8e8',     // 停车位标线（浅白）

    // 车辆
    playerCar: '#2E86C1',
    playerCarLight: '#85C1E9',
    playerWindshield: '#AED6F1',
    playerTail: '#E74C3C',
    aiCarColors: ['#E74C3C', '#27AE60', '#F39C12', '#8E44AD', '#1ABC9C', '#E67E22', '#2ECC71'],
    
    // 草地
    grass: '#5a7a3a',
    grassDark: '#4a6a2a',
    
    // 地图外环境：沙滩 + 大海
    beach: '#E3D3A4',   // 沙滩（沙黄）
    ocean: '#3A7CA5',   // 大海（海蓝）
    
    // 树
    treeTrunk: '#6B4226',
    treeCrown: '#2d5a1e',
    treeCrownLight: '#3a7a2a',
    
    // 天空（背景）
    sky: '#87CEEB',
};