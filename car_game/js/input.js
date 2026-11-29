// ============================================================
// 输入管理器 - 键盘状态跟踪
// ============================================================
class InputManager {
    constructor() {
        // 当前按键状态
        this.keys = {};
        // 刚按下的按键（用于单次触发事件）
        this.justPressed = {};
        
        // 绑定键盘事件
        this._onKeyDown = (e) => {
            const key = e.key;
            if (!this.keys[key]) {
                this.justPressed[key] = true;
            }
            this.keys[key] = true;
            // 阻止方向键滚动页面
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(key)) {
                e.preventDefault();
            }
        };
        
        this._onKeyUp = (e) => {
            const key = e.key;
            this.keys[key] = false;
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', ' '].includes(key)) {
                e.preventDefault();
            }
        };
        
        // 页面失去焦点时重置所有按键
        this._onBlur = () => {
            this.keys = {};
        };
        
        document.addEventListener('keydown', this._onKeyDown);
        document.addEventListener('keyup', this._onKeyUp);
        window.addEventListener('blur', this._onBlur);
    }
    
    /**
     * 检查按键是否被按住
     */
    isDown(key) {
        return this.keys[key] === true;
    }
    
    /**
     * 检查按键是否刚刚被按下（单次触发）
     */
    wasPressed(key) {
        return this.justPressed[key] === true;
    }
    
    /**
     * 清除刚按下的状态（每帧结束后调用）
     */
    clearJustPressed() {
        this.justPressed = {};
    }
    
    /**
     * 销毁输入管理器，移除事件监听
     */
    destroy() {
        document.removeEventListener('keydown', this._onKeyDown);
        document.removeEventListener('keyup', this._onKeyUp);
        window.removeEventListener('blur', this._onBlur);
    }
}