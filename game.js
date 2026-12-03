(() => {
  const canvas = document.getElementById("gameCanvas");
  const ctx = canvas.getContext("2d");

  const W = canvas.width;
  const H = canvas.height;
  const CX = W / 2;

  // Physics constants tuned for responsive, approachable control
  const MAX_TILT = 0.24; // ~13.75 deg
  const TILT_RATE = 9.5;
  const GRAVITY_ACCEL = 1280; // px/s^2 * sin(theta)
  const ROLL_DRAG = 0.42;
  const CAPSULE_RADIUS = 13;
  const SAFE_EXIT_MAX_SPEED = 245;
  const EXIT_CAPTURE_RADIUS = 25;
  const START_OFFSET = 48;
  const EXIT_OFFSET = 44;

  // DOM refs
  const phaseStripEl = document.getElementById("phaseStrip");
  const phaseBannerEl = document.getElementById("phaseBanner");
  const phaseBadgeEl = document.getElementById("phaseBadge");
  const phaseTitleEl = document.getElementById("phaseTitle");
  const phaseChallengeEl = document.getElementById("phaseChallenge");
  const dockPromptEl = document.getElementById("dockPrompt");
  const modalOverlayEl = document.getElementById("modalOverlay");
  const modalCardEl = document.getElementById("modalCard");
  const modalKickerEl = document.getElementById("modalKicker");
  const modalTitleEl = document.getElementById("modalTitle");
  const modalBodyEl = document.getElementById("modalBody");
  const modalStatsEl = document.getElementById("modalStats");
  const modalPrimaryBtn = document.getElementById("modalPrimaryBtn");
  const modalSecondaryBtn = document.getElementById("modalSecondaryBtn");
  const restartBtn = document.getElementById("restartBtn");
  const muteBtn = document.getElementById("muteBtn");
  const muteIcon = document.getElementById("muteIcon");
  const btnLeft = document.getElementById("btnLeft");
  const btnRight = document.getElementById("btnRight");
  const btnRelease = document.getElementById("btnRelease");

  const sound = new SoundEngine();

  // Deterministic starfield for the observatory dome sky
  const stars = Array.from({ length: 110 }, (_, i) => {
    const seed1 = Math.sin(i * 127.1 + 311.7) * 43758.5453;
    const seed2 = Math.sin(i * 269.5 + 183.3) * 43758.5453;
    const seed3 = Math.sin(i * 419.2 + 74.1) * 43758.5453;
    return {
      x: (seed1 - Math.floor(seed1)) * W,
      y: (seed2 - Math.floor(seed2)) * (H * 0.72),
      r: 0.7 + (seed3 - Math.floor(seed3)) * 1.5,
      twinkleOffset: (seed1 - Math.floor(seed1)) * Math.PI * 2,
    };
  });

  // Load cleared phases
  let clearedSet = new Set();
  try {
    const saved = JSON.parse(localStorage.getItem("penumbra_switchback_cleared") || "[]");
    if (Array.isArray(saved)) clearedSet = new Set(saved);
  } catch {
    clearedSet = new Set();
  }

  function saveCleared() {
    try {
      localStorage.setItem("penumbra_switchback_cleared", JSON.stringify([...clearedSet]));
    } catch {
      // Ignore storage errors
    }
  }

  // Input state
  const keys = {
    left: false,
    right: false,
  };
  const pointerTilt = {
    left: false,
    right: false,
  };

  // Game state
  let currentPhaseIdx = 0;
  let state = "ready"; // ready | playing | transferring | failed | phase_clear | victory
  let worldTime = 0;
  let phaseRunTime = 0;
  let activeRailIdx = 0;
  let railTheta = 0;
  let capsuleS = 0;
  let capsuleV = 0;
  let capsuleSpin = 0;
  let trail = [];
  let particles = [];
  let failAnim = null;
  let transferAnim = null;
  let landingGrace = 0;
  let failReason = "";

  function getRailYPositions(count) {
    if (count === 1) return [325];
    if (count === 2) return [225, 425];
    if (count === 3) return [175, 325, 475];
    return [145, 255, 365, 475];
  }

  function getRailGeometry(phase, railIdx) {
    const rail = phase.rails[railIdx];
    const ys = getRailYPositions(phase.rails.length);
    const halfLen = rail.length / 2;
    const startS = -rail.dir * (halfLen - START_OFFSET);
    const exitS = rail.dir * (halfLen - EXIT_OFFSET);
    return {
      ...rail,
      cx: CX,
      cy: ys[railIdx],
      halfLen,
      startS,
      exitS,
    };
  }

  function railLocalToWorld(geom, theta, s, normalOffset = 0) {
    const cos = Math.cos(theta);
    const sin = Math.sin(theta);
    return {
      x: geom.cx + s * cos - normalOffset * sin,
      y: geom.cy + s * sin + normalOffset * cos,
    };
  }

  function getNodeState(node, t) {
    const p = node.period;
    const cycle = (((t + node.offset) % p) + p) % p;
    const active = cycle < node.activeDuration;
    const warnWindow = 0.58;
    const warning = !active && cycle >= p - warnWindow;
    const warnProgress = warning ? (cycle - (p - warnWindow)) / warnWindow : 0;
    const chargeProgress = active ? 1 : cycle / p;
    return { active, warning, warnProgress, chargeProgress };
  }

  function getPenumbraS(penumbra, halfLen, t) {
    const omega = (Math.PI * 2) / penumbra.period;
    return Math.sin((t + penumbra.offset) * omega) * (penumbra.rangeRatio * halfLen);
  }

  function renderPhaseStrip() {
    phaseStripEl.innerHTML = "";
    PHASES.forEach((p, idx) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "phase-pill";
      if (idx === currentPhaseIdx) btn.classList.add("active");
      if (clearedSet.has(p.id)) btn.classList.add("cleared");
      btn.textContent = String(p.id);
      btn.title = `Phase ${p.id}: ${p.name}`;
      btn.addEventListener("click", () => {
        loadPhase(idx);
      });
      phaseStripEl.appendChild(btn);
    });
  }

  function hideModal() {
    modalOverlayEl.classList.add("hidden");
    modalCardEl.classList.remove("fail", "victory");
  }

  function showModal({ mode, kicker, title, body, stats, primaryLabel, secondaryLabel }) {
    modalCardEl.classList.remove("fail", "victory");
    if (mode === "fail") modalCardEl.classList.add("fail");
    if (mode === "victory") modalCardEl.classList.add("victory");

    modalKickerEl.textContent = kicker;
    modalTitleEl.textContent = title;
    modalBodyEl.textContent = body;

    modalStatsEl.innerHTML = "";
    if (stats && stats.length) {
      stats.forEach((s) => {
        const div = document.createElement("div");
        div.className = "modal-stat-pill";
        div.textContent = s;
        modalStatsEl.appendChild(div);
      });
    }

    modalPrimaryBtn.textContent = primaryLabel;
    if (secondaryLabel) {
      modalSecondaryBtn.textContent = secondaryLabel;
      modalSecondaryBtn.style.display = "";
    } else {
      modalSecondaryBtn.style.display = "none";
    }
    modalOverlayEl.classList.remove("hidden");
  }

  function loadPhase(idx) {
    currentPhaseIdx = Math.max(0, Math.min(PHASES.length - 1, idx));
    const phase = PHASES[currentPhaseIdx];
    const firstRail = getRailGeometry(phase, 0);

    state = "ready";
    activeRailIdx = 0;
    railTheta = 0;
    capsuleS = firstRail.startS;
    capsuleV = 0;
    capsuleSpin = 0;
    phaseRunTime = 0;
    trail = [];
    particles = [];
    failAnim = null;
    transferAnim = null;
    landingGrace = 0;
    failReason = "";

    phaseBadgeEl.textContent = `PHASE ${phase.id} / ${PHASES.length}`;
    phaseTitleEl.textContent = phase.name;
    phaseChallengeEl.textContent = phase.tip;
    phaseBannerEl.classList.remove("compact");
    dockPromptEl.classList.remove("hidden");

    hideModal();
    renderPhaseStrip();
  }

  function releaseCapsule() {
    if (state !== "ready") return;
    state = "playing";
    dockPromptEl.classList.add("hidden");
    phaseBannerEl.classList.add("compact");
    sound.release();
  }

  function spawnParticles(x, y, color, count = 18, speed = 150) {
    for (let i = 0; i < count; i++) {
      const ang = (Math.PI * 2 * i) / count + Math.random() * 0.4;
      const spd = speed * (0.45 + Math.random() * 0.75);
      particles.push({
        x,
        y,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 20,
        life: 0.45 + Math.random() * 0.35,
        maxLife: 0.8,
        r: 2 + Math.random() * 2.5,
        color,
      });
    }
  }

  function triggerFail(reason, kind) {
    if (state === "failed" || state === "phase_clear" || state === "victory") return;
    state = "failed";
    failReason = reason;

    const phase = PHASES[currentPhaseIdx];
    const geom = getRailGeometry(phase, activeRailIdx);
    const pos = railLocalToWorld(geom, railTheta, capsuleS, -CAPSULE_RADIUS);

    if (kind === "zap") {
      sound.zap();
      spawnParticles(pos.x, pos.y, "#57e0ff", 24, 210);
      spawnParticles(pos.x, pos.y, "#ffd166", 14, 160);
    } else if (kind === "penumbra") {
      sound.penumbraDrain();
      spawnParticles(pos.x, pos.y, "#ff9c42", 20, 140);
    } else {
      sound.fall();
      spawnParticles(pos.x, pos.y, "#f2cf88", 12, 110);
    }

    failAnim = {
      x: pos.x,
      y: pos.y,
      vx: kind === "fall" ? capsuleV * Math.cos(railTheta) * 0.65 : 0,
      vy: kind === "fall" ? capsuleV * Math.sin(railTheta) * 0.65 + 40 : 0,
      kind,
      timer: 0,
      modalShown: false,
    };
  }

  function completePhase() {
    const phase = PHASES[currentPhaseIdx];
    clearedSet.add(phase.id);
    saveCleared();
    renderPhaseStrip();

    const timeStr = `${phaseRunTime.toFixed(1)}s`;
    if (currentPhaseIdx === PHASES.length - 1) {
      state = "victory";
      sound.victory();
      showModal({
        mode: "victory",
        kicker: "OBSERVATORY RUN COMPLETE",
        title: "All 10 Phases Cleared!",
        body: phase.clearMessage,
        stats: [`Phase 10: ${timeStr}`, `${clearedSet.size} / 10 Phases Cleared`],
        primaryLabel: "Play From Phase 1 (Space)",
        secondaryLabel: "Replay Phase 10 (R)",
      });
    } else {
      state = "phase_clear";
      sound.phaseClear();
      showModal({
        mode: "clear",
        kicker: `PHASE ${phase.id} CLEARED`,
        title: phase.name,
        body: phase.clearMessage,
        stats: [`Clear Time: ${timeStr}`, `Next: ${PHASES[currentPhaseIdx + 1].name}`],
        primaryLabel: "Next Phase (Space)",
        secondaryLabel: "Replay (R)",
      });
    }
  }

  function update(dt) {
    worldTime += dt;

    // Update particles
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vy += 260 * dt;
      p.life -= dt;
      if (p.life <= 0) particles.splice(i, 1);
    }

    const phase = PHASES[currentPhaseIdx];

    if (state === "ready") {
      // Gently allow subtle preview or keep level until released
      railTheta += (0 - railTheta) * Math.min(1, dt * 8);
      return;
    }

    if (state === "playing") {
      phaseRunTime += dt;
      if (landingGrace > 0) landingGrace = Math.max(0, landingGrace - dt);

      const geom = getRailGeometry(phase, activeRailIdx);
      const tiltDir =
        (keys.right || pointerTilt.right ? 1 : 0) - (keys.left || pointerTilt.left ? 1 : 0);
      const targetTheta = tiltDir * MAX_TILT;
      railTheta += (targetTheta - railTheta) * Math.min(1, dt * TILT_RATE);

      const accel = GRAVITY_ACCEL * Math.sin(railTheta) - ROLL_DRAG * capsuleV;
      capsuleV += accel * dt;
      capsuleS += capsuleV * dt;
      capsuleSpin += (capsuleV * dt) / CAPSULE_RADIUS;

      const pos = railLocalToWorld(geom, railTheta, capsuleS, -CAPSULE_RADIUS);
      trail.push({ x: pos.x, y: pos.y, alpha: 0.7 });
      if (trail.length > 24) trail.shift();
      for (const tr of trail) tr.alpha *= 0.92;

      // Check exit capture
      if (Math.abs(capsuleS - geom.exitS) <= EXIT_CAPTURE_RADIUS) {
        if (Math.abs(capsuleV) <= SAFE_EXIT_MAX_SPEED) {
          spawnParticles(pos.x, pos.y, "#4de6a8", 16, 130);
          if (activeRailIdx === phase.rails.length - 1) {
            completePhase();
            return;
          } else {
            sound.exitTransfer();
            const nextGeom = getRailGeometry(phase, activeRailIdx + 1);
            const fromPos = railLocalToWorld(geom, railTheta, geom.exitS, -CAPSULE_RADIUS);
            const toPos = railLocalToWorld(nextGeom, 0, nextGeom.startS, -CAPSULE_RADIUS);
            state = "transferring";
            transferAnim = {
              fromX: fromPos.x,
              fromY: fromPos.y,
              toX: toPos.x,
              toY: toPos.y,
              entryV: capsuleV,
              t: 0,
              duration: 0.52,
            };
            trail = [];
            return;
          }
        }
      }

      // Check balcony edge fall
      if (Math.abs(capsuleS) > geom.halfLen + 6) {
        const overshot = Math.sign(capsuleS) === geom.dir && Math.abs(capsuleV) > SAFE_EXIT_MAX_SPEED;
        triggerFail(
          overshot
            ? "Entered the exit too fast and overshot the balcony edge. Counter-tilt earlier to brake."
            : "The survey capsule slipped off the open edge of the balcony.",
          "fall"
        );
        return;
      }

      // Check charge nodes
      if (landingGrace <= 0) {
        for (const node of geom.nodes) {
          const ns = getNodeState(node, worldTime);
          if (ns.active) {
            const nodeS = node.posRatio * geom.halfLen;
            if (Math.abs(capsuleS - nodeS) < 22) {
              triggerFail(
                `Short-circuited on a glowing ${node.charge === "+" ? "positive (+)" : "negative (−)"} charge node.`,
                "zap"
              );
              return;
            }
          }
        }

        // Check moving penumbra
        if (geom.penumbra) {
          const pS = getPenumbraS(geom.penumbra, geom.halfLen, worldTime);
          const dangerHalf = geom.penumbra.width * 0.5 - 10;
          if (Math.abs(capsuleS - pS) < dangerHalf) {
            triggerFail("Caught by the moving solar penumbra.", "penumbra");
            return;
          }
        }
      }
      return;
    }

    if (state === "transferring" && transferAnim) {
      phaseRunTime += dt;
      railTheta += (0 - railTheta) * Math.min(1, dt * 10);
      transferAnim.t += dt / transferAnim.duration;

      if (transferAnim.t >= 1) {
        activeRailIdx += 1;
        const nextGeom = getRailGeometry(phase, activeRailIdx);
        capsuleS = nextGeom.startS;
        // Carry damped residual momentum onto the return balcony
        capsuleV = Math.max(-130, Math.min(130, transferAnim.entryV * 0.36));
        railTheta = 0;
        landingGrace = 0.22;
        transferAnim = null;
        state = "playing";
        sound.land();
      }
      return;
    }

    if (state === "failed" && failAnim) {
      failAnim.timer += dt;
      if (failAnim.kind === "fall") {
        failAnim.vy += 680 * dt;
        failAnim.x += failAnim.vx * dt;
        failAnim.y += failAnim.vy * dt;
      }
      if (!failAnim.modalShown && failAnim.timer >= 0.65) {
        failAnim.modalShown = true;
        showModal({
          mode: "fail",
          kicker: "RUN INTERRUPTED",
          title: `Phase ${phase.id}: ${phase.name}`,
          body: failReason,
          stats: [`Balcony ${activeRailIdx + 1} / ${phase.rails.length}`],
          primaryLabel: "Retry Phase (Space / R)",
          secondaryLabel: null,
        });
      }
    }
  }

  // Drawing helpers
  function drawObservatoryBackdrop() {
    // Sky dome gradient
    const skyGrad = ctx.createRadialGradient(CX, H * 0.15, 40, CX, H * 0.45, W * 0.72);
    skyGrad.addColorStop(0, "#182748");
    skyGrad.addColorStop(0.55, "#0b1222");
    skyGrad.addColorStop(1, "#050912");
    ctx.fillStyle = skyGrad;
    ctx.fillRect(0, 0, W, H);

    // Twinkling stars
    for (const st of stars) {
      const tw = 0.45 + 0.55 * Math.sin(worldTime * 1.4 + st.twinkleOffset);
      ctx.fillStyle = `rgba(220, 234, 255, ${(tw * 0.65).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(st.x, st.y, st.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Distant eclipsed sun emblem in upper sky
    const sunX = CX;
    const sunY = 98;
    const corona = ctx.createRadialGradient(sunX, sunY, 16, sunX, sunY, 92);
    corona.addColorStop(0, "rgba(255, 198, 108, 0.25)");
    corona.addColorStop(0.5, "rgba(255, 145, 65, 0.08)");
    corona.addColorStop(1, "rgba(255, 145, 65, 0)");
    ctx.fillStyle = corona;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 92, 0, Math.PI * 2);
    ctx.fill();

    // Solar rim & dark moon disc
    ctx.strokeStyle = "rgba(255, 206, 120, 0.45)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(sunX, sunY, 24, 0, Math.PI * 2);
    ctx.stroke();

    ctx.fillStyle = "#080d19";
    ctx.beginPath();
    ctx.arc(sunX, sunY, 22, 0, Math.PI * 2);
    ctx.fill();

    // Observatory dome architectural ribs
    ctx.save();
    ctx.strokeStyle = "rgba(214, 175, 102, 0.12)";
    ctx.lineWidth = 2;
    for (let i = -2; i <= 2; i++) {
      ctx.beginPath();
      ctx.ellipse(CX + i * 28, H * 0.94, 490 - Math.abs(i) * 55, 595, 0, Math.PI, Math.PI * 2);
      ctx.stroke();
    }
    // Horizontal balcony catwalk silhouette lines
    ctx.strokeStyle = "rgba(154, 167, 192, 0.08)";
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(CX, H * 0.96, 560, Math.PI * 1.08, Math.PI * 1.92);
    ctx.stroke();
    ctx.restore();
  }

  function drawSwitchbackGuides(phase) {
    for (let i = 0; i < phase.rails.length - 1; i++) {
      const g1 = getRailGeometry(phase, i);
      const g2 = getRailGeometry(phase, i + 1);
      const t1 = i === activeRailIdx ? railTheta : 0;
      const p1 = railLocalToWorld(g1, t1, g1.exitS, 0);
      const p2 = railLocalToWorld(g2, 0, g2.startS, 0);

      ctx.save();
      ctx.setLineDash([6, 6]);
      ctx.strokeStyle = i < activeRailIdx ? "rgba(77, 230, 168, 0.38)" : "rgba(214, 175, 102, 0.24)";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(p1.x, p1.y + 8);
      const bendX = p1.x + g1.dir * 38;
      const midY = (p1.y + p2.y) / 2;
      ctx.bezierCurveTo(bendX, p1.y + 30, bendX, p2.y - 30, p2.x, p2.y - 12);
      ctx.stroke();
      ctx.restore();
    }
  }

  function drawPenumbra(geom, theta, isActive) {
    if (!geom.penumbra) return;
    const pS = getPenumbraS(geom.penumbra, geom.halfLen, worldTime);
    const center = railLocalToWorld(geom, theta, pS, 0);
    const halfW = geom.penumbra.width / 2;

    ctx.save();
    ctx.translate(center.x, center.y);
    ctx.rotate(theta);

    // Tall eclipse shadow column across this balcony
    const colGrad = ctx.createLinearGradient(-halfW, 0, halfW, 0);
    colGrad.addColorStop(0, "rgba(255, 156, 66, 0)");
    colGrad.addColorStop(0.14, isActive ? "rgba(255, 145, 58, 0.25)" : "rgba(255, 145, 58, 0.1)");
    colGrad.addColorStop(0.28, isActive ? "rgba(5, 8, 18, 0.9)" : "rgba(5, 8, 18, 0.65)");
    colGrad.addColorStop(0.72, isActive ? "rgba(5, 8, 18, 0.9)" : "rgba(5, 8, 18, 0.65)");
    colGrad.addColorStop(0.86, isActive ? "rgba(255, 145, 58, 0.25)" : "rgba(255, 145, 58, 0.1)");
    colGrad.addColorStop(1, "rgba(255, 156, 66, 0)");

    ctx.fillStyle = colGrad;
    ctx.fillRect(-halfW, -52, geom.penumbra.width, 82);

    // Sharp warning strip right on the rail surface
    const dangerHalf = halfW - 10;
    ctx.fillStyle = isActive ? "rgba(255, 118, 56, 0.36)" : "rgba(255, 118, 56, 0.16)";
    ctx.fillRect(-dangerHalf, -4, dangerHalf * 2, 10);

    // Penumbra label above band
    ctx.fillStyle = isActive ? "rgba(255, 184, 110, 0.85)" : "rgba(255, 184, 110, 0.4)";
    ctx.font = "600 10px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText("PENUMBRA", 0, -40);

    ctx.restore();
  }

  function drawChargeNodes(geom, theta, isActive) {
    for (const node of geom.nodes) {
      const nodeS = node.posRatio * geom.halfLen;
      const pos = railLocalToWorld(geom, theta, nodeS, -8);
      const ns = getNodeState(node, worldTime);
      const isPos = node.charge === "+";
      const baseColor = isPos ? "#ff9b47" : "#57e0ff";
      const glowColor = isPos ? "rgba(255, 130, 56, 0.45)" : "rgba(87, 224, 255, 0.45)";

      ctx.save();
      ctx.translate(pos.x, pos.y);

      if (ns.active) {
        // Active glowing danger aura
        const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, 32);
        grad.addColorStop(0, isPos ? "rgba(255, 220, 140, 0.95)" : "rgba(180, 245, 255, 0.95)");
        grad.addColorStop(0.45, glowColor);
        grad.addColorStop(1, "rgba(0, 0, 0, 0)");
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(0, 0, 32, 0, Math.PI * 2);
        ctx.fill();

        // Electric sparks ring
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = 2.2;
        ctx.beginPath();
        for (let a = 0; a < 8; a++) {
          const ang = (a / 8) * Math.PI * 2 + worldTime * 6;
          const r1 = 17;
          const r2 = 24 + Math.sin(worldTime * 22 + a * 3) * 3;
          ctx.moveTo(Math.cos(ang) * r1, Math.sin(ang) * r1);
          ctx.lineTo(Math.cos(ang + 0.14) * r2, Math.sin(ang + 0.14) * r2);
        }
        ctx.stroke();
      } else if (ns.warning) {
        // Pre-pulse telegraph ring
        ctx.strokeStyle = baseColor;
        ctx.globalAlpha = 0.45 + 0.5 * ns.warnProgress;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 26 - ns.warnProgress * 7, 0, Math.PI * 2);
        ctx.stroke();
        ctx.globalAlpha = 1;
      }

      // Node core housing
      ctx.fillStyle = ns.active ? baseColor : isActive ? "#131d33" : "#0e1628";
      ctx.strokeStyle = baseColor;
      ctx.lineWidth = ns.active ? 2.5 : 1.5;
      ctx.globalAlpha = isActive ? 1 : 0.6;
      ctx.beginPath();
      ctx.arc(0, 0, 14, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();

      // Charge progress arc when dormant
      if (!ns.active) {
        ctx.strokeStyle = baseColor;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(0, 0, 18, -Math.PI / 2, -Math.PI / 2 + ns.chargeProgress * Math.PI * 2);
        ctx.stroke();
      }

      // + or - glyph
      ctx.fillStyle = ns.active ? "#09101e" : baseColor;
      ctx.font = "800 16px Inter, sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(node.charge === "+" ? "+" : "−", 0, 1);

      ctx.restore();
    }
  }

  function drawRail(phase, railIdx) {
    const geom = getRailGeometry(phase, railIdx);
    const isActive = railIdx === activeRailIdx && (state === "ready" || state === "playing");
    const isCompleted = railIdx < activeRailIdx;
    const theta = railIdx === activeRailIdx ? railTheta : 0;

    // Draw moving penumbra behind/around rail
    drawPenumbra(geom, theta, isActive || railIdx === activeRailIdx);

    ctx.save();
    ctx.translate(geom.cx, geom.cy);
    ctx.rotate(theta);

    // Center pivot pedestal
    ctx.fillStyle = isActive ? "rgba(214, 175, 102, 0.38)" : "rgba(154, 167, 192, 0.18)";
    ctx.beginPath();
    ctx.moveTo(-14, 18);
    ctx.lineTo(14, 18);
    ctx.lineTo(0, 4);
    ctx.closePath();
    ctx.fill();

    // Main observatory balcony beam
    const beamGrad = ctx.createLinearGradient(0, -6, 0, 10);
    if (isActive) {
      beamGrad.addColorStop(0, "#f2cf88");
      beamGrad.addColorStop(0.5, "#b38945");
      beamGrad.addColorStop(1, "#6b5026");
    } else if (isCompleted) {
      beamGrad.addColorStop(0, "#59b597");
      beamGrad.addColorStop(1, "#2a5448");
    } else {
      beamGrad.addColorStop(0, "#5b6984");
      beamGrad.addColorStop(1, "#2a3347");
    }

    ctx.fillStyle = beamGrad;
    ctx.beginPath();
    ctx.roundRect(-geom.halfLen, -5, geom.length, 13, 4);
    ctx.fill();

    // Subtle distance tick marks along the rail
    ctx.strokeStyle = isActive ? "rgba(10, 15, 28, 0.45)" : "rgba(10, 15, 28, 0.3)";
    ctx.lineWidth = 1.5;
    for (let s = -geom.halfLen + 40; s <= geom.halfLen - 40; s += 40) {
      ctx.beginPath();
      ctx.moveTo(s, -5);
      ctx.lineTo(s, 0);
      ctx.stroke();
    }

    // Open-edge danger markers at both ends
    for (const endSign of [-1, 1]) {
      const ex = endSign * geom.halfLen;
      ctx.fillStyle = "rgba(255, 93, 108, 0.7)";
      ctx.fillRect(ex - (endSign > 0 ? 5 : 0), -7, 5, 17);
    }

    // Start cradle & direction chevrons
    ctx.fillStyle = isActive ? "rgba(87, 224, 255, 0.2)" : "rgba(154, 167, 192, 0.12)";
    ctx.strokeStyle = isActive ? "rgba(87, 224, 255, 0.6)" : "rgba(154, 167, 192, 0.25)";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.roundRect(geom.startS - 20, -10, 40, 7, 3);
    ctx.fill();
    ctx.stroke();

    // Direction arrows along the rail center
    ctx.fillStyle = isActive ? "rgba(242, 207, 136, 0.45)" : "rgba(154, 167, 192, 0.22)";
    ctx.font = "700 13px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(geom.dir > 0 ? "→   →   →" : "←   ←   ←", 0, 26);

    // Glowing Exit Gate
    const speedUnsafe =
      isActive && state === "playing" && Math.abs(capsuleV) > SAFE_EXIT_MAX_SPEED && Math.abs(capsuleS - geom.exitS) < 230;
    const exitColor = isCompleted ? "#4de6a8" : speedUnsafe ? "#ffae42" : "#4de6a8";
    const exitGlow = ctx.createRadialGradient(geom.exitS, -16, 4, geom.exitS, -16, 36);
    exitGlow.addColorStop(0, speedUnsafe ? "rgba(255, 174, 66, 0.55)" : "rgba(77, 230, 168, 0.55)");
    exitGlow.addColorStop(1, "rgba(77, 230, 168, 0)");
    ctx.fillStyle = exitGlow;
    ctx.beginPath();
    ctx.arc(geom.exitS, -16, 36, 0, Math.PI * 2);
    ctx.fill();

    // Exit arch ring
    ctx.strokeStyle = exitColor;
    ctx.lineWidth = isActive ? 3 : 2;
    ctx.beginPath();
    ctx.arc(geom.exitS, -15, 18, Math.PI * 0.9, Math.PI * 2.1);
    ctx.stroke();

    // Exit pad
    ctx.fillStyle = exitColor;
    ctx.beginPath();
    ctx.roundRect(geom.exitS - 22, -8, 44, 6, 3);
    ctx.fill();

    ctx.fillStyle = speedUnsafe ? "#ffd085" : "rgba(200, 255, 235, 0.85)";
    ctx.font = "700 10px Inter, sans-serif";
    ctx.textAlign = "center";
    ctx.fillText(speedUnsafe ? "BRAKE!" : "EXIT", geom.exitS, -38);

    ctx.restore();

    // Draw charge nodes in world space aligned to rail
    drawChargeNodes(geom, theta, isActive || railIdx === activeRailIdx);
  }

  function drawCapsule(x, y, spin, docked) {
    ctx.save();
    ctx.translate(x, y);

    // Outer ambient glow
    const glow = ctx.createRadialGradient(0, 0, 4, 0, 0, 28);
    glow.addColorStop(0, "rgba(87, 224, 255, 0.35)");
    glow.addColorStop(1, "rgba(87, 224, 255, 0)");
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(0, 0, 28, 0, Math.PI * 2);
    ctx.fill();

    // Dock clamp arms when ready
    if (docked) {
      ctx.strokeStyle = "#57e0ff";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(0, 0, CAPSULE_RADIUS + 5, -Math.PI * 0.85, -Math.PI * 0.15);
      ctx.stroke();
    }

    // Brass survey capsule shell
    const shellGrad = ctx.createRadialGradient(-4, -4, 2, 0, 0, CAPSULE_RADIUS);
    shellGrad.addColorStop(0, "#fff2cf");
    shellGrad.addColorStop(0.55, "#d6af66");
    shellGrad.addColorStop(1, "#6e5122");
    ctx.fillStyle = shellGrad;
    ctx.beginPath();
    ctx.arc(0, 0, CAPSULE_RADIUS, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#f9e3ac";
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Rotating internal gyroscope ring
    ctx.save();
    ctx.rotate(spin);
    ctx.strokeStyle = "#18243d";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-CAPSULE_RADIUS + 3, 0);
    ctx.lineTo(CAPSULE_RADIUS - 3, 0);
    ctx.stroke();

    ctx.fillStyle = "#57e0ff";
    ctx.beginPath();
    ctx.arc(0, 0, 4.2, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();

    ctx.restore();
  }

  function drawInclinometerHUD(phase) {
    // Upper-left Brass Inclinometer Dial
    const cx = 86;
    const cy = 78;
    const r = 44;

    ctx.save();
    ctx.fillStyle = "rgba(10, 16, 30, 0.82)";
    ctx.strokeStyle = "rgba(214, 175, 102, 0.45)";
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Degree arc ticks (-14 to +14 deg mapped visibly to +-65 deg on dial)
    const visualScale = 3.2;
    ctx.strokeStyle = "rgba(242, 207, 136, 0.45)";
    ctx.lineWidth = 1.4;
    for (let deg = -14; deg <= 14; deg += 7) {
      const rad = ((deg * visualScale) - 90) * (Math.PI / 180);
      ctx.beginPath();
      ctx.moveTo(cx + Math.cos(rad) * (r - 9), cy + Math.sin(rad) * (r - 9));
      ctx.lineTo(cx + Math.cos(rad) * (r - 3), cy + Math.sin(rad) * (r - 3));
      ctx.stroke();
    }

    // Needle
    const degVal = (railTheta * 180) / Math.PI;
    const needleRad = (degVal * visualScale - 90) * (Math.PI / 180);
    ctx.strokeStyle = "#57e0ff";
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(cx, cy);
    ctx.lineTo(cx + Math.cos(needleRad) * (r - 10), cy + Math.sin(needleRad) * (r - 10));
    ctx.stroke();

    ctx.fillStyle = "#f2cf88";
    ctx.beginPath();
    ctx.arc(cx, cy, 4, 0, Math.PI * 2);
    ctx.fill();

    // Readouts beside dial
    ctx.textAlign = "left";
    ctx.fillStyle = "#9aa7c0";
    ctx.font = "700 10px Inter, sans-serif";
    ctx.fillText("INCLINOMETER", cx + 56, cy - 22);

    ctx.fillStyle = "#e9eef8";
    ctx.font = "700 16px Inter, sans-serif";
    const signStr = Math.abs(degVal) < 0.2 ? "LEVEL 0.0°" : `${degVal > 0 ? "+" : ""}${degVal.toFixed(1)}°`;
    ctx.fillText(signStr, cx + 56, cy - 3);

    // Speed bar
    const speedRatio = Math.min(1, Math.abs(capsuleV) / 340);
    const safeRatio = SAFE_EXIT_MAX_SPEED / 340;
    const barX = cx + 56;
    const barY = cy + 12;
    const barW = 112;
    const barH = 7;

    ctx.fillStyle = "rgba(255, 255, 255, 0.1)";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW, barH, 3);
    ctx.fill();

    const overSafe = Math.abs(capsuleV) > SAFE_EXIT_MAX_SPEED;
    ctx.fillStyle = overSafe ? "#ffae42" : "#4de6a8";
    ctx.beginPath();
    ctx.roundRect(barX, barY, barW * speedRatio, barH, 3);
    ctx.fill();

    // Safe threshold notch
    ctx.strokeStyle = "#e9eef8";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(barX + barW * safeRatio, barY - 2);
    ctx.lineTo(barX + barW * safeRatio, barY + barH + 2);
    ctx.stroke();

    ctx.fillStyle = "#9aa7c0";
    ctx.font = "600 10px Inter, sans-serif";
    ctx.fillText(`SPEED ${Math.round(Math.abs(capsuleV))}  ·  SAFE ≤ ${SAFE_EXIT_MAX_SPEED}`, barX, barY + 20);

    // Upper-right telemetry pill
    const rx = W - 26;
    ctx.textAlign = "right";
    ctx.fillStyle = "#9aa7c0";
    ctx.font = "700 10px Inter, sans-serif";
    ctx.fillText("BALCONY", rx, 56);

    ctx.fillStyle = "#f2cf88";
    ctx.font = "700 16px Inter, sans-serif";
    ctx.fillText(`${Math.min(activeRailIdx + 1, phase.rails.length)} / ${phase.rails.length}`, rx, 75);

    ctx.fillStyle = "#9aa7c0";
    ctx.font = "600 11px Inter, sans-serif";
    ctx.fillText(`TIME ${phaseRunTime.toFixed(1)}s`, rx, 94);

    ctx.restore();
  }

  function render() {
    const phase = PHASES[currentPhaseIdx];
    drawObservatoryBackdrop();
    drawSwitchbackGuides(phase);

    for (let i = 0; i < phase.rails.length; i++) {
      drawRail(phase, i);
    }

    // Motion trail
    for (let i = 0; i < trail.length; i++) {
      const tr = trail[i];
      ctx.fillStyle = `rgba(87, 224, 255, ${(tr.alpha * 0.35).toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(tr.x, tr.y, 4 + (i / trail.length) * 5, 0, Math.PI * 2);
      ctx.fill();
    }

    // Capsule
    if (state === "transferring" && transferAnim) {
      const t = Math.min(1, transferAnim.t);
      const ease = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
      const x = transferAnim.fromX + (transferAnim.toX - transferAnim.fromX) * ease;
      const y = transferAnim.fromY + (transferAnim.toY - transferAnim.fromY) * ease;
      drawCapsule(x, y, capsuleSpin, false);
    } else if (state === "failed" && failAnim) {
      if (failAnim.kind === "fall") {
        drawCapsule(failAnim.x, failAnim.y, capsuleSpin, false);
      }
    } else {
      const geom = getRailGeometry(phase, activeRailIdx);
      const pos = railLocalToWorld(geom, railTheta, capsuleS, -CAPSULE_RADIUS);
      drawCapsule(pos.x, pos.y, capsuleSpin, state === "ready");
    }

    // Particles
    for (const p of particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;

    drawInclinometerHUD(phase);
  }

  // Event handlers
  function handlePrimaryModalAction() {
    if (state === "phase_clear") {
      loadPhase(currentPhaseIdx + 1);
    } else if (state === "victory") {
      loadPhase(0);
    } else if (state === "failed") {
      loadPhase(currentPhaseIdx);
    }
  }

  modalPrimaryBtn.addEventListener("click", handlePrimaryModalAction);
  modalSecondaryBtn.addEventListener("click", () => loadPhase(currentPhaseIdx));
  restartBtn.addEventListener("click", () => loadPhase(currentPhaseIdx));

  muteBtn.addEventListener("click", () => {
    const muted = sound.toggleMute();
    muteIcon.textContent = muted ? "🔇" : "🔊";
  });

  window.addEventListener("keydown", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      keys.left = true;
      btnLeft.classList.add("pressed");
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      keys.right = true;
      btnRight.classList.add("pressed");
    } else if (e.code === "Space") {
      e.preventDefault();
      if (state === "ready") {
        releaseCapsule();
      } else if (!modalOverlayEl.classList.contains("hidden")) {
        handlePrimaryModalAction();
      }
    } else if (e.code === "KeyR") {
      loadPhase(currentPhaseIdx);
    } else if (e.code === "KeyM") {
      const muted = sound.toggleMute();
      muteIcon.textContent = muted ? "🔇" : "🔊";
    }
  });

  window.addEventListener("keyup", (e) => {
    if (e.code === "ArrowLeft" || e.code === "KeyA") {
      keys.left = false;
      btnLeft.classList.remove("pressed");
    } else if (e.code === "ArrowRight" || e.code === "KeyD") {
      keys.right = false;
      btnRight.classList.remove("pressed");
    }
  });

  // Pointer controls
  function bindHoldButton(el, dirKey) {
    const onDown = (e) => {
      e.preventDefault();
      pointerTilt[dirKey] = true;
      el.classList.add("pressed");
    };
    const onUp = () => {
      pointerTilt[dirKey] = false;
      el.classList.remove("pressed");
    };
    el.addEventListener("pointerdown", onDown);
    el.addEventListener("pointerup", onUp);
    el.addEventListener("pointerleave", onUp);
    el.addEventListener("pointercancel", onUp);
  }
  bindHoldButton(btnLeft, "left");
  bindHoldButton(btnRight, "right");
  btnRelease.addEventListener("click", () => {
    if (state === "ready") releaseCapsule();
    else if (!modalOverlayEl.classList.contains("hidden")) handlePrimaryModalAction();
  });

  // Main loop
  let lastTs = performance.now();
  function frame(ts) {
    const dt = Math.min(0.05, Math.max(0.001, (ts - lastTs) / 1000));
    lastTs = ts;
    update(dt);
    render();
    requestAnimationFrame(frame);
  }

  // Expose minimal state getter for verification
  window.__PENUMBRA_DEBUG__ = {
    getState: () => ({
      phaseId: PHASES[currentPhaseIdx].id,
      phaseName: PHASES[currentPhaseIdx].name,
      state,
      activeRailIdx,
      capsuleS,
      capsuleV,
      railTheta,
      clearedCount: clearedSet.size,
    }),
    loadPhase,
  };

  loadPhase(0);
  requestAnimationFrame(frame);
})();
