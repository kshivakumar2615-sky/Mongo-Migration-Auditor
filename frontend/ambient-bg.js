/**
 * Schema Auditor — Data Migration in Motion (Interactive Ambient Background)
 * Normal state: Continuous streams of translucent data blocks migrating between
 * source and target schema structures.
 * Cursor interaction: Scatters blocks, bends streams, tilts & illuminates units,
 * ripples neighbors, then smoothly recovers back to migration trajectories.
 */
(() => {
  if (typeof window === "undefined" || typeof document === "undefined") return;

  const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const isTouchOrMobile = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;

  let root = document.getElementById("ambient-bg");
  if (!root) {
    root = document.createElement("div");
    root.id = "ambient-bg";
    root.setAttribute("aria-hidden", "true");
    document.body.prepend(root);
  }

  function syncTheme() {
    const explicit = document.documentElement.dataset.theme || document.body.dataset.ambientTheme;
    if (explicit === "light") {
      root.classList.add("ambient-light");
      return;
    }
    if (explicit === "dark") {
      root.classList.remove("ambient-light");
      return;
    }
    const bg = getComputedStyle(document.body).backgroundColor;
    const match = bg.match(/\d+/g);
    if (match && match.length >= 3) {
      const lum = (Number(match[0]) * 299 + Number(match[1]) * 587 + Number(match[2]) * 114) / 1000;
      root.classList.toggle("ambient-light", lum > 140);
    }
  }

  window.addEventListener("schema-auditor:theme-change", syncTheme);
  syncTheme();

  // Source -> Target database schema migration lanes (subtle SVG backdrop)
  root.innerHTML = `
    <div class="ambient-grid"></div>
    <svg class="ambient-migration-lanes" viewBox="0 0 1440 900" preserveAspectRatio="none">
      <g stroke="#36D982" stroke-width="1" fill="none">
        <!-- Source DB cluster hint (left) -->
        <ellipse cx="72" cy="170" rx="26" ry="9" stroke-opacity="0.45" />
        <path d="M46 170v32c0 5 11.6 9 26 9s26-4 26-9v-32" stroke-opacity="0.35" />
        <ellipse cx="72" cy="460" rx="26" ry="9" stroke-opacity="0.4" />
        <path d="M46 460v32c0 5 11.6 9 26 9s26-4 26-9v-32" stroke-opacity="0.3" />
        <!-- Target DB cluster hint (right) -->
        <ellipse cx="1368" cy="240" rx="26" ry="9" stroke-opacity="0.45" />
        <path d="M1342 240v32c0 5 11.6 9 26 9s26-4 26-9v-32" stroke-opacity="0.35" />
        <ellipse cx="1368" cy="640" rx="26" ry="9" stroke-opacity="0.45" />
        <path d="M1342 640v32c0 5 11.6 9 26 9s26-4 26-9v-32" stroke-opacity="0.35" />
        <!-- Curved migration stream guides -->
        <path d="M98 180 C 420 120, 960 290, 1342 245" stroke-opacity="0.32" stroke-dasharray="6 8" />
        <path d="M98 310 C 480 360, 920 260, 1342 350" stroke-opacity="0.24" stroke-dasharray="5 9" />
        <path d="M98 475 C 460 420, 980 560, 1342 500" stroke-opacity="0.3" stroke-dasharray="6 8" />
        <path d="M98 630 C 440 700, 960 590, 1342 650" stroke-opacity="0.28" stroke-dasharray="5 8" />
        <path d="M98 765 C 520 730, 920 810, 1342 760" stroke-opacity="0.22" stroke-dasharray="4 10" />
      </g>
    </svg>
    <div class="ambient-orb orb-a"></div>
    <div class="ambient-orb orb-b"></div>
    <div class="ambient-distant-layer"></div>
    <div class="ambient-cursor-glow"></div>
  `;

  const distantLayer = root.querySelector(".ambient-distant-layer");
  const cursorGlow = root.querySelector(".ambient-cursor-glow");

  // Distant far-background tiny glowing data blocks (depth & shimmering ecosystem)
  const distantCount = isTouchOrMobile ? 12 : 28;
  const distantBlocks = Array.from({ length: distantCount }, (_, i) => {
    const el = document.createElement("span");
    const w = 14 + (i % 4) * 4;
    const h = 8 + (i % 3) * 2;
    el.className = "ambient-distant-block";
    el.style.width = `${w}px`;
    el.style.height = `${h}px`;
    distantLayer.appendChild(el);
    return {
      el,
      w,
      progress: ((i * 0.173) % 1),
      yFrac: 0.06 + ((i * 0.137) % 0.88),
      speed: 7 + (i % 5) * 2.2,
      dir: i % 3 === 0 ? -1 : 1,
      baseOpacity: 0.16 + (i % 4) * 0.055,
      shimmerSpeed: 0.45 + (i % 5) * 0.18,
      phase: i * 1.41,
    };
  });

  const DB_SVG = `<svg viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="8" ry="3"></ellipse><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5"></path><path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"></path></svg>`;
  const NODE_SVG = `<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="2.5"></circle><circle cx="18" cy="6" r="2.5"></circle><circle cx="18" cy="18" r="2.5"></circle><path d="M8.2 10.8l7.4-3.6M8.2 13.2l7.4 3.6"></path></svg>`;

  // Migration streams: laneY (viewport fraction), speed (px/s), dir (1=L->R, -1=R->L), waveAmp, depth
  const STREAMS = [
    { y: 0.13, speed: 46, dir: 1, waveAmp: 18, depth: 0.95 },
    { y: 0.27, speed: 34, dir: 1, waveAmp: 22, depth: 0.75 },
    { y: 0.41, speed: 58, dir: 1, waveAmp: 16, depth: 1.15 },
    { y: 0.56, speed: 38, dir: -1, waveAmp: 20, depth: 0.85 },
    { y: 0.71, speed: 52, dir: 1, waveAmp: 18, depth: 1.05 },
    { y: 0.85, speed: 30, dir: -1, waveAmp: 14, depth: 0.65 },
  ];

  const UNIT_TEMPLATES = [
    { w: 94, h: 42, html: `${DB_SVG}<span>coll</span>`, paired: true },
    { w: 68, h: 34, label: "{ }", paired: false },
    { w: 82, h: 38, html: `${NODE_SVG}<span>idx</span>`, paired: false },
    { w: 58, h: 30, label: "_id", paired: false },
    { w: 104, h: 44, label: "v1 -> v2", paired: true },
    { w: 72, h: 34, label: "ops[]", paired: false },
    { w: 64, h: 32, label: "</>", paired: false },
    { w: 86, h: 40, html: DB_SVG, paired: false },
    { w: 52, h: 28, label: "doc", paired: false },
    { w: 76, h: 36, label: "rule", paired: false },
    { w: 46, h: 24, label: "", paired: false },
    { w: 62, h: 30, label: "json", paired: false },
    { w: 90, h: 40, label: "schema", paired: true },
  ];

  const totalBlocks = isTouchOrMobile ? 10 : 26;
  const blocks = Array.from({ length: totalBlocks }, (_, idx) => {
    const stream = STREAMS[idx % STREAMS.length];
    const tpl = UNIT_TEMPLATES[idx % UNIT_TEMPLATES.length];
    const el = document.createElement("div");
    const cls = ["ambient-block"];
    if (stream.dir < 0) cls.push("dir-left");
    if (tpl.paired) cls.push("is-paired");
    el.className = cls.join(" ");
    el.style.width = `${tpl.w}px`;
    el.style.height = `${tpl.h}px`;
    el.style.opacity = String((0.58 + (stream.depth - 0.6) * 0.45).toFixed(2));
    if (tpl.html) el.innerHTML = tpl.html;
    else if (tpl.label) el.textContent = tpl.label;
    root.appendChild(el);

    const perLaneIdx = Math.floor(idx / STREAMS.length);
    const laneCount = Math.ceil(totalBlocks / STREAMS.length);
    const startProgress = (perLaneIdx + (idx % 3) * 0.14) / laneCount;

    return {
      el,
      stream,
      w: tpl.w,
      h: tpl.h,
      progress: startProgress % 1,
      speed: stream.speed * (0.85 + (idx % 4) * 0.1),
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
      rot: 0,
      vrot: 0,
      prox: 0,
      curX: 0,
      curY: 0,
      phase: idx * 0.95,
    };
  });

  function positionStatic() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const span = vw + 240;
    for (const d of distantBlocks) {
      const dx = d.progress * span - 120;
      const dy = d.yFrac * vh;
      d.el.style.opacity = String(d.baseOpacity);
      d.el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }
    for (const b of blocks) {
      const x = b.progress * span - 120;
      const y = b.stream.y * vh - b.h / 2;
      b.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;
    }
  }

  positionStatic();

  if (prefersReducedMotion) {
    window.addEventListener("resize", positionStatic, { passive: true });
    return;
  }

  const pointer = { x: window.innerWidth / 2, y: window.innerHeight / 2, active: false };
  const glowPos = { x: pointer.x, y: pointer.y };
  let vw = window.innerWidth;
  let vh = window.innerHeight;
  let rafId = null;
  let lastTime = performance.now();

  const onPointerMove = (e) => {
    pointer.x = e.clientX;
    pointer.y = e.clientY;
    if (!pointer.active) {
      pointer.active = true;
      root.classList.add("has-pointer");
    }
  };

  const onPointerLeave = () => {
    pointer.active = false;
    root.classList.remove("has-pointer");
  };

  const onResize = () => {
    vw = window.innerWidth;
    vh = window.innerHeight;
  };

  if (!isTouchOrMobile) {
    window.addEventListener("pointermove", onPointerMove, { passive: true });
    document.addEventListener("pointerleave", onPointerLeave, { passive: true });
  }
  window.addEventListener("resize", onResize, { passive: true });

  function tick(now) {
    const dt = Math.min(0.05, (now - lastTime) / 1000);
    lastTime = now;
    const t = now * 0.001;
    const span = vw + 260;

    if (!isTouchOrMobile && cursorGlow) {
      glowPos.x += (pointer.x - glowPos.x) * 0.16;
      glowPos.y += (pointer.y - glowPos.y) * 0.16;
      cursorGlow.style.transform = `translate3d(${glowPos.x.toFixed(1)}px, ${glowPos.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }

    const normPx = pointer.active ? pointer.x / vw - 0.5 : 0;
    const normPy = pointer.active ? pointer.y / vh - 0.5 : 0;

    // Distant layer: very slow independent migration + gentle shimmer (no cursor scattering)
    for (const d of distantBlocks) {
      d.progress = (d.progress + (d.dir * d.speed * dt) / span + 1) % 1;
      const dx = d.progress * span - 130;
      const dy = d.yFrac * vh + Math.sin(t * 0.25 + d.phase) * 6;
      const shimmer = 0.5 + 0.5 * Math.sin(t * d.shimmerSpeed + d.phase);
      d.el.style.opacity = (d.baseOpacity * (0.65 + shimmer * 0.65)).toFixed(3);
      d.el.style.transform = `translate3d(${dx.toFixed(1)}px, ${dy.toFixed(1)}px, 0)`;
    }

    // Pass 1: Continuous migration flow + smooth black-hole repulsion
    const approachRate = 1 - Math.exp(-5.5 * dt);
    const recoverRate = 1 - Math.exp(-2.4 * dt);
    const rotRate = 1 - Math.exp(-4.2 * dt);
    const proxRate = 1 - Math.exp(-6.0 * dt);

    for (const b of blocks) {
      b.progress = (b.progress + (b.stream.dir * b.speed * dt) / span + 1) % 1;

      const streamX = b.progress * span - 130;
      const waveY = Math.sin(b.progress * Math.PI * 2 + b.phase + t * 0.5) * b.stream.waveAmp;
      const streamY = b.stream.y * vh - b.h / 2 + waveY;

      const paraX = normPx * -18 * b.stream.depth;
      const paraY = normPy * -18 * b.stream.depth;

      let targetOx = paraX;
      let targetOy = paraY;
      let targetRot = 0;
      let targetProx = 0;

      if (pointer.active && !isTouchOrMobile) {
        const cx = streamX + b.w / 2 + b.ox;
        const cy = streamY + b.h / 2 + b.oy;
        const dx = cx - pointer.x;
        const dy = cy - pointer.y;
        const dist = Math.hypot(dx, dy);
        const radius = 280;

        if (dist < radius && dist > 0.5) {
          const u = 1 - dist / radius;
          // Smoothstep-like quadratic falloff for fluid field (no sudden jump)
          const strength = u * u * (3 - 2 * u);
          targetProx = strength;
          const nx = dx / dist;
          const ny = dy / dist;
          const push = strength * 125 * b.stream.depth;
          // Smoothly curve around the cursor's repulsion field
          targetOx += (nx - ny * 0.22 * b.stream.dir) * push;
          targetOy += (ny + nx * 0.22 * b.stream.dir) * push;
          targetRot = (ny * 10 - nx * 6) * strength * b.stream.dir;
        }
      }

      // Critically-damped exponential interpolation (zero bounce, zero jitter)
      const moveLerp = targetProx > 0.02 ? approachRate : recoverRate;
      b.ox += (targetOx - b.ox) * moveLerp;
      b.oy += (targetOy - b.oy) * moveLerp;
      b.rot += (targetRot - b.rot) * rotRate;
      b.prox += (targetProx - b.prox) * proxRate;

      b.curX = streamX + b.ox;
      b.curY = streamY + b.oy;
    }

    for (const b of blocks) {
      b.el.style.setProperty("--prox", b.prox.toFixed(3));
      b.el.style.transform = `translate3d(${b.curX.toFixed(1)}px, ${b.curY.toFixed(1)}px, 0) rotate(${b.rot.toFixed(2)}deg)`;
    }

    rafId = requestAnimationFrame(tick);
  }

  function start() {
    if (rafId !== null) return;
    lastTime = performance.now();
    rafId = requestAnimationFrame(tick);
  }

  function stop() {
    if (rafId === null) return;
    cancelAnimationFrame(rafId);
    rafId = null;
  }

  const onVisibility = () => {
    if (document.hidden) stop();
    else start();
  };

  const cleanup = () => {
    stop();
    window.removeEventListener("pointermove", onPointerMove);
    document.removeEventListener("pointerleave", onPointerLeave);
    window.removeEventListener("resize", onResize);
    window.removeEventListener("schema-auditor:theme-change", syncTheme);
    document.removeEventListener("visibilitychange", onVisibility);
  };

  document.addEventListener("visibilitychange", onVisibility);
  window.addEventListener("pagehide", cleanup, { once: true });

  start();
})();
