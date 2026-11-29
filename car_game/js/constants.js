// ============================================================
// 游戏常量配置
// ============================================================

// ---- 世界地图 ----
// 地图网格：5x5 个街区，6x6 条道路（含边界），共 11x11 个格子
const TILE_SIZE = 200;          // 每个格子的像素大小
const GRID_COLS = 11;           // 网格列数
const GRID_ROWS = 11;           // 网格行数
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
const CAR_WIDTH = 18;           // 车宽
const CAR_HEIGHT = 32;          // 车长
const MAX_SPEED = 200;          // 最大前进速度 (像素/秒)
const MAX_REVERSE_SPEED = 80;   // 最大倒车速度 (像素/秒)
const ACCELERATION = 120;       // 加速度
const BRAKE_DECEL = 200;        // 刹车减速度
const FRICTION = 60;            // 滑行摩擦减速度
const MAX_STEER_ANGLE = Math.PI / 5.5;  // 最大转向角度 (~33度)
const STEER_SPEED = 2.0;        // 转向速度 (弧度/秒)
const WHEELBASE = 38;           // 轴距（影响转弯半径）

// ---- 交通灯 ----
const GREEN_DURATION = 8;       // 绿灯时长 (秒)
const YELLOW_DURATION = 2;      // 黄灯时长 (秒)
const RED_DURATION = 8;         // 红灯时长 (秒)
const CYCLE_DURATION = GREEN_DURATION + YELLOW_DURATION + RED_DURATION;  // 总周期

// ---- AI车辆 ----
const AI_SPEED_MIN = 50;        // AI最小速度
const AI_SPEED_MAX = 100;       // AI最大速度
const AI_SPAWN_INTERVAL = 2.5;  // AI生成间隔 (秒)
const MAX_AI_CARS = 15;         // 最大AI数量
const AI_STOP_DIST = 50;        // 距前车/红灯停止距离
const AI_VIEW_DIST = 150;       // AI感知前车距离

// ---- 颜色 ----
const COLORS = {
    // 道路
    asphalt: '#3a3a3a',
    roadLine: '#ffffff',
    roadEdge: '#f0f0f0',
    sidewalk: '#b0a090',
    sidewalkEdge: '#999080',
    crosswalk: '#ffffff',
    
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
    
    // 车辆
    playerCar: '#2E86C1',
    playerCarLight: '#85C1E9',
    playerWindshield: '#AED6F1',
    playerTail: '#E74C3C',
    aiCarColors: ['#E74C3C', '#27AE60', '#F39C12', '#8E44AD', '#1ABC9C', '#E67E22', '#2ECC71'],
    
    // 草地
    grass: '#5a7a3a',
    grassDark: '#4a6a2a',
    
    // 树
    treeTrunk: '#6B4226',
    treeCrown: '#2d5a1e',
    treeCrownLight: '#3a7a2a',
    
    // 天空（背景）
    sky: '#87CEEB',
};