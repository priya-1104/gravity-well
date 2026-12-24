(() => {
    "use strict";

    const CONFIG = {
        starCount: 110,
        gridSpacing: 64,
        wellBaseRadius: 26,
        wellPulseAmplitude: 4,
        wellPulseSpeed: 0.0025
    };

    const state = {
        canvas: null,
        ctx: null,
        container: null,
        width: 0,
        height: 0,
        stars: [],
        animationId: null
    };

    /**
     * Generates a starfield scaled to the current canvas dimensions.
     * @param {number} count
     * @param {number} width
     * @param {number} height
     * @returns {Array<{x: number, y: number, radius: number, alpha: number, twinkleSpeed: number}>}
     */
    function createStars(count, width, height) {
        const stars = [];
        for (let i = 0; i < count; i += 1) {
            stars.push({
                x: Math.random() * width,
                y: Math.random() * height,
                radius: Math.random() * 1.6 + 0.4,
                alpha: Math.random() * 0.65 + 0.25,
                twinkleSpeed: Math.random() * 0.003 + 0.001
            });
        }
        return stars;
    }

    /**
     * Resizes the canvas to match its responsive container with devicePixelRatio support.
     */
    function resizeCanvas() {
        if (!state.canvas || !state.container || !state.ctx) {
            return;
        }

        const rect = state.container.getBoundingClientRect();
        const dpr = window.devicePixelRatio || 1;

        state.width = Math.max(1, Math.floor(rect.width));
        state.height = Math.max(1, Math.floor(rect.height));

        state.canvas.width = Math.floor(state.width * dpr);
        state.canvas.height = Math.floor(state.height * dpr);
        state.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

        state.stars = createStars(CONFIG.starCount, state.width, state.height);
    }

    /**
     * Draws the deep-space background gradient and subtle coordinate grid.
     */
    function drawSpaceBackdrop(ctx, width, height) {
        const gradient = ctx.createRadialGradient(
            width * 0.5,
            height * 0.5,
            20,
            width * 0.5,
            height * 0.5,
            Math.max(width, height) * 0.75
        );
        gradient.addColorStop(0, "#0a1530");
        gradient.addColorStop(0.55, "#050b1a");
        gradient.addColorStop(1, "#02040a");

        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);

        ctx.strokeStyle = "rgba(56, 189, 248, 0.06)";
        ctx.lineWidth = 1;
        ctx.beginPath();

        for (let x = CONFIG.gridSpacing; x < width; x += CONFIG.gridSpacing) {
            ctx.moveTo(x, 0);
            ctx.lineTo(x, height);
        }
        for (let y = CONFIG.gridSpacing; y < height; y += CONFIG.gridSpacing) {
            ctx.moveTo(0, y);
            ctx.lineTo(width, y);
        }
        ctx.stroke();
    }

    /**
     * Draws twinkling stars across the viewport.
     */
    function drawStars(ctx, stars, time) {
        for (const star of stars) {
            const pulse = Math.sin(time * star.twinkleSpeed) * 0.25;
            const alpha = Math.max(0.15, Math.min(1, star.alpha + pulse));
            ctx.fillStyle = `rgba(226, 232, 240, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    /**
     * Draws a placeholder central gravity well focal point.
     */
    function drawGravityWell(ctx, centerX, centerY, time) {
        const pulse = Math.sin(time * CONFIG.wellPulseSpeed) * CONFIG.wellPulseAmplitude;
        const coreRadius = CONFIG.wellBaseRadius + pulse;

        const outerGlow = ctx.createRadialGradient(
            centerX,
            centerY,
            coreRadius * 0.4,
            centerX,
            centerY,
            coreRadius * 4.2
        );
        outerGlow.addColorStop(0, "rgba(56, 189, 248, 0.45)");
        outerGlow.addColorStop(0.5, "rgba(129, 140, 248, 0.16)");
        outerGlow.addColorStop(1, "rgba(129, 140, 248, 0)");

        ctx.fillStyle = outerGlow;
        ctx.beginPath();
        ctx.arc(centerX, centerY, coreRadius * 4.2, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(centerX, centerY, coreRadius * 1.9, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "#030712";
        ctx.beginPath();
        ctx.arc(centerX, centerY, coreRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.stroke();
    }

    /**
     * Main render loop.
     * @param {number} time
     */
    function render(time) {
        const { ctx, width, height, stars } = state;
        drawSpaceBackdrop(ctx, width, height);
        drawStars(ctx, stars, time);
        drawGravityWell(ctx, width * 0.5, height * 0.5, time);

        state.animationId = window.requestAnimationFrame(render);
    }

    /**
     * Initializes DOM references, event listeners, and starts the render loop.
     */
    function initGame() {
        state.canvas = document.getElementById("game-canvas");
        state.container = document.getElementById("game-container");

        if (!state.canvas || !state.container) {
            return;
        }

        state.ctx = state.canvas.getContext("2d");
        if (!state.ctx) {
            return;
        }

        resizeCanvas();
        window.addEventListener("resize", resizeCanvas);
        state.animationId = window.requestAnimationFrame(render);
    }

    window.addEventListener("DOMContentLoaded", initGame);
})();
