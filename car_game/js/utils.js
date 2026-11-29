// ============================================================
// 工具函数
// ============================================================

/**
 * 将角度限制在 [-PI, PI] 范围内
 */
function normalizeAngle(angle) {
    while (angle > Math.PI) angle -= Math.PI * 2;
    while (angle < -Math.PI) angle += Math.PI * 2;
    return angle;
}

/**
 * 线性插值
 */
function lerp(a, b, t) {
    return a + (b - a) * t;
}

/**
 * 将值限制在范围内
 */
function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

/**
 * 两点之间的距离
 */
function distance(x1, y1, x2, y2) {
    const dx = x2 - x1;
    const dy = y2 - y1;
    return Math.sqrt(dx * dx + dy * dy);
}

/**
 * 矩形碰撞检测
 */
function rectCollide(r1, r2) {
    return r1.x < r2.x + r2.w &&
           r1.x + r1.w > r2.x &&
           r1.y < r2.y + r2.h &&
           r1.y + r1.h > r2.y;
}

/**
 * 获取两点之间的角度
 */
function angleBetween(x1, y1, x2, y2) {
    return Math.atan2(y2 - y1, x2 - x1);
}

/**
 * 随机选择数组中的元素
 */
function randomChoice(arr) {
    return arr[Math.floor(Math.random() * arr.length)];
}

/**
 * 在范围内随机整数 [min, max]
 */
function randomInt(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * 在范围内随机浮点数 [min, max)
 */
function randomFloat(min, max) {
    return Math.random() * (max - min) + min;
}