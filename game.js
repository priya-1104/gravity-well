(() => {
    "use strict";

    const CONFIG = {
        starCount: 140,
        particleCount: 45,
        gridSpacing: 64,
        arenaPadding: 36,
        wellBaseRadius: 24,
        wellPulseAmplitude: 3.5,
        wellPulseSpeed: 0.0025,
        gravityScale: 1.0,
        gravitySoftening: 28,
        maxAcceleration: 420,
        maxSpeed: 320,
        maxGravitySources: 5
    };

    const LEVEL_1_CHALLENGES = [
        {
            title: "LEVEL 1 // CHALLENGE 1/3",
            hint: "Place or drag gravity sources to curve the particle into the emerald target.",
            targetOffset: { x: 0.62, y: -0.32 },
            particleSpeed: 1.0
        },
        {
            title: "LEVEL 1 // CHALLENGE 2/3",
            hint: "Faster particle! Use a second gravity source to bend the trajectory.",
            targetOffset: { x: -0.55, y: -0.42 },
            particleSpeed: 1.25
        },
        {
            title: "LEVEL 1 // CHALLENGE 3/3",
            hint: "Final challenge: navigate around the obstacles to reach the lower target.",
            targetOffset: { x: 0.58, y: 0.45 },
            particleSpeed: 1.45
        }
    ];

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
        energyParticle: null,
        extraParticles: [],
        gravitySources: [],
        obstacles: [],
        hazards: [],
        dangerZones: [],
        targetZones: [],
        collisionEffects: [],
        pointer: {
            x: 0,
            y: 0,
            inside: false,
            valid: false
        },
        draggedSource: null,
        selectedSource: null,
        selectedType: "attract",
        gravityScale: CONFIG.gravityScale,
        feedback: {
            text: "",
            color: "#f87171",
            timer: 0
        },
        hud: {
            mode: "start",
            level: 1,
            score: 0,
            hits: 0,
            missed: 0,
            challengeIndex: 0,
            levelComplete: false,
            timeRemaining: 60,
            paused: true
        },
        session: {
            level1Completed: false,
            level2Completed: false,
            level2Unlocked: false,
            level1Score: 0,
            level2Score: 0,
            totalScore: 0
        },
        hudElements: {
            level: null,
            score: null,
            time: null,
            sources: null,
            soundBtn: null,
            pauseBtn: null,
            restartBtn: null,
            tutorialTitle: null,
            tutorialText: null,
            overlay: null,
            overlayBadge: null,
            overlayTitle: null,
            overlayStats: null,
            overlayPrimaryBtn: null,
            overlaySecondaryBtn: null
        },
        audio: {
            ctx: null,
            masterGain: null,
            bgmStarted: false,
            enabled: true,
            lastPlayed: {}
        },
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
     * Creates the main moving energy particle prepared for physics calculations.
     */
    function createEnergyParticle(arena, speedMultiplier = 1.0) {
        return {
            x: arena.centerX - arena.playRadius * 0.65,
            y: arena.centerY + arena.playRadius * 0.25,
            vx: 72 * speedMultiplier,
            vy: -48 * speedMultiplier,
            radius: 7,
            mass: 1,
            color: "#fbbf24",
            glow: "rgba(251, 191, 36, 0.85)",
            trail: []
        };
    }

    /**
     * Creates circular gravity source objects positioned around the arena.
     */
    function createGravitySources(arena) {
        const { centerX, centerY, playRadius } = arena;
        return [
            {
                x: centerX - playRadius * 0.25,
                y: centerY - playRadius * 0.35,
                radius: 18,
                strength: 1100,
                type: "attract",
                color: "#a855f7",
                glow: "rgba(168, 85, 247, 0.65)"
            },
            {
                x: centerX + playRadius * 0.3,
                y: centerY + playRadius * 0.28,
                radius: 20,
                strength: 1100,
                type: "attract",
                color: "#ec4899",
                glow: "rgba(236, 72, 153, 0.65)"
            }
        ];
    }

    /**
     * Creates solid circular obstacles inside the arena.
     */
    function createObstacles(arena) {
        const { centerX, centerY, playRadius } = arena;
        return [
            {
                x: centerX,
                y: centerY - playRadius * 0.52,
                radius: 16,
                color: "#64748b",
                glow: "rgba(148, 163, 184, 0.45)"
            },
            {
                x: centerX - playRadius * 0.42,
                y: centerY + playRadius * 0.48,
                radius: 14,
                color: "#64748b",
                glow: "rgba(148, 163, 184, 0.45)"
            }
        ];
    }

    /**
     * Creates Level 2 static and moving obstacles with tighter corridors.
     */
    function createLevel2Obstacles(arena) {
        const { centerX, centerY, playRadius } = arena;
        return [
            { x: centerX - playRadius * 0.18, y: centerY - playRadius * 0.55, radius: 18, color: "#64748b", glow: "rgba(148, 163, 184, 0.45)" },
            { x: centerX + playRadius * 0.22, y: centerY + playRadius * 0.52, radius: 18, color: "#64748b", glow: "rgba(148, 163, 184, 0.45)" },
            {
                x: centerX - playRadius * 0.55,
                y: centerY + playRadius * 0.15,
                baseY: centerY + playRadius * 0.15,
                rangeY: playRadius * 0.24,
                phase: 0,
                speed: 1.4,
                radius: 14,
                color: "#94a3b8",
                glow: "rgba(148, 163, 184, 0.55)"
            },
            {
                x: centerX + playRadius * 0.55,
                y: centerY - playRadius * 0.15,
                baseY: centerY - playRadius * 0.15,
                rangeY: playRadius * 0.24,
                phase: Math.PI,
                speed: 1.4,
                radius: 14,
                color: "#94a3b8",
                glow: "rgba(148, 163, 184, 0.55)"
            }
        ];
    }

    /**
     * Creates dangerous collision zones for Level 2.
     */
    function createLevel2DangerZones(arena) {
        const { centerX, centerY, playRadius } = arena;
        return [
            {
                x: centerX - playRadius * 0.48,
                y: centerY - playRadius * 0.48,
                radius: 24,
                color: "#ef4444",
                glow: "rgba(239, 68, 68, 0.45)"
            },
            {
                x: centerX + playRadius * 0.48,
                y: centerY + playRadius * 0.48,
                radius: 24,
                color: "#ef4444",
                glow: "rgba(239, 68, 68, 0.45)"
            }
        ];
    }

    /**
     * Creates Level 2 moving hazards with competing orbital and patrol patterns.
     */
    function createLevel2Hazards(arena) {
        const { centerX, centerY, playRadius } = arena;
        return [
            {
                mode: "orbit",
                angle: 0,
                speed: 1.35,
                orbitRadius: playRadius * 0.48,
                x: centerX + playRadius * 0.48,
                y: centerY,
                radius: 13,
                color: "#ef4444",
                glow: "rgba(239, 68, 68, 0.75)"
            },
            {
                mode: "patrol",
                phase: 0,
                speed: 1.8,
                baseX: centerX,
                baseY: centerY,
                rangeX: playRadius * 0.68,
                rangeY: playRadius * 0.22,
                x: centerX,
                y: centerY,
                radius: 12,
                color: "#f97316",
                glow: "rgba(249, 115, 22, 0.75)"
            }
        ];
    }

    /**
     * Creates multiple target zones for Level 2.
     */
    function createLevel2Targets(arena) {
        const { centerX, centerY, playRadius } = arena;
        return [
            {
                x: centerX + playRadius * 0.62,
                y: centerY - playRadius * 0.48,
                radius: 20,
                reached: false,
                color: "#34d399",
                glow: "rgba(52, 211, 153, 0.55)"
            },
            {
                x: centerX - playRadius * 0.58,
                y: centerY + playRadius * 0.52,
                radius: 20,
                reached: false,
                color: "#34d399",
                glow: "rgba(52, 211, 153, 0.55)"
            }
        ];
    }

    /**
     * Creates target zones inside the central playing area for the active challenge.
     */
    function createTargetZones(arena, challengeIndex = 0) {
        const { centerX, centerY, playRadius } = arena;
        const challenge = LEVEL_1_CHALLENGES[challengeIndex] || LEVEL_1_CHALLENGES[0];
        return [
            {
                x: centerX + playRadius * challenge.targetOffset.x,
                y: centerY + playRadius * challenge.targetOffset.y,
                radius: 22,
                reached: false,
                color: "#34d399",
                glow: "rgba(52, 211, 153, 0.55)"
            }
        ];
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
        if (!state.energyParticle) {
            state.energyParticle = createEnergyParticle(state.arena, LEVEL_1_CHALLENGES[0].particleSpeed);
            state.gravitySources = createGravitySources(state.arena);
            state.obstacles = createObstacles(state.arena);
            state.targetZones = createTargetZones(state.arena, 0);
            state.collisionEffects = [];
        }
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
     * Applies softened inverse-square gravity forces from all sources to the particle.
     * @param {object} particle
     * @param {Array<object>} sources
     * @param {number} dtSeconds
     */
    function applyGravityForces(particle, sources, dtSeconds) {
        if (!particle || sources.length === 0 || dtSeconds <= 0) {
            return;
        }

        const softeningSq = CONFIG.gravitySoftening * CONFIG.gravitySoftening;
        let ax = 0;
        let ay = 0;

        for (const src of sources) {
            const dx = src.x - particle.x;
            const dy = src.y - particle.y;
            const distSq = dx * dx + dy * dy;
            const dist = Math.sqrt(distSq);

            if (dist < 0.001) {
                continue;
            }

            const rawAccel = (src.strength * state.gravityScale * 18) / (distSq + softeningSq);
            const clampedAccel = Math.max(-CONFIG.maxAcceleration, Math.min(CONFIG.maxAcceleration, rawAccel));

            ax += (dx / dist) * clampedAccel;
            ay += (dy / dist) * clampedAccel;
        }

        particle.vx += ax * dtSeconds;
        particle.vy += ay * dtSeconds;

        const speed = Math.hypot(particle.vx, particle.vy);
        if (speed > CONFIG.maxSpeed) {
            const scale = CONFIG.maxSpeed / speed;
            particle.vx *= scale;
            particle.vy *= scale;
        }
    }

    /**
     * Spawns a visual expanding ring effect at a collision point.
     */
    function spawnCollisionEffect(x, y, color) {
        state.collisionEffects.push({
            x,
            y,
            radius: 4,
            maxRadius: 26,
            alpha: 0.9,
            color
        });
    }

    /**
     * Updates active collision visual effects.
     */
    function updateCollisionEffects(dtSeconds) {
        for (let i = state.collisionEffects.length - 1; i >= 0; i -= 1) {
            const fx = state.collisionEffects[i];
            fx.radius += 75 * dtSeconds;
            fx.alpha -= 2.4 * dtSeconds;
            if (fx.alpha <= 0 || fx.radius >= fx.maxRadius) {
                state.collisionEffects.splice(i, 1);
            }
        }
    }

    /**
     * Resolves elastic collision between the particle and a solid circular object.
     */
    function resolveCircleCollision(particle, circle, effectColor) {
        const dx = particle.x - circle.x;
        const dy = particle.y - circle.y;
        const dist = Math.hypot(dx, dy);
        const minDist = particle.radius + circle.radius;

        if (dist >= minDist || dist < 0.0001) {
            return false;
        }

        const nx = dx / dist;
        const ny = dy / dist;
        particle.x = circle.x + nx * minDist;
        particle.y = circle.y + ny * minDist;

        const dot = particle.vx * nx + particle.vy * ny;
        if (dot < 0) {
            const restitution = 0.92;
            particle.vx -= (1 + restitution) * dot * nx;
            particle.vy -= (1 + restitution) * dot * ny;
            spawnCollisionEffect(circle.x + nx * circle.radius, circle.y + ny * circle.radius, effectColor);
            playCollisionSound();
        }
        return true;
    }

    /**
     * Updates moving obstacles in Level 2.
     */
    function updateObstacles(dtSeconds) {
        for (const obs of state.obstacles) {
            if (obs.rangeY) {
                obs.phase += obs.speed * dtSeconds;
                obs.y = obs.baseY + Math.sin(obs.phase) * obs.rangeY;
            }
        }
    }

    /**
     * Updates moving hazards for Level 2.
     */
    function updateHazards(dtSeconds) {
        const { centerX, centerY } = state.arena;
        for (const h of state.hazards) {
            if (h.mode === "orbit") {
                h.angle += h.speed * dtSeconds;
                h.x = centerX + Math.cos(h.angle) * h.orbitRadius;
                h.y = centerY + Math.sin(h.angle) * h.orbitRadius;
            } else if (h.mode === "patrol") {
                h.phase += h.speed * dtSeconds;
                h.x = h.baseX + Math.sin(h.phase) * h.rangeX;
                h.y = h.baseY + Math.cos(h.phase * 2) * h.rangeY;
            }
        }
    }

    /**
     * Checks whether the particle collided with any moving hazard.
     */
    function checkHazards(particle, hazards) {
        for (const h of hazards) {
            const dist = Math.hypot(particle.x - h.x, particle.y - h.y);
            if (dist <= particle.radius + h.radius) {
                spawnCollisionEffect(particle.x, particle.y, h.color);
                state.hud.missed += 1;
                state.hud.score = Math.max(0, state.hud.score - 25);
                showFeedback("HAZARD IMPACT -25", "#ef4444");
                const speedMult = state.hud.level >= 2 ? 1.55 : LEVEL_1_CHALLENGES[state.hud.challengeIndex].particleSpeed;
                const fresh = createEnergyParticle(state.arena, speedMult);
                particle.x = fresh.x;
                particle.y = fresh.y;
                particle.vx = fresh.vx;
                particle.vy = fresh.vy;
                particle.trail = [];
                return true;
            }
        }
        return false;
    }

    /**
     * Checks whether the particle entered a dangerous collision zone.
     */
    function checkDangerZones(particle, zones) {
        for (const zone of zones) {
            const dist = Math.hypot(particle.x - zone.x, particle.y - zone.y);
            if (dist <= zone.radius + particle.radius * 0.5) {
                spawnCollisionEffect(particle.x, particle.y, zone.color);
                state.hud.missed += 1;
                state.hud.score = Math.max(0, state.hud.score - 25);
                showFeedback("DANGER ZONE -25", "#ef4444");
                const fresh = createEnergyParticle(state.arena, 1.55);
                particle.x = fresh.x;
                particle.y = fresh.y;
                particle.vx = fresh.vx;
                particle.vy = fresh.vy;
                particle.trail = [];
                return true;
            }
        }
        return false;
    }

    /**
     * Checks whether the particle has entered any target zone.
     */
    function checkTargetZones(particle, zones) {
        for (const zone of zones) {
            if (zone.reached) continue;
            const dist = Math.hypot(particle.x - zone.x, particle.y - zone.y);
            if (dist <= zone.radius + particle.radius * 0.5) {
                state.hud.score += 100;
                state.hud.hits += 1;
                spawnCollisionEffect(zone.x, zone.y, zone.color);
                playSuccessSound();
                showFeedback("TARGET HIT +100", "#34d399");

                if (state.hud.level === 1 && state.hud.challengeIndex < LEVEL_1_CHALLENGES.length - 1) {
                    state.hud.challengeIndex += 1;
                    const nextChallenge = LEVEL_1_CHALLENGES[state.hud.challengeIndex];
                    state.targetZones = createTargetZones(state.arena, state.hud.challengeIndex);
                    state.energyParticle = createEnergyParticle(state.arena, nextChallenge.particleSpeed);
                } else if (state.hud.level === 1 && !state.hud.levelComplete) {
                    completeLevelOne();
                } else {
                    zone.reached = true;
                    const allReached = zones.every((z) => z.reached);
                    if (allReached && !state.hud.levelComplete) {
                        completeLevelTwo();
                    } else {
                        state.energyParticle = createEnergyParticle(state.arena, 1.55);
                    }
                }
                return;
            }
        }
    }

    /**
     * Updates a single moving energy particle and resolves collisions.
     * @param {object} particle
     * @param {number} dtSeconds
     */
    function updateSingleParticle(particle, dtSeconds) {
        const { centerX, centerY, radius } = state.arena;
        if (!particle) {
            return;
        }

        applyGravityForces(particle, state.gravitySources, dtSeconds);

        particle.trail.push({ x: particle.x, y: particle.y });
        if (particle.trail.length > 48) {
            particle.trail.shift();
        }

        particle.x += particle.vx * dtSeconds;
        particle.y += particle.vy * dtSeconds;

        const dx = particle.x - centerX;
        const dy = particle.y - centerY;
        const dist = Math.hypot(dx, dy);
        const maxDist = radius - particle.radius - 4;

        if (dist > maxDist && dist > 0) {
            const nx = dx / dist;
            const ny = dy / dist;
            spawnCollisionEffect(centerX + nx * radius, centerY + ny * radius, "#f87171");
            state.hud.missed += 1;
            state.hud.score = Math.max(0, state.hud.score - 25);
            showFeedback(`PARTICLE MISSED -25`, "#f87171");
            const speedMult = state.hud.level >= 2 ? 1.55 : LEVEL_1_CHALLENGES[state.hud.challengeIndex].particleSpeed;
            const fresh = createEnergyParticle(state.arena, speedMult);
            particle.x = fresh.x;
            particle.y = fresh.y;
            particle.vx = fresh.vx;
            particle.vy = fresh.vy;
            particle.trail = [];
            return;
        }

        for (const obstacle of state.obstacles) {
            resolveCircleCollision(particle, obstacle, "#94a3b8");
        }

        for (const src of state.gravitySources) {
            resolveCircleCollision(particle, src, src.color);
        }

        if (checkHazards(particle, state.hazards)) {
            return;
        }

        if (checkDangerZones(particle, state.dangerZones)) {
            return;
        }

        checkTargetZones(particle, state.targetZones);
    }

    /**
     * Updates all active energy particles.
     * @param {number} dtSeconds
     */
    function updateEnergyParticle(dtSeconds) {
        updateSingleParticle(state.energyParticle, dtSeconds);
        for (const extra of state.extraParticles) {
            updateSingleParticle(extra, dtSeconds);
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

        ctx.save();
        ctx.shadowColor = "rgba(56, 189, 248, 0.55)";
        ctx.shadowBlur = 14;
        ctx.strokeStyle = "rgba(56, 189, 248, 0.55)";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(centerX, centerY, radius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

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

        ctx.save();
        ctx.strokeStyle = "rgba(56, 189, 248, 0.22)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(centerX, centerY, playRadius, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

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

        // Rotating energy accretion ring
        ctx.save();
        ctx.translate(centerX, centerY);
        ctx.rotate(-time * 0.0008);
        ctx.setLineDash([8, 12]);
        ctx.strokeStyle = "rgba(129, 140, 248, 0.55)";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(0, 0, coreRadius * 1.45, 0, Math.PI * 2);
        ctx.stroke();
        ctx.restore();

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
     * Draws circular gravity source objects and their influence fields.
     */
    function drawGravitySources(ctx, sources, time) {
        for (const src of sources) {
            const pulse = Math.sin(time * 0.004) * 2.5;
            const influenceRadius = src.radius * 4.6;
            const isSelected = src === state.selectedSource;

            const field = ctx.createRadialGradient(
                src.x,
                src.y,
                src.radius,
                src.x,
                src.y,
                influenceRadius
            );
            field.addColorStop(0, src.type === "repel" ? "rgba(236, 72, 153, 0.16)" : "rgba(168, 85, 247, 0.16)");
            field.addColorStop(1, "rgba(0, 0, 0, 0)");
            ctx.fillStyle = field;
            ctx.beginPath();
            ctx.arc(src.x, src.y, influenceRadius, 0, Math.PI * 2);
            ctx.fill();

            ctx.save();
            ctx.setLineDash([4, 6]);
            ctx.strokeStyle = src.type === "repel" ? "rgba(236, 72, 153, 0.25)" : "rgba(168, 85, 247, 0.25)";
            ctx.lineWidth = 1;
            ctx.beginPath();
            ctx.arc(src.x, src.y, influenceRadius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            ctx.save();
            ctx.shadowColor = src.glow;
            ctx.shadowBlur = isSelected ? 20 : 14;

            ctx.strokeStyle = isSelected ? "#38bdf8" : src.glow;
            ctx.lineWidth = isSelected ? 2 : 1.5;
            ctx.beginPath();
            ctx.arc(src.x, src.y, src.radius + 7 + pulse, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = "#090d1f";
            ctx.beginPath();
            ctx.arc(src.x, src.y, src.radius, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = src.color;
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.restore();
        }
    }

    /**
     * Draws temporary placement feedback text near the top of the arena.
     */
    function drawFeedback(ctx, arena) {
        if (state.feedback.timer <= 0 || !state.feedback.text) {
            return;
        }
        ctx.save();
        ctx.globalAlpha = Math.min(1, state.feedback.timer);
        ctx.font = "600 12px 'Segoe UI', system-ui, sans-serif";
        ctx.textAlign = "center";
        ctx.fillStyle = state.feedback.color;
        ctx.fillText(state.feedback.text, arena.centerX, Math.max(24, arena.centerY - arena.radius + 22));
        ctx.restore();
    }

    /**
     * Draws solid circular obstacles.
     */
    function drawObstacles(ctx, obstacles) {
        for (const obs of obstacles) {
            ctx.save();
            ctx.shadowColor = obs.glow;
            ctx.shadowBlur = 10;
            ctx.fillStyle = "#1e293b";
            ctx.beginPath();
            ctx.arc(obs.x, obs.y, obs.radius, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = obs.color;
            ctx.lineWidth = 2;
            ctx.stroke();
            ctx.restore();
        }
    }

    /**
     * Draws dangerous collision zones.
     */
    function drawDangerZones(ctx, zones, time) {
        for (const zone of zones) {
            const pulse = Math.sin(time * 0.006) * 2.5;
            ctx.save();
            ctx.fillStyle = "rgba(239, 68, 68, 0.14)";
            ctx.beginPath();
            ctx.arc(zone.x, zone.y, zone.radius + pulse, 0, Math.PI * 2);
            ctx.fill();

            ctx.setLineDash([5, 5]);
            ctx.strokeStyle = zone.color;
            ctx.lineWidth = 1.5;
            ctx.stroke();
            ctx.restore();
        }
    }

    /**
     * Draws moving hazards.
     */
    function drawHazards(ctx, hazards) {
        for (const h of hazards) {
            ctx.save();
            ctx.shadowColor = h.glow;
            ctx.shadowBlur = 14;
            ctx.fillStyle = "#2b0909";
            ctx.beginPath();
            ctx.arc(h.x, h.y, h.radius, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = h.color;
            ctx.lineWidth = 2.5;
            ctx.stroke();
            ctx.restore();
        }
    }

    /**
     * Draws expanding collision ring effects.
     */
    function drawCollisionEffects(ctx, effects) {
        for (const fx of effects) {
            ctx.save();
            ctx.globalAlpha = Math.max(0, fx.alpha);
            ctx.strokeStyle = fx.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(fx.x, fx.y, fx.radius, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();
        }
    }

    /**
     * Draws target zones with distinct emerald styling.
     */
    function drawTargetZones(ctx, zones, time) {
        for (const zone of zones) {
            const pulse = Math.sin(time * 0.0035) * 3;

            ctx.save();
            ctx.shadowColor = zone.glow;
            ctx.shadowBlur = 14;

            ctx.strokeStyle = zone.color;
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(zone.x, zone.y, zone.radius + pulse, 0, Math.PI * 2);
            ctx.stroke();

            ctx.fillStyle = zone.reached ? "rgba(52, 211, 153, 0.35)" : "rgba(52, 211, 153, 0.14)";
            ctx.beginPath();
            ctx.arc(zone.x, zone.y, zone.radius * 0.72, 0, Math.PI * 2);
            ctx.fill();

            ctx.save();
            ctx.translate(zone.x, zone.y);
            ctx.rotate(time * 0.0012);
            ctx.setLineDash([4, 6]);
            ctx.strokeStyle = "rgba(110, 231, 183, 0.75)";
            ctx.lineWidth = 1.25;
            ctx.beginPath();
            ctx.arc(0, 0, zone.radius * 0.55, 0, Math.PI * 2);
            ctx.stroke();
            ctx.restore();

            ctx.fillStyle = zone.color;
            ctx.beginPath();
            ctx.arc(zone.x, zone.y, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.restore();
        }
    }

    /**
     * Draws the moving energy particle and its motion trail.
     */
    function drawEnergyParticle(ctx, particle) {
        if (!particle) {
            return;
        }

        if (particle.trail.length > 1) {
            ctx.save();
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            for (let i = 1; i < particle.trail.length; i += 1) {
                const prev = particle.trail[i - 1];
                const curr = particle.trail[i];
                const ratio = i / particle.trail.length;
                ctx.strokeStyle = `rgba(251, 191, 36, ${(ratio * 0.65).toFixed(3)})`;
                ctx.lineWidth = Math.max(1, ratio * 4.5);
                ctx.beginPath();
                ctx.moveTo(prev.x, prev.y);
                ctx.lineTo(curr.x, curr.y);
                ctx.stroke();
            }
            ctx.restore();
        }

        const speed = Math.hypot(particle.vx, particle.vy);
        if (speed > 1) {
            const dirX = particle.vx / speed;
            const dirY = particle.vy / speed;
            ctx.save();
            ctx.strokeStyle = "rgba(254, 243, 199, 0.7)";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.moveTo(particle.x, particle.y);
            ctx.lineTo(particle.x + dirX * 18, particle.y + dirY * 18);
            ctx.stroke();
            ctx.restore();
        }

        ctx.save();
        ctx.shadowColor = particle.glow;
        ctx.shadowBlur = 16;
        ctx.fillStyle = particle.color;
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.radius, 0, Math.PI * 2);
        ctx.fill();

        ctx.fillStyle = "#fef3c7";
        ctx.beginPath();
        ctx.arc(particle.x, particle.y, particle.radius * 0.45, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
    }

    /**
     * Returns the canvas-relative coordinates for a pointer event.
     */
    function getCanvasPoint(event) {
        const rect = state.canvas.getBoundingClientRect();
        return {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };
    }

    /**
     * Shows a temporary status/feedback message in the arena.
     */
    function showFeedback(text, color = "#f87171") {
        state.feedback.text = text;
        state.feedback.color = color;
        state.feedback.timer = 1.6;
    }

    /**
     * Checks whether a gravity source can be placed at (x, y) inside the arena.
     */
    function isValidPlacement(x, y, ignoreSource = null) {
        if (!ignoreSource && state.gravitySources.length >= CONFIG.maxGravitySources) {
            return false;
        }

        const { centerX, centerY, radius } = state.arena;
        const sourceRadius = 18;
        const distFromCenter = Math.hypot(x - centerX, y - centerY);

        if (distFromCenter + sourceRadius > radius - 4) {
            return false;
        }
        if (distFromCenter < CONFIG.wellBaseRadius + sourceRadius + 10) {
            return false;
        }

        for (const zone of state.targetZones) {
            if (Math.hypot(x - zone.x, y - zone.y) < zone.radius + sourceRadius + 6) {
                return false;
            }
        }

        for (const src of state.gravitySources) {
            if (src === ignoreSource) continue;
            if (Math.hypot(x - src.x, y - src.y) < src.radius + sourceRadius + 6) {
                return false;
            }
        }

        return true;
    }

    /**
     * Finds an existing gravity source at (x, y), if any.
     */
    function findGravitySourceAt(x, y) {
        for (let i = state.gravitySources.length - 1; i >= 0; i -= 1) {
            const src = state.gravitySources[i];
            if (Math.hypot(x - src.x, y - src.y) <= src.radius + 8) {
                return src;
            }
        }
        return null;
    }

    /**
     * Creates a new gravity source object at (x, y).
     */
    function createGravitySourceAt(x, y, type) {
        const isRepel = type === "repel";
        return {
            x,
            y,
            radius: 18,
            strength: isRepel ? -1100 : 1100,
            type,
            color: isRepel ? "#ec4899" : "#a855f7",
            glow: isRepel ? "rgba(236, 72, 153, 0.65)" : "rgba(168, 85, 247, 0.65)"
        };
    }

    /**
     * Draws a placement preview indicator at the pointer position.
     */
    function drawPlacementIndicator(ctx, pointer) {
        if (!pointer.inside || state.draggedSource) {
            return;
        }

        const color = pointer.valid ? "rgba(56, 189, 248, 0.75)" : "rgba(248, 113, 113, 0.75)";
        ctx.save();
        ctx.setLineDash([4, 4]);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 18, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = pointer.valid ? "rgba(56, 189, 248, 0.12)" : "rgba(248, 113, 113, 0.12)";
        ctx.fill();
        ctx.restore();
    }

    /**
     * Initializes Web Audio API context and ambient background music on user gesture.
     */
    function ensureAudio() {
        if (!state.audio.enabled) {
            return null;
        }
        if (!state.audio.ctx) {
            const AudioCtx = window.AudioContext || window.webkitAudioContext;
            if (!AudioCtx) {
                return null;
            }
            state.audio.ctx = new AudioCtx();
            state.audio.masterGain = state.audio.ctx.createGain();
            state.audio.masterGain.gain.value = 0.25;
            state.audio.masterGain.connect(state.audio.ctx.destination);
        }
        if (state.audio.ctx.state === "suspended") {
            state.audio.ctx.resume();
        }
        if (!state.audio.bgmStarted) {
            startBackgroundMusic();
        }
        return state.audio.ctx;
    }

    /**
     * Starts a subtle ambient space drone for background music.
     */
    function startBackgroundMusic() {
        const ctx = state.audio.ctx;
        if (!ctx || state.audio.bgmStarted) {
            return;
        }
        state.audio.bgmStarted = true;

        const filter = ctx.createBiquadFilter();
        filter.type = "lowpass";
        filter.frequency.value = 260;

        const bgmGain = ctx.createGain();
        bgmGain.gain.value = 0.14;
        filter.connect(bgmGain);
        bgmGain.connect(state.audio.masterGain);

        const osc1 = ctx.createOscillator();
        osc1.type = "sine";
        osc1.frequency.value = 55;
        osc1.connect(filter);
        osc1.start();

        const osc2 = ctx.createOscillator();
        osc2.type = "triangle";
        osc2.frequency.value = 82.41;
        osc2.connect(filter);
        osc2.start();
    }

    /**
     * Plays a synthesized sound effect with cooldown to prevent overlapping spam.
     */
    function playSfx(startFreq, endFreq, duration, type = "sine", volume = 0.2, cooldownKey = "default", cooldownMs = 60) {
        if (!state.audio.enabled) {
            return;
        }
        const nowMs = performance.now();
        const last = state.audio.lastPlayed[cooldownKey] || 0;
        if (nowMs - last < cooldownMs) {
            return;
        }
        state.audio.lastPlayed[cooldownKey] = nowMs;

        const ctx = ensureAudio();
        if (!ctx) {
            return;
        }

        const now = ctx.currentTime;
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = type;
        osc.frequency.setValueAtTime(startFreq, now);
        osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq), now + duration);

        gain.gain.setValueAtTime(volume, now);
        gain.gain.exponentialRampToValueAtTime(0.001, now + duration);

        osc.connect(gain);
        gain.connect(state.audio.masterGain);
        osc.start(now);
        osc.stop(now + duration);
    }

    function playPlaceSound() {
        playSfx(360, 620, 0.12, "sine", 0.18, "place", 70);
    }

    function playCollisionSound() {
        playSfx(180, 70, 0.1, "triangle", 0.2, "collision", 90);
    }

    function playSuccessSound() {
        playSfx(523.25, 783.99, 0.22, "sine", 0.24, "success", 120);
    }

    function playButtonSound() {
        playSfx(620, 480, 0.05, "sine", 0.12, "button", 40);
    }

    /**
     * Updates HUD DOM elements with current game state.
     */
    function updateHud() {
        const { hud, hudElements, gravitySources } = state;
        if (hudElements.level) {
            hudElements.level.textContent = String(hud.level);
        }
        if (hudElements.score) {
            hudElements.score.textContent = String(hud.score);
        }
        if (hudElements.time) {
            hudElements.time.textContent = `${Math.max(0, Math.ceil(hud.timeRemaining))}s`;
        }
        if (hudElements.sources) {
            hudElements.sources.textContent = `${gravitySources.length}/${CONFIG.maxGravitySources}`;
        }
        if (hudElements.soundBtn) {
            hudElements.soundBtn.textContent = state.audio.enabled ? "SOUND: ON" : "SOUND: OFF";
        }
        if (hudElements.pauseBtn) {
            hudElements.pauseBtn.textContent = hud.paused ? "RESUME" : "PAUSE";
        }
        if (hudElements.tutorialTitle && hudElements.tutorialText) {
            const challenge = LEVEL_1_CHALLENGES[hud.challengeIndex] || LEVEL_1_CHALLENGES[0];
            hudElements.tutorialTitle.textContent =
                hud.level === 1 ? challenge.title : "LEVEL 2 // GRAVITY UNDER PRESSURE";
            hudElements.tutorialText.textContent =
                hud.level === 1 ? challenge.hint : "Avoid moving red hazards and hit both emerald targets.";
        }
    }

    /**
     * Calculates accuracy bonus based on hits vs total attempts.
     */
    function calculateAccuracyBonus(hits, missed) {
        const total = hits + missed;
        if (total <= 0) {
            return 0;
        }
        return Math.round((hits / total) * 150);
    }

    /**
     * Shows the unified game-state overlay for start, pause, victory, or game-over.
     */
    function showOverlay(mode, badge, title, stats, primaryLabel, showSecondary = false) {
        state.hud.mode = mode;
        state.hud.paused = true;
        if (state.hudElements.overlayBadge) state.hudElements.overlayBadge.textContent = badge;
        if (state.hudElements.overlayTitle) state.hudElements.overlayTitle.textContent = title;
        if (state.hudElements.overlayStats) state.hudElements.overlayStats.textContent = stats;
        if (state.hudElements.overlayPrimaryBtn) state.hudElements.overlayPrimaryBtn.textContent = primaryLabel;
        if (state.hudElements.overlaySecondaryBtn) {
            state.hudElements.overlaySecondaryBtn.classList.toggle("hidden", !showSecondary);
        }
        if (state.hudElements.overlay) {
            state.hudElements.overlay.classList.remove("hidden");
        }
        updateHud();
    }

    function hideOverlay() {
        state.hud.mode = "playing";
        state.hud.paused = false;
        if (state.hudElements.overlay) {
            state.hudElements.overlay.classList.add("hidden");
        }
        updateHud();
    }

    /**
     * Triggers the game-over state on timeout or too many missed particles.
     */
    function triggerGameOver(reason) {
        if (state.hud.mode === "gameover") {
            return;
        }
        const total = state.session.totalScore + state.hud.score;
        showOverlay(
            "gameover",
            "MISSION FAILED",
            "GAME OVER",
            `${reason} | Final Score: ${total} | Hits: ${state.hud.hits} | Missed: ${state.hud.missed}`,
            "PLAY AGAIN",
            false
        );
    }

    /**
     * Triggers Level 1 completion animation, score calculation, and overlay.
     */
    function completeLevelOne() {
        state.hud.levelComplete = true;

        const timeBonus = Math.max(0, Math.ceil(state.hud.timeRemaining) * 5);
        const accuracyBonus = calculateAccuracyBonus(state.hud.hits, state.hud.missed);
        const missPenalty = state.hud.missed * 20;
        const finalScore = Math.max(0, state.hud.score + timeBonus + accuracyBonus - missPenalty);
        state.hud.score = finalScore;

        state.session.level1Completed = true;
        state.session.level2Unlocked = true;
        state.session.level1Score = finalScore;
        state.session.totalScore = finalScore + state.session.level2Score;

        for (let i = 0; i < 6; i += 1) {
            const angle = (i / 6) * Math.PI * 2;
            spawnCollisionEffect(
                state.arena.centerX + Math.cos(angle) * 40,
                state.arena.centerY + Math.sin(angle) * 40,
                "#34d399"
            );
        }

        showOverlay(
            "level1_victory",
            "SECTOR CLEARED",
            "LEVEL 1 COMPLETE",
            `Level 1 Score: ${finalScore} | Time: +${timeBonus} | Accuracy: +${accuracyBonus}`,
            "PROCEED TO LEVEL 2",
            true
        );
    }

    /**
     * Triggers Level 2 completion animation and displays final session score.
     */
    function completeLevelTwo() {
        state.hud.levelComplete = true;

        const timeBonus = Math.max(0, Math.ceil(state.hud.timeRemaining) * 5);
        const accuracyBonus = calculateAccuracyBonus(state.hud.hits, state.hud.missed);
        const missPenalty = state.hud.missed * 20;
        const finalScore = Math.max(0, state.hud.score + timeBonus + accuracyBonus - missPenalty);
        state.hud.score = finalScore;

        state.session.level2Completed = true;
        state.session.level2Score = finalScore;
        state.session.totalScore = state.session.level1Score + finalScore;

        for (let i = 0; i < 8; i += 1) {
            const angle = (i / 8) * Math.PI * 2;
            spawnCollisionEffect(
                state.arena.centerX + Math.cos(angle) * 48,
                state.arena.centerY + Math.sin(angle) * 48,
                "#38bdf8"
            );
        }

        showOverlay(
            "level2_victory",
            "CAMPAIGN COMPLETE",
            "LEVEL 2 VICTORY",
            `Level 2 Score: ${finalScore} | Final Session Score: ${state.session.totalScore} | Accuracy: +${accuracyBonus}`,
            "PLAY AGAIN",
            false
        );
    }

    /**
     * Resets the current round state (sources, particle, timer, pause).
     */
    function resetRound() {
        state.gravitySources = createGravitySources(state.arena);
        state.hud.challengeIndex = 0;
        state.hud.levelComplete = false;
        state.hud.level = 1;
        state.hud.score = 0;
        state.hud.hits = 0;
        state.hud.missed = 0;
        state.hud.timeRemaining = 60;
        state.targetZones = createTargetZones(state.arena, 0);
        state.obstacles = createObstacles(state.arena);
        state.hazards = [];
        state.dangerZones = [];
        state.extraParticles = [];
        state.energyParticle = createEnergyParticle(state.arena, LEVEL_1_CHALLENGES[0].particleSpeed);
        hideOverlay();
    }

    /**
     * Attaches mouse and keyboard controls for gravity source management.
     */
    function bindControls() {
        const { canvas } = state;

        canvas.addEventListener("mousemove", (event) => {
            const pt = getCanvasPoint(event);
            state.pointer.x = pt.x;
            state.pointer.y = pt.y;
            state.pointer.inside = true;

            if (state.draggedSource) {
                if (isValidPlacement(pt.x, pt.y, state.draggedSource)) {
                    state.draggedSource.x = pt.x;
                    state.draggedSource.y = pt.y;
                }
                state.pointer.valid = true;
            } else {
                state.pointer.valid = isValidPlacement(pt.x, pt.y);
            }
        });

        canvas.addEventListener("mouseleave", () => {
            state.pointer.inside = false;
            state.draggedSource = null;
        });

        canvas.addEventListener("mousedown", (event) => {
            if (event.button !== 0) {
                return;
            }
            const pt = getCanvasPoint(event);
            const existing = findGravitySourceAt(pt.x, pt.y);
            if (existing) {
                state.selectedSource = existing;
                state.draggedSource = existing;
                return;
            }

            state.selectedSource = null;
            if (state.gravitySources.length >= CONFIG.maxGravitySources) {
                showFeedback(`MAX SOURCES REACHED (${CONFIG.maxGravitySources})`);
                return;
            }

            if (isValidPlacement(pt.x, pt.y)) {
                const created = createGravitySourceAt(pt.x, pt.y, state.selectedType);
                state.gravitySources.push(created);
                state.selectedSource = created;
                state.pointer.valid = false;
                playPlaceSound();
            } else {
                showFeedback("INVALID PLACEMENT");
            }
        });

        window.addEventListener("mouseup", () => {
            state.draggedSource = null;
        });

        canvas.addEventListener("contextmenu", (event) => {
            event.preventDefault();
            const pt = getCanvasPoint(event);
            const existing = findGravitySourceAt(pt.x, pt.y);
            if (existing) {
                state.gravitySources = state.gravitySources.filter((src) => src !== existing);
                state.pointer.valid = isValidPlacement(pt.x, pt.y);
            }
        });

        window.addEventListener("keydown", (event) => {
            if (event.key === "r" || event.key === "R") {
                resetRound();
            } else if (event.key === "c" || event.key === "C") {
                state.gravitySources = [];
                updateHud();
            } else if (event.key === "Backspace" || event.key === "Delete") {
                if (state.selectedSource) {
                    state.gravitySources = state.gravitySources.filter((src) => src !== state.selectedSource);
                    state.selectedSource = null;
                } else {
                    state.gravitySources.pop();
                }
                updateHud();
            } else if (event.key === "1") {
                state.selectedType = "attract";
            } else if (event.key === "2") {
                state.selectedType = "repel";
            } else if (event.key === "ArrowUp" || event.key === "+") {
                state.gravityScale = Math.min(3.0, +(state.gravityScale + 0.25).toFixed(2));
            } else if (event.key === "ArrowDown" || event.key === "-") {
                state.gravityScale = Math.max(0.25, +(state.gravityScale - 0.25).toFixed(2));
            }
        });

        if (state.hudElements.soundBtn) {
            state.hudElements.soundBtn.addEventListener("click", () => {
                state.audio.enabled = !state.audio.enabled;
                if (state.audio.masterGain && state.audio.ctx) {
                    state.audio.masterGain.gain.setValueAtTime(
                        state.audio.enabled ? 0.25 : 0,
                        state.audio.ctx.currentTime
                    );
                }
                if (state.audio.enabled) {
                    ensureAudio();
                    playButtonSound();
                }
                updateHud();
            });
        }

        if (state.hudElements.pauseBtn) {
            state.hudElements.pauseBtn.addEventListener("click", () => {
                playButtonSound();
                if (state.hud.mode === "playing") {
                    showOverlay("paused", "SYSTEM PAUSED", "GAME PAUSED", "Take a moment to plan your gravity field.", "RESUME", true);
                } else if (state.hud.mode === "paused") {
                    hideOverlay();
                }
            });
        }

        if (state.hudElements.restartBtn) {
            state.hudElements.restartBtn.addEventListener("click", () => {
                playButtonSound();
                resetRound();
            });
        }

        if (state.hudElements.overlayPrimaryBtn) {
            state.hudElements.overlayPrimaryBtn.addEventListener("click", () => {
                playButtonSound();
                const mode = state.hud.mode;
                if (mode === "start" || mode === "paused") {
                    hideOverlay();
                } else if (mode === "level1_victory" && state.session.level2Unlocked) {
                    state.hud.level = 2;
                    state.hud.levelComplete = false;
                    state.hud.score = 0;
                    state.hud.hits = 0;
                    state.hud.missed = 0;
                    state.hud.timeRemaining = 60;
                    state.obstacles = createLevel2Obstacles(state.arena);
                    state.hazards = createLevel2Hazards(state.arena);
                    state.dangerZones = createLevel2DangerZones(state.arena);
                    state.targetZones = createLevel2Targets(state.arena);
                    state.energyParticle = createEnergyParticle(state.arena, 1.55);
                    state.extraParticles = [createEnergyParticle(state.arena, 1.35)];
                    state.extraParticles[0].vy *= -1;
                    hideOverlay();
                } else {
                    resetRound();
                }
            });
        }

        if (state.hudElements.overlaySecondaryBtn) {
            state.hudElements.overlaySecondaryBtn.addEventListener("click", () => {
                playButtonSound();
                resetRound();
            });
        }
    }

    /**
     * Main render loop.
     * @param {number} time
     */
    function render(time) {
        const dtSeconds = state.lastTime ? Math.min(0.05, (time - state.lastTime) / 1000) : 0;
        state.lastTime = time;

        if (!state.hud.paused) {
            updateParticles(dtSeconds);
            updateObstacles(dtSeconds);
            updateHazards(dtSeconds);
            updateEnergyParticle(dtSeconds);
            updateCollisionEffects(dtSeconds);
            state.hud.timeRemaining = Math.max(0, state.hud.timeRemaining - dtSeconds);
            if (state.hud.timeRemaining <= 0) {
                triggerGameOver("Time expired");
            } else if (state.hud.missed >= 5) {
                triggerGameOver("Too many particles lost");
            }
        }
        if (state.feedback.timer > 0) {
            state.feedback.timer = Math.max(0, state.feedback.timer - dtSeconds);
        }
        if (!state.hud.paused) {
            updateHud();
        }

        const {
            ctx,
            width,
            height,
            stars,
            particles,
            arena,
            gravitySources,
            targetZones,
            energyParticle
        } = state;

        drawSpaceBackdrop(ctx, width, height);
        drawStars(ctx, stars, time);
        drawParticles(ctx, particles);
        drawArenaBounds(ctx, arena, time);
        drawGravityWell(ctx, arena.centerX, arena.centerY, time);
        drawTargetZones(ctx, targetZones, time);
        drawDangerZones(ctx, state.dangerZones, time);
        drawObstacles(ctx, state.obstacles);
        drawHazards(ctx, state.hazards);
        drawGravitySources(ctx, gravitySources, time);
        drawCollisionEffects(ctx, state.collisionEffects);
        drawPlacementIndicator(ctx, state.pointer);
        drawEnergyParticle(ctx, energyParticle);
        for (const extra of state.extraParticles) {
            drawEnergyParticle(ctx, extra);
        }
        drawFeedback(ctx, arena);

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

        state.hudElements.level = document.getElementById("hud-level");
        state.hudElements.score = document.getElementById("hud-score");
        state.hudElements.time = document.getElementById("hud-time");
        state.hudElements.sources = document.getElementById("hud-sources");
        state.hudElements.soundBtn = document.getElementById("btn-sound");
        state.hudElements.pauseBtn = document.getElementById("btn-pause");
        state.hudElements.restartBtn = document.getElementById("btn-restart");
        state.hudElements.tutorialTitle = document.getElementById("tutorial-title");
        state.hudElements.tutorialText = document.getElementById("tutorial-text");
        state.hudElements.overlay = document.getElementById("game-overlay");
        state.hudElements.overlayBadge = document.getElementById("overlay-badge");
        state.hudElements.overlayTitle = document.getElementById("overlay-title");
        state.hudElements.overlayStats = document.getElementById("overlay-stats");
        state.hudElements.overlayPrimaryBtn = document.getElementById("btn-overlay-primary");
        state.hudElements.overlaySecondaryBtn = document.getElementById("btn-overlay-secondary");

        resizeCanvas();
        bindControls();
        updateHud();
        window.addEventListener("resize", resizeCanvas);
        state.animationId = window.requestAnimationFrame(render);
    }

    window.addEventListener("DOMContentLoaded", initGame);
})();
