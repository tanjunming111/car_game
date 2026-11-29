// ============================================================
// 摄像机 - 跟随玩家，处理视口变换
// ============================================================
class Camera {
    constructor(canvas) {
        this.canvas = canvas;
        this.x = 0;  // 摄像机在世界的X位置（左上角）
        this.y = 0;  // 摄像机在世界的Y位置（左上角）
    }
    
    /**
     * 让摄像机跟随目标（玩家）
     * @param {Object} target - 目标对象，包含 x, y 属性
     */
    follow(target) {
        // 将目标居中到屏幕
        this.x = target.x - this.canvas.width / 2;
        this.y = target.y - this.canvas.height / 2;
        
        // 限制在世界边界内
        this.x = clamp(this.x, 0, WORLD_WIDTH - this.canvas.width);
        this.y = clamp(this.y, 0, WORLD_HEIGHT - this.canvas.height);
    }
    
    /**
     * 将世界坐标转换为屏幕坐标
     */
    worldToScreen(worldX, worldY) {
        return {
            x: worldX - this.x,
            y: worldY - this.y
        };
    }
    
    /**
     * 判断世界坐标是否在可视区域内（带边距）
     */
    isVisible(worldX, worldY, margin = 100) {
        return worldX + margin > this.x &&
               worldX - margin < this.x + this.canvas.width &&
               worldY + margin > this.y &&
               worldY - margin < this.y + this.canvas.height;
    }
    
    /**
     * 判断矩形是否在可视区域内
     */
    isRectVisible(worldX, worldY, w, h, margin = 50) {
        return worldX + w + margin > this.x &&
               worldX - margin < this.x + this.canvas.width &&
               worldY + h + margin > this.y &&
               worldY - margin < this.y + this.canvas.height;
    }
}