(function (window) {
  "use strict";

  window.addEventListener("DOMContentLoaded", function () {
    if (window.__PM_LOOP_RUNNING) {
      return;
    }
    const canvas = document.getElementById("gameCanvas");
    if (!canvas) {
      return;
    }
    window.__PM_LOOP_RUNNING = true;

    const game = new window.PM.Game(canvas);
    let lastTime = performance.now();

    const dtCap = window.PM.CONFIG.DT_CAP;

    function frame(now) {
      const dt = Math.min(dtCap, Math.max(0, (now - lastTime) / 1000));
      lastTime = now;

      game.update(dt);
      game.render();

      window.requestAnimationFrame(frame);
    }

    window.requestAnimationFrame(frame);
  });
})(window);
