(() => {
    "use strict";

    const CONFIG = {
        starCount: 140,
        particleCount: 45,
        gridSpacing: 64,
        arenaPadding: 36,
        wellBaseRadius: 24,
        wellPulseAmplitude: 3.5,
        wellPulseSpeed: 0.0025
    };

    const state = {
        canvas: null,
        ctx: null,
        container: null,
        width: 0,
        height: 0,
        lastTime: 0,
        arena: {
            centerX: 0,
            centerY: 0,
            radius: 0,
            playRadius: 0
        },
        stars: [],
        particles: [],
        animationId: null
    };

    /**
     * Generates a starfield scaled to the current canvas dimensions.
     * @param {number} count
     * @param {number} width
     * @param {number} height
     */
    function createStars(count, width, height) {
        const stars = [];
        for (let i = 0; i < count; i += 1) {
            stars.push({
                x: Math.random() * width,
                y: Math.random() * height,
                radius: Math.random() * 1.5 + 0.35,
                alpha: Math.random() * 0.65 + 0.25,
                twinkleSpeed: Math.random() * 0.003 + 0.001,
                tint: Math.random() > 0.8 ? "125, 211, 252" : "226, 232, 240"
            });
        }
        return stars;
    }

    /**
     * Generates ambient space particles that drift within the arena.
     * @param {number} count
     * @param {number} width
     * @param {number} height
     */
    function createParticles(count, width, height) {
        const particles = [];
        for (let i = 0; i < count; i += 1) {
            particles.push({
                x: Math.random() * width,
                y: Math.random() * height,
                vx: (Math.random() - 0.5) * 18,
                vy: (Math.random() - 0.5) * 18,
                radius: Math.random() * 1.8 + 0.8,
                alpha: Math.random() * 0.45 + 0.2,
                hue: Math.random() > 0.5 ? "56, 189, 248" : "129, 140, 248"
            });
        }
        return particles;
    }

    /**
     * Updates arena geometry and resizes the canvas with devicePixelRatio support.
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

        const minDim = Math.min(state.width, state.height);
        state.arena.centerX = state.width * 0.5;
        state.arena.centerY = state.height * 0.5;
        state.arena.radius = Math.max(80, minDim * 0.5 - CONFIG.arenaPadding);
        state.arena.playRadius = state.arena.radius * 0.72;

        state.stars = createStars(CONFIG.starCount, state.width, state.height);
        state.particles = createParticles(CONFIG.particleCount, state.width, state.height);
    }

    /**
     * Updates ambient particle positions with wrap-around.
     * @param {number} dtSeconds
     */
    function updateParticles(dtSeconds) {
        const { width, height, particles } = state;
        for (const p of particles) {
            p.x += p.vx * dtSeconds;
            p.y += p.vy * dtSeconds;

            if (p.x < 0) p.x = width;
            if (p.x > width) p.x = 0;
            if (p.y < 0) p.y = height;
            if (p.y > height) p.y = 0;
        }
    }

    /**
     * Draws the dark futuristic space backdrop, subtle nebula glow, and coordinate grid.
     */
    function drawSpaceBackdrop(ctx, width, height) {
        const { centerX, centerY } = state.arena;

        const gradient = ctx.createRadialGradient(
            centerX,
            centerY,
            16,
            centerX,
            centerY,
            Math.max(width, height) * 0.8
        );
        gradient.addColorStop(0, "#0b1736");
        gradient.addColorStop(0.45, "#050b1c");
        gradient.addColorStop(1, "#020409");

        ctx.fillStyle = gradient;
        ctx.fillRect(0, 0, width, height);

        // Subtle off-center nebula accent
        const nebula = ctx.createRadialGradient(
            width * 0.28,
            height * 0.3,
            10,
            width * 0.28,
            height * 0.3,
            Math.max(width, height) * 0.45
        );
        nebula.addColorStop(0, "rgba(129, 140, 248, 0.08)");
        nebula.addColorStop(1, "rgba(129, 140, 248, 0)");
        ctx.fillStyle = nebula;
        ctx.fillRect(0, 0, width, height);

        ctx.strokeStyle = "rgba(56, 189, 248, 0.045)";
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
            ctx.fillStyle = `rgba(${star.tint}, ${alpha.toFixed(3)})`;
            ctx.beginPath();
            ctx.arc(star.x, star.y, star.radius, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    /**
     * Draws glowing ambient space particles.
     */
    function drawParticles(ctx, particles) {
        for (const p of particles) {
            ctx.fillStyle = `rgba(${p.hue}, ${p.alpha})`;
            ctx.beginPath();
            ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    /**
     * Draws the outer arena boundary and inner central playing area.
     */
    function drawArenaBounds(ctx, arena, time) {
        const { centerX, centerY, radius, playRadius } = arena;

        // Outer containment boundary
        ctx.save();
        ctx.shadowColor = "rgba(56, 189, 248, 0.55)";
        ctx.shadowBlur = 14;
        ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Rotating dashed orbital ring
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(time * 0.00012);
        ctx.setLineDash([10, 14]);
        ctx.strokeStyle = "rgba(129, 140, 248, 0.35)";
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.arc(0, 0, radius - 10, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Central playing area ring
        ctx.save();
        ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(centerX, centerY, playRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

        // Cardinal boundary markers
        const markerCount = 8;
        ctx.strokeStyle = "rgba(56, 189, 248, 0.45)";
        ctx.lineWidth = 1.5;
        for (let i = 0; i < markerCount; i += 1) {
            const angle = (i / markerCount) * Math.PI * 2;
            const inner = radius - 6;
            const outer = radius + 6;
            ctx.beginPath();
            ctx.moveTo(centerX + Math.cos(angle) * inner, centerY + Math.sin(angle) * inner);
            ctx.lineTo(centerX + Math.cos(angle) * outer, centerY + Math.sin(angle) * outer);
            ctx.stroke();
        }
    }

    /**
     * Draws the central glowing gravity well focal point.
     */
    function drawGravityWell(ctx, centerX, centerY, time) {
        const pulse = Math.sin(time * CONFIG.wellPulseSpeed) * CONFIG.wellPulseAmplitude;
        const coreRadius = CONFIG.wellBaseRadius + pulse;

        const outerGlow = ctx.createRadialGradient(
            centerX,
            centerY,
            coreRadius * 0.35,
            centerX,
            centerY,
            coreRadius * 4.5
        );
        outerGlow.addColorStop(0, "rgba(56, 189, 248, 0.5)");
        outerGlow.addColorStop(0.45, "rgba(129, 140, 248, 0.18)");
        outerGlow.addColorStop(1, "rgba(129, 140, 248, 0)");

        ctx.fillStyle = outerGlow;
        ctx.beginPath();
        ctx.arc(centerX, centerY, coreRadius * 4.5, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "rgba(56, 189, 248, 0.5)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(centerX, centerY, coreRadius * 1.9, 0, Math.PI * 2);
        ctx.stroke();

        ctx.save();
        ctx.shadowColor = "#38bdf8";
        ctx.shadowBlur = 16;
        ctx.fillStyle = "#030712";
        ctx.beginPath();
        ctx.arc(centerX, centerY, coreRadius, 0, Math.PI * 2);
        ctx.fill();

        ctx.strokeStyle = "#38bdf8";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.restore();
    }

    /**
     * Main render loop.
     * @param {number} time
     */
    function render(time) {
        const dtSeconds = state.lastTime ? Math.min(0.05, (time - state.lastTime) / 1000) : 0;
        state.lastTime = time;

        updateParticles(dtSeconds);

        const { ctx, width, height, stars, particles, arena } = state;
        drawSpaceBackdrop(ctx, width, height);
        drawStars(ctx, stars, time);
        drawParticles(ctx, particles);
        drawArenaBounds(ctx, arena, time);
        drawGravityWell(ctx, arena.centerX, arena.centerY, time);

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
