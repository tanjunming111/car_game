// ============================================================
// 摄像机 - 跟随玩家，处理视口变换（支持双视角）
// 视角1：玩家中心（默认）——相机只平移跟随，屏幕上方 = 世界北
// 视角2：车身中心——相机平移跟随 + 绕屏幕中心旋转，车头始终朝屏幕正上方，且放大 CAR_VIEW_ZOOM 倍（可视范围 1/CAR_VIEW_ZOOM，constants.js 修改）；玩家位于屏幕垂直 CAR_VIEW_Y_RATIO 处（默认 0.75 中下方）
// ============================================================
class Camera {
    constructor(canvas) {
        this.canvas = canvas;
        this.x = 0;  // 摄像机在世界的X位置（左上角）
        this.y = 0;  // 摄像机在世界的Y位置（左上角）
        // 视角模式：'center' 玩家中心 / 'car' 车身中心
        this.mode = 'center';
        this.rotation = 0;         // 当前旋转角（车身中心模式下绕屏幕中心）
        this.targetRotation = 0;   // 目标旋转角（平滑过渡用）
        this.zoom = 1;             // 当前缩放（车身中心 = CAR_VIEW_ZOOM）
        this.targetZoom = 1;       // 目标缩放（平滑过渡用）
        this.posRatio = 0.5;       // 玩家屏幕垂直位置比例（当前，0.5=正中，车身中心=0.75）
        this.targetPosRatio = 0.5; // 目标比例（平滑过渡用）
    }

    /**
     * 切换视角模式（Tab 键触发）
     */
    toggleMode() {
        this.mode = this.mode === 'center' ? 'car' : 'center';
    }

    /**
     * 让摄像机跟随目标（玩家）
     * 不钳制在世界边界内，地图外区域显示沙滩/大海
     * 玩家中心模式：玩家永远在屏幕正中央
     * 车身中心模式：目标旋转角 = -π/2 - heading（车头朝屏幕正上方）、目标缩放 CAR_VIEW_ZOOM，平滑过渡；
     *               玩家平滑滑到屏幕垂直 CAR_VIEW_Y_RATIO（默认 0.75，中下方）处，车前方留出更多视野（能看见红绿灯）
     * 旋转 / 缩放 / 玩家位置三者都平滑过渡，切换视角全程丝滑无突变
     * @param {Object} target - 目标对象，包含 x, y, heading 属性
     * @param {number} dt - 帧时间差
     */
    follow(target, dt) {
        // 目标值：旋转角、缩放、玩家屏幕垂直位置比例（0.5=正中，CAR_VIEW_Y_RATIO=中下方）
        this.targetRotation = this.mode === 'car' ? (-Math.PI / 2 - target.heading) : 0;
        this.targetZoom = this.mode === 'car' ? CAR_VIEW_ZOOM : 1;
        this.targetPosRatio = this.mode === 'car' ? CAR_VIEW_Y_RATIO : 0.5;

        // 平滑过渡（同一速率，三者同步，切换时无任何突变）
        const rate = 8;   // 过渡速率 (rad/s)，约 0.3~0.5s 完成一次切换
        let diff = this.targetRotation - this.rotation;
        diff = normalizeAngle(diff);
        this.rotation += diff * Math.min(1, rate * (dt || 1 / 60));
        this.zoom += (this.targetZoom - this.zoom) * Math.min(1, rate * (dt || 1 / 60));
        this.posRatio += (this.targetPosRatio - this.posRatio) * Math.min(1, rate * (dt || 1 / 60));

        // 玩家期望屏幕位置 = (cx, posRatio*ch)。
        // 世界→屏幕：screen = (cx,cy) + zoom*R(rot)*(p - cameraCenter)，
        // 反解 cameraCenter = player - (offY*sin(rot)/zoom, offY*cos(rot)/zoom)，offY = (posRatio-0.5)*ch
        // （posRatio=0.5 时 offY=0 → 玩家居中，两种模式统一公式）
        const cw = this.canvas.clientWidth;
        const ch = this.canvas.clientHeight;
        const cx = cw / 2;
        const cy = ch / 2;
        const offY = (this.posRatio - 0.5) * ch;
        this.x = target.x - offY * Math.sin(this.rotation) / this.zoom - cx;
        this.y = target.y - offY * Math.cos(this.rotation) / this.zoom - cy;
    }

    /**
     * 应用视角变换（世界渲染前调用）：绕屏幕中心缩放 + 旋转
     */
    begin(ctx) {
        ctx.save();
        if (Math.abs(this.rotation) > 0.001 || Math.abs(this.zoom - 1) > 0.001) {
            const cx = this.canvas.clientWidth / 2;
            const cy = this.canvas.clientHeight / 2;
            ctx.translate(cx, cy);
            ctx.scale(this.zoom, this.zoom);
            ctx.rotate(this.rotation);
            ctx.translate(-cx, -cy);
        }
    }

    /**
     * 恢复视角变换（世界渲染后调用）
     */
    end(ctx) {
        ctx.restore();
    }

    /**
     * 当前视口在世界中的轴对齐外接矩形
     * （考虑缩放与旋转：屏幕可见世界范围 = 视口尺寸 / zoom，旋转后取外接矩形）
     * 中心为相机中心（无论玩家在屏幕何处，可视范围都以相机中心外扩）
     */
    getViewBounds() {
        const w = this.canvas.clientWidth / this.zoom;
        const h = this.canvas.clientHeight / this.zoom;
        const rot = this.rotation || 0;
        const a = Math.abs(Math.cos(rot));
        const b = Math.abs(Math.sin(rot));
        const rw = a * w + b * h;
        const rh = b * w + a * h;
        // 屏幕中心对应的世界坐标（相机中心 = 玩家）
        const cx = this.x + this.canvas.clientWidth / 2;
        const cy = this.y + this.canvas.clientHeight / 2;
        return {
            x: cx - rw / 2,
            y: cy - rh / 2,
            w: rw,
            h: rh
        };
    }

    /**
     * 将世界坐标转换为屏幕坐标（平移部分；旋转由 begin/end 变换完成）
     */
    worldToScreen(worldX, worldY) {
        return {
            x: worldX - this.x,
            y: worldY - this.y
        };
    }

    /**
     * 判断世界坐标是否在可视区域内（带边距，按旋转外接矩形判断）
     */
    isVisible(worldX, worldY, margin = 100) {
        const vb = this.getViewBounds();
        return worldX + margin > vb.x &&
               worldX - margin < vb.x + vb.w &&
               worldY + margin > vb.y &&
               worldY - margin < vb.y + vb.h;
    }

    /**
     * 判断矩形是否在可视区域内
     */
    isRectVisible(worldX, worldY, w, h, margin = 50) {
        const vb = this.getViewBounds();
        return worldX + w + margin > vb.x &&
               worldX - margin < vb.x + vb.w &&
               worldY + h + margin > vb.y &&
               worldY - margin < vb.y + vb.h;
    }
}
