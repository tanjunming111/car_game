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
 * 旋转矩形（OBB）与轴对齐矩形/旋转矩形的精确碰撞检测（分离轴定理 SAT）
 * 比"旋转后外接 AABB"精确：车斜着时不会因为外接矩形过大而误碰
 * @param {Object} a - {x, y, hw, hh, angle} 中心、半宽、半长、宽轴角度（弧度）
 * @param {Object} b - 同上
 * @returns {Object|null} { axis, depth } 最小穿透轴（单位向量）与穿透深度；不相交返回 null
 */
function obbOverlap(a, b) {
    // 收集候选分离轴（两矩形的宽轴 + 长轴，去重平行轴）
    const axes = [];
    const collect = (angle) => {
        const ax = Math.cos(angle), ay = Math.sin(angle);
        for (const t of axes) {
            if (Math.abs(ax * t.x + ay * t.y) > 0.9999) return;  // 平行轴去重
        }
        axes.push({ x: ax, y: ay });
    };
    collect(a.angle);
    collect(a.angle + Math.PI / 2);
    collect(b.angle);
    collect(b.angle + Math.PI / 2);

    let minOverlap = Infinity;
    let minAxis = null;
    for (const axis of axes) {
        // 投影：中心投影 ± 半径（半宽沿宽轴 + 半长沿长轴）
        const proj = (r) => {
            const ux = Math.cos(r.angle), uy = Math.sin(r.angle);
            const vx = -uy, vy = ux;   // 长轴（垂直宽轴）
            const rad = r.hw * Math.abs(ux * axis.x + uy * axis.y) +
                        r.hh * Math.abs(vx * axis.x + vy * axis.y);
            const c = r.x * axis.x + r.y * axis.y;
            return { min: c - rad, max: c + rad };
        };
        const pa = proj(a), pb = proj(b);
        const overlap = Math.min(pa.max, pb.max) - Math.max(pa.min, pb.min);
        if (overlap <= 0) return null;   // 存在分离轴 → 不相交
        // 该轴真正分离所需的平移量：
        // 区间嵌套时（一个完全包住另一个）min(max)-max(min) 会低估移动量，
        // 必须把 A 完全移出 B：取两个方向的移出距离中较小的一个
        const dRight = pb.min - pa.max;   // A 向 +axis 移出（负 = 重叠）
        const dLeft = pa.min - pb.max;    // A 向 -axis 移出（负 = 重叠）
        const need = Math.max(dRight, dLeft);
        const dist = -need;               // 需要移动的正距离
        if (dist < minOverlap) {
            minOverlap = dist;
            minAxis = axis;
        }
    }
    return { axis: minAxis, depth: minOverlap };
}

/**
 * 填充圆角矩形（环境区域四角圆角用）
 */
function fillRoundRect(ctx, x, y, w, h, r) {
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rr, y);
    ctx.lineTo(x + w - rr, y);
    ctx.arcTo(x + w, y, x + w, y + rr, rr);
    ctx.lineTo(x + w, y + h - rr);
    ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    ctx.lineTo(x + rr, y + h);
    ctx.arcTo(x, y + h, x, y + h - rr, rr);
    ctx.lineTo(x, y + rr);
    ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
    ctx.fill();
}

/**
 * 填充选择性圆角矩形（每角可独立指定是否圆角）
 * @param corners [tl, tr, bl, br] 4 个布尔，true=该角圆角，false=尖角
 */
function fillSelectiveRoundRect(ctx, x, y, w, h, r, corners) {
    const tl = corners[0], tr = corners[1], bl = corners[2], br = corners[3];
    const rr = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(tl ? x + rr : x, y);
    ctx.lineTo(tr ? x + w - rr : x + w, y);
    if (tr) ctx.arcTo(x + w, y, x + w, y + rr, rr);
    ctx.lineTo(x + w, br ? y + h - rr : y + h);
    if (br) ctx.arcTo(x + w, y + h, x + w - rr, y + h, rr);
    ctx.lineTo(bl ? x + rr : x, y + h);
    if (bl) ctx.arcTo(x, y + h, x, y + h - rr, rr);
    ctx.lineTo(x, tl ? y + rr : y);
    if (tl) ctx.arcTo(x, y, x + rr, y, rr);
    ctx.closePath();
    ctx.fill();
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