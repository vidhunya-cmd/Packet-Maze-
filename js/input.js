(function (window) {
  "use strict";

  class InputHandler {
    constructor(canvas) {
      this.keys = new Set();
      this.justPressed = new Set();
      this.clicked = false;
      this.clickPos = null;
      this.mouseX = 0;
      this.mouseY = 0;
      this.canvas = canvas;

      this._onKeyDown = (e) => {
        const code = e.code;
        if (
          code === "ArrowUp" ||
          code === "ArrowDown" ||
          code === "ArrowLeft" ||
          code === "ArrowRight" ||
          code === "Space"
        ) {
          e.preventDefault();
        }
        if (!this.keys.has(code)) {
          this.justPressed.add(code);
        }
        this.keys.add(code);
      };

      this._onKeyUp = (e) => {
        this.keys.delete(e.code);
      };

      this._onBlur = () => {
        this.keys.clear();
        this.justPressed.clear();
        this.clicked = false;
        this.clickPos = null;
      };

      this._onVisibilityChange = () => {
        if (document.hidden) {
          this._onBlur();
        }
      };

      this._toCanvasCoords = (e) => {
        if (!this.canvas) {
          return { x: 0, y: 0 };
        }
        const rect = this.canvas.getBoundingClientRect();
        const scaleX = rect.width > 0 ? this.canvas.width / rect.width : 1;
        const scaleY = rect.height > 0 ? this.canvas.height / rect.height : 1;
        return {
          x: (e.clientX - rect.left) * scaleX,
          y: (e.clientY - rect.top) * scaleY
        };
      };

      this._onMouseMove = (e) => {
        const pos = this._toCanvasCoords(e);
        this.mouseX = pos.x;
        this.mouseY = pos.y;
      };

      this._onClick = (e) => {
        const pos = this._toCanvasCoords(e);
        this.mouseX = pos.x;
        this.mouseY = pos.y;
        this.clickPos = pos;
        this.clicked = true;
      };

      window.addEventListener("keydown", this._onKeyDown, { passive: false });
      window.addEventListener("keyup", this._onKeyUp);
      window.addEventListener("blur", this._onBlur);
      document.addEventListener("visibilitychange", this._onVisibilityChange);
      if (this.canvas) {
        this.canvas.addEventListener("mousemove", this._onMouseMove);
        this.canvas.addEventListener("click", this._onClick);
      }
    }

    isDown(code) {
      return this.keys.has(code);
    }

    consume(code) {
      if (this.justPressed.has(code)) {
        this.justPressed.delete(code);
        return true;
      }
      return false;
    }

    consumeClick() {
      if (this.clicked) {
        this.clicked = false;
        this.clickPos = null;
        return true;
      }
      return false;
    }

    getClick() {
      if (this.clicked && this.clickPos) {
        const pos = this.clickPos;
        this.clicked = false;
        this.clickPos = null;
        return pos;
      }
      return null;
    }

    clearFrame() {
      this.justPressed.clear();
      this.clicked = false;
      this.clickPos = null;
    }

    getMoveVector() {
      let dx = 0;
      let dy = 0;
      if (this.isDown("ArrowLeft") || this.isDown("KeyA")) dx -= 1;
      if (this.isDown("ArrowRight") || this.isDown("KeyD")) dx += 1;
      if (this.isDown("ArrowUp") || this.isDown("KeyW")) dy -= 1;
      if (this.isDown("ArrowDown") || this.isDown("KeyS")) dy += 1;

      if (dx !== 0 && dy !== 0) {
        const inv = 1 / Math.SQRT2;
        dx *= inv;
        dy *= inv;
      }
      return { dx, dy };
    }
  }

  window.PM = window.PM || {};
  window.PM.InputHandler = InputHandler;
})(window);
