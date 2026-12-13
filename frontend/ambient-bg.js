/**
 * Schema Auditor — Interactive Ambient Background Engine
 * Continuous elliptical/curved orbital motion, strong distance-based cursor
 * repulsion & follower physics, neighbor ripple displacement, and emerald bloom.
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

  root.innerHTML = `
    <div class="ambient-grid"></div>
    <svg class="ambient-circuits" viewBox="0 0 1440 900" preserveAspectRatio="none">
      <g stroke="#36D982" stroke-width="1" fill="none">
        <path d="M90 160 H320 L375 215 H640" stroke-opacity="0.4" />
        <circle cx="90" cy="160" r="3" fill="#36D982" fill-opacity="0.55" />
        <circle cx="640" cy="215" r="3" fill="#36D982" fill-opacity="0.55" />
        <path d="M1350 690 H1090 L1030 630 H810" stroke-opacity="0.35" />
        <circle cx="1350" cy="690" r="3" fill="#36D982" fill-opacity="0.5" />
        <circle cx="810" cy="630" r="3" fill="#36D982" fill-opacity="0.5" />
        <path d="M220 740 H430 L475 695 H610" stroke-opacity="0.28" />
        <circle cx="610" cy="695" r="2.5" fill="#A8B9AB" fill-opacity="0.5" />
      </g>
    </svg>
    <div class="ambient-orb orb-a"></div>
    <div class="ambient-orb orb-b"></div>
    <div class="ambient-orb orb-c"></div>
    <div class="ambient-cursor-glow"></div>
  `;

  const cursorGlow = root.querySelector(".ambient-cursor-glow");

  const DB_SVG = `<svg viewBox="0 0 24 24"><ellipse cx="12" cy="5" rx="8" ry="3"></ellipse><path d="M4 5v14c0 1.66 3.58 3 8 3s8-1.34 8-3V5"></path><path d="M4 12c0 1.66 3.58 3 8 3s8-1.34 8-3"></path></svg>`;
  const NODE_SVG = `<svg viewBox="0 0 24 24"><circle cx="6" cy="12" r="2.5"></circle><circle cx="18" cy="6" r="2.5"></circle><circle cx="18" cy="18" r="2.5"></circle><path d="M8.2 10.8l7.4-3.6M8.2 13.2l7.4 3.6"></path></svg>`;

  const BLOCK_SPECS = [
    { x: 0.14, y: 0.16, w: 84, h: 44, depth: 1.0, mode: "repel", label: "{ }", rx: 34, ry: 22, sx: 0.28, sy: 0.21, dir: 1, opacity: 0.92 },
    { x: 0.78, y: 0.15, w: 96, h: 48, depth: 1.15, mode: "repel", html: `${DB_SVG}<span>db</span>`, rx: 40, ry: 26, sx: 0.22, sy: 0.30, dir: -1, opacity: 0.9 },
    { x: 0.87, y: 0.42, w: 66, h: 36, depth: 0.85, mode: "follow", label: "</>", rx: 28, ry: 32, sx: 0.26, sy: 0.18, dir: 1, opacity: 0.84 },
    { x: 0.20, y: 0.76, w: 88, h: 44, depth: 1.05, mode: "repel", html: `${NODE_SVG}<span>idx</span>`, rx: 38, ry: 24, sx: 0.24, sy: 0.27, dir: -1, opacity: 0.88 },
    { x: 0.74, y: 0.79, w: 108, h: 52, depth: 1.25, mode: "repel", label: "_id", rx: 42, ry: 28, sx: 0.19, sy: 0.25, dir: 1, opacity: 0.88 },
    { x: 0.46, y: 0.12, w: 58, h: 32, depth: 0.7, mode: "follow", label: "v1", rx: 30, ry: 18, sx: 0.31, sy: 0.22, dir: -1, opacity: 0.78 },
    { x: 0.54, y: 0.84, w: 72, h: 38, depth: 0.9, mode: "repel", label: "ops[]", rx: 36, ry: 20, sx: 0.25, sy: 0.29, dir: 1, opacity: 0.82 },
    { x: 0.09, y: 0.46, w: 60, h: 34, depth: 0.75, mode: "repel", label: "", rx: 26, ry: 30, sx: 0.20, sy: 0.24, dir: -1, opacity: 0.74 },
    { x: 0.63, y: 0.33, w: 52, h: 28, depth: 0.65, mode: "repel", label: "", rx: 24, ry: 22, sx: 0.33, sy: 0.19, dir: 1, opacity: 0.72 },
    { x: 0.33, y: 0.28, w: 70, h: 36, depth: 0.95, mode: "repel", label: "json", rx: 32, ry: 26, sx: 0.21, sy: 0.26, dir: -1, opacity: 0.8 },
    { x: 0.89, y: 0.68, w: 64, h: 34, depth: 0.8, mode: "follow", label: "", rx: 28, ry: 24, sx: 0.27, sy: 0.20, dir: 1, opacity: 0.78 },
    { x: 0.38, y: 0.64, w: 78, h: 40, depth: 1.0, mode: "repel", html: DB_SVG, rx: 36, ry: 28, sx: 0.23, sy: 0.24, dir: 1, opacity: 0.82 },
    { x: 0.28, y: 0.48, w: 48, h: 26, depth: 0.6, mode: "repel", label: "", rx: 22, ry: 18, sx: 0.30, sy: 0.28, dir: -1, opacity: 0.68 },
    { x: 0.68, y: 0.54, w: 56, h: 30, depth: 0.75, mode: "repel", label: "rule", rx: 28, ry: 22, sx: 0.26, sy: 0.21, dir: -1, opacity: 0.76 },
    { x: 0.50, y: 0.42, w: 44, h: 24, depth: 0.55, mode: "follow", label: "", rx: 24, ry: 20, sx: 0.34, sy: 0.25, dir: 1, opacity: 0.65 },
    { x: 0.16, y: 0.88, w: 62, h: 34, depth: 0.85, mode: "repel", label: "", rx: 30, ry: 18, sx: 0.22, sy: 0.28, dir: 1, opacity: 0.75 },
    { x: 0.58, y: 0.20, w: 68, h: 36, depth: 0.9, mode: "repel", html: NODE_SVG, rx: 34, ry: 24, sx: 0.24, sy: 0.22, dir: -1, opacity: 0.8 },
    { x: 0.93, y: 0.24, w: 50, h: 28, depth: 0.65, mode: "repel", label: "", rx: 20, ry: 26, sx: 0.29, sy: 0.23, dir: 1, opacity: 0.7 },
    { x: 0.42, y: 0.90, w: 54, h: 30, depth: 0.7, mode: "repel", label: "", rx: 26, ry: 16, sx: 0.28, sy: 0.20, dir: -1, opacity: 0.72 },
    { x: 0.07, y: 0.26, w: 58, h: 32, depth: 0.8, mode: "repel", label: "{}", rx: 24, ry: 24, sx: 0.25, sy: 0.26, dir: 1, opacity: 0.76 },
  ];

  const activeSpecs = isTouchOrMobile ? BLOCK_SPECS.slice(0, 8) : BLOCK_SPECS;

  const blocks = activeSpecs.map((spec, idx) => {
    const el = document.createElement("div");
    el.className = `ambient-block${spec.mode === "follow" ? " is-follower" : ""}`;
    el.style.width = `${spec.w}px`;
    el.style.height = `${spec.h}px`;
    el.style.opacity = String(spec.opacity);
    if (spec.html) el.innerHTML = spec.html;
    else if (spec.label) el.textContent = spec.label;
    root.appendChild(el);

    return {
      el,
      spec,
      ox: 0,
      oy: 0,
      vx: 0,
      vy: 0,
      prox: 0,
      curX: 0,
      curY: 0,
      phase: idx * 1.13,
    };
  });

  const particleCount = isTouchOrMobile ? 6 : 14;
  const particles = Array.from({ length: particleCount }, (_, i) => {
    const el = document.createElement("span");
    const size = 3 + (i % 3);
    el.className = "ambient-particle";
    el.style.width = `${size}px`;
    el.style.height = `${size}px`;
    el.style.opacity = String(0.35 + (i % 4) * 0.14);
    root.appendChild(el);
    return {
      el,
      rx: 0.08 + ((i * 0.11) % 0.84),
      ry: 0.1 + ((i * 0.17) % 0.8),
      phase: i * 1.6,
      speed: 0.24 + (i % 4) * 0.08,
    };
  });

  function positionStatic() {
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    blocks.forEach((b) => {
      const bx = b.spec.x * vw - b.spec.w / 2;
      const by = b.spec.y * vh - b.spec.h / 2;
      b.el.style.transform = `translate3d(${bx.toFixed(1)}px, ${by.toFixed(1)}px, 0)`;
    });
    particles.forEach((p) => {
      p.el.style.transform = `translate3d(${(p.rx * vw).toFixed(1)}px, ${(p.ry * vh).toFixed(1)}px, 0)`;
    });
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

    if (!isTouchOrMobile && cursorGlow) {
      glowPos.x += (pointer.x - glowPos.x) * 0.14;
      glowPos.y += (pointer.y - glowPos.y) * 0.14;
      cursorGlow.style.transform = `translate3d(${glowPos.x.toFixed(1)}px, ${glowPos.y.toFixed(1)}px, 0) translate(-50%, -50%)`;
    }

    const normPx = pointer.active ? pointer.x / vw - 0.5 : 0;
    const normPy = pointer.active ? pointer.y / vh - 0.5 : 0;

    // Pass 1: orbital motion + cursor repulsion / follow
    for (const b of blocks) {
      const baseX = b.spec.x * vw - b.spec.w / 2;
      const baseY = b.spec.y * vh - b.spec.h / 2;

      // Continuous elliptical / curved orbital trajectory
      const orbitX = Math.sin(t * b.spec.sx * b.spec.dir + b.phase) * b.spec.rx;
      const orbitY = Math.cos(t * b.spec.sy + b.phase * 0.9) * b.spec.ry + Math.sin(t * 0.14 + b.phase) * 10;

      // Layered parallax
      const paraX = normPx * -26 * b.spec.depth;
      const paraY = normPy * -26 * b.spec.depth;

      let targetOx = paraX;
      let targetOy = paraY;
      let targetProx = 0;

      if (pointer.active && !isTouchOrMobile) {
        const cx = baseX + orbitX + b.spec.w / 2 + b.ox;
        const cy = baseY + orbitY + b.spec.h / 2 + b.oy;
        const dx = cx - pointer.x;
        const dy = cy - pointer.y;
        const dist = Math.hypot(dx, dy);
        const radius = 260;

        if (dist < radius && dist > 0.01) {
          const strength = Math.pow(1 - dist / radius, 1.45);
          targetProx = strength;
          if (b.spec.mode === "repel") {
            const push = strength * 96 * b.spec.depth;
            // Radial push + slight tangential swirl for organic feel
            const nx = dx / dist;
            const ny = dy / dist;
            targetOx += (nx - ny * 0.18 * b.spec.dir) * push;
            targetOy += (ny + nx * 0.18 * b.spec.dir) * push;
          } else {
            const pull = strength * 42 * b.spec.depth;
            targetOx -= (dx / dist) * pull;
            targetOy -= (dy / dist) * pull;
          }
        }
      }

      const stiffness = b.spec.mode === "follow" ? 4.2 : 8.5;
      const damping = 0.82;
      b.vx = (b.vx + (targetOx - b.ox) * stiffness * dt * 8) * damping;
      b.vy = (b.vy + (targetOy - b.oy) * stiffness * dt * 8) * damping;
      b.ox += b.vx;
      b.oy += b.vy;

      b.prox += (targetProx - b.prox) * 0.16;
      b.curX = baseX + orbitX + b.ox;
      b.curY = baseY + orbitY + b.oy;
    }

    // Pass 2: subtle neighbor ripple displacement when blocks are pushed
    if (pointer.active && !isTouchOrMobile) {
      for (let i = 0; i < blocks.length; i++) {
        const a = blocks[i];
        if (a.prox < 0.15) continue;
        for (let j = i + 1; j < blocks.length; j++) {
          const b = blocks[j];
          const dx = b.curX - a.curX;
          const dy = b.curY - a.curY;
          const d = Math.hypot(dx, dy);
          if (d > 1 && d < 145) {
            const ripple = (1 - d / 145) * a.prox * 12;
            b.ox += (dx / d) * ripple * 0.14;
            b.oy += (dy / d) * ripple * 0.14;
            b.curX += (dx / d) * ripple * 0.14;
            b.curY += (dy / d) * ripple * 0.14;
          }
        }
      }
    }

    for (const b of blocks) {
      b.el.style.setProperty("--prox", b.prox.toFixed(3));
      b.el.style.transform = `translate3d(${b.curX.toFixed(1)}px, ${b.curY.toFixed(1)}px, 0)`;
    }

    for (const p of particles) {
      const px = p.rx * vw + Math.sin(t * p.speed + p.phase) * 20 + normPx * -12;
      const py = p.ry * vh + Math.cos(t * p.speed + p.phase) * 22 + normPy * -12;
      p.el.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0)`;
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
