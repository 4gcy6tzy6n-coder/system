/**
 * Skill 05 — /anatomy (wheresryan22/anatomy)
 * 使用原版未修改的 iso-kit.mjs + iso.css 构建：
 * Fig 01 — UIBE 单间教室排课机械监测台 (13-Pin Schedule Rig & Free-Rate Dial Gauge)
 *
 * 核心原则（The object is the explanation）：
 * - 60+ 真实精密固体零件：四脚铸铁底座、倒角凹槽、四角沉头螺钉、刻线标尺条、铭牌、
 *   双导轨、端挡块、带衬套的滑动游标滑车、13 根弹簧机械柱塞（由真实课表驱动：
 *   空闲节次弹簧顶起，上课节次压下锁止，当前选中节次点亮为唯一 lit 焦点）、
 *   带滚花旋钮与旋紧夹块的立柱式表盘仪表（指针真实弹簧指向该教室当日空闲百分比）。
 */

import * as k from "../lib/anatomy/iso-kit.mjs";

const W = 640;
const H = 390;

const PLATE = { x: -148, y: -74, w: 300, d: 148, r: 8 };
const PLATE_H = 12;
const FOOT_H = 5;

const MANIFOLD = { x: -112, y: -46, w: 228, d: 34, r: 4 };
const MANIFOLD_H = 14;

const PIN_COUNT = 13;
const PIN_STEP = 16.5;
const PIN_X0 = MANIFOLD.x + 15;
const PIN_Y = MANIFOLD.y + MANIFOLD.d * 0.5;

const RAIL_X0 = -114;
const RAIL_X1 = 118;
const RAIL_Y1 = 10;
const RAIL_Y2 = 34;

const CARRIAGE = { x: -11, y: 6, w: 22, d: 32, r: 2.5 };

const STAND = { x: 122, y: -56, w: 22, d: 36, r: 3 };
const POST = [133, -38];
const DIAL_C = [133, -18];
const DIAL_Z = 76;
const DIAL_R = 24;

const P = k.fitProjection(
  [
    ...k.boxCorners(PLATE, -PLATE_H - FOOT_H, 0),
    [POST[0] + 18, POST[1], DIAL_Z + 28],
    [DIAL_C[0] + DIAL_R + 4, DIAL_C[1] + DIAL_R, DIAL_Z + 12],
    [MANIFOLD.x, MANIFOLD.y, MANIFOLD_H + 26],
  ],
  W,
  H,
  { pad: 24, azimuth: 42, elevation: 30 }
);

const at = (pt) => k.iso(pt, P);
const S = (paths, style) => k.solidSvg(paths, style);
const L = (d, style) => k.lineSvg(d, style);
const D = (pts, style) => k.dotsSvg(pts, style);
const byDepth = (pts) => [...pts].sort((a, b) => k.depthOf([a[0], a[1], 0], P) - k.depthOf([b[0], b[1], 0], P));

function buildStaticBase() {
  const out = [];
  // 底座环境阴影晕
  out.push(`<path class="iso-halo" d="${k.haloOf(PLATE, -PLATE_H - FOOT_H, PLATE_H, P)}"/>`);

  // 四角两段式减震机脚
  for (const [x, y] of byDepth(k.corners(PLATE, 22))) {
    out.push(S(k.cylinder(x, y, 7.2, -PLATE_H - FOOT_H, 1.8, P, 24), { tone: "lo" }));
    out.push(S(k.cylinder(x, y, 5.5, -PLATE_H - FOOT_H + 1.8, FOOT_H - 1.8, P, 24), { tone: "mid" }));
  }

  // 铸铁主机座
  out.push(S(k.slabOf(PLATE, -PLATE_H, PLATE_H, P, 8, 1.6), { tone: "mid" }));
  // 顶面内凹槽
  out.push(L(k.planOutline(k.insetPlan(PLATE, 5), 0, P), { tone: "lo" }));

  // 四角沉头螺钉
  const screws = k.corners(PLATE, 10.5);
  out.push(L(screws.map(([x, y]) => k.ring(x, y, 2.3, 0, P, 16)).join(""), { tone: "lo" }));
  out.push(D(screws.map(([x, y]) => at([x, y, 0])), { size: 0.55 }));

  // 前缘精密刻度尺条（13 节主刻度 + 细分刻度）
  const strip = { x: PIN_X0 - 8, y: PLATE.y + PLATE.d - 16, w: PIN_STEP * 12 + 16, d: 8, r: 1.2 };
  out.push(S(k.slabOf(strip, 0, 0.9, P, 3), { tone: "lo", crease: "none" }));
  const ticks = k.topTicks(PIN_X0, PIN_X0 + PIN_STEP * 12, PIN_STEP / 2, 2, strip.y + 1, 0.9, [2.2, 4.4], P);
  out.push(L(ticks.minor, { tone: "lo" }), L(ticks.major, { tone: "hi" }));
  out.push(
    D(
      [at([strip.x + 2.5, strip.y + 4, 0.9]), at([strip.x + strip.w - 2.5, strip.y + 4, 0.9])],
      { size: 0.45 }
    )
  );

  // 左前铭牌（三行蚀刻规则线）
  const badge = { x: -138, y: 40, w: 22, d: 18, r: 1.4 };
  out.push(S(k.slabOf(badge, 0, 0.8, P, 3), { tone: "lo", crease: "none" }));
  out.push(
    L(
      [45, 49, 53]
        .map((y) => k.lineOnTop([badge.x + 3.5, y], [badge.x + badge.w - 3.5, y], 0.8, P))
        .join(""),
      { tone: "mid" }
    )
  );

  // 后排 13 通道精密气动阀座（Manifold Block）
  out.push(S(k.slabOf(MANIFOLD, 0, MANIFOLD_H, P, 6, 1.0), { tone: "mid" }));
  out.push(L(k.planOutline(k.insetPlan(MANIFOLD, 3.2), MANIFOLD_H, P), { tone: "faint" }));
  const mScrews = k.corners(MANIFOLD, 5.5);
  out.push(D(mScrews.map(([x, y]) => at([x, y, MANIFOLD_H])), { size: 0.5 }));

  // 13 个机械柱塞导向衬套底座
  for (let i = 0; i < PIN_COUNT; i++) {
    const px = PIN_X0 + i * PIN_STEP;
    out.push(S(k.cylinder(px, PIN_Y, 5.2, MANIFOLD_H, 2.2, P, 20), { tone: "mid" }));
    out.push(L(k.ring(px, PIN_Y, 3.8, MANIFOLD_H + 2.2, P, 16), { tone: "lo" }));
  }

  return out.join("");
}

function buildStaticRailsAndStand() {
  const out = [];
  // 双精密直线导轨
  for (const ry of [RAIL_Y1, RAIL_Y2]) {
    out.push(S(k.slabOf({ x: RAIL_X0, y: ry, w: RAIL_X1 - RAIL_X0, d: 4.5, r: 1 }, 0, 3.2, P, 3, 0.4), { tone: "mid" }));
    out.push(D([RAIL_X0 + 6, RAIL_X1 - 6].map((x) => at([x, ry + 2.25, 3.2])), { size: 0.4 }));
  }
  // 左右端挡块
  for (const ex of [RAIL_X0 - 5, RAIL_X1]) {
    out.push(S(k.slabOf({ x: ex, y: RAIL_Y1 - 3, w: 5, d: RAIL_Y2 - RAIL_Y1 + 10.5, r: 1.2 }, 0, 7.5, P, 3, 0.5), { tone: "mid" }));
    out.push(D([at([ex + 2.5, RAIL_Y1 + 1, 7.5]), at([ex + 2.5, RAIL_Y2 + 3.5, 7.5])], { size: 0.45 }));
  }

  // 右侧仪表立柱底座 + 滚花锁紧旋钮 + 悬臂
  out.push(S(k.slabOf(STAND, 0, 11, P, 5, 0.8), { tone: "mid" }));
  out.push(S(k.slabOf(k.insetPlan(STAND, 1), 11, 8, P, 5, 0.6), { tone: "mid" }));
  out.push(S(k.cylinder(POST[0], POST[1], 5.2, 19, 3.5, P, 24), { tone: "mid" }));
  out.push(S(k.cylinder(POST[0], POST[1], 3.1, 22.5, DIAL_Z - 28, P, 24), { tone: "mid", crease: "none" }));
  out.push(L([40, 56].map((z) => k.sideArc(POST[0], POST[1], 3.1, z, P, 14)).join(""), { tone: "faint" }));

  // 抱箍夹块 + 滚花手拧螺钉
  const clamp = { x: POST[0] - 6.5, y: POST[1] - 6.5, w: 13, d: 13, r: 2.2 };
  out.push(S(k.slabOf(clamp, DIAL_Z - 6, 11, P, 4, 0.5), { tone: "mid" }));
  out.push(S(k.cylinder(POST[0], POST[1], 3.1, DIAL_Z + 5, 10, P, 20), { tone: "mid", crease: "none" }));
  out.push(S(k.cylinder(POST[0], POST[1], 3.9, DIAL_Z + 15, 2, P, 20), { tone: "hi" }));

  // 滚花微调旋钮
  const knob = [STAND.x + 11, STAND.y + 28];
  out.push(S(k.cylinder(knob[0], knob[1], 5.2, 19, 4.2, P, 28), { tone: "mid" }));
  out.push(L(k.knurl(knob[0], knob[1], 5.2, 19, 23.2, 28, P), { tone: "lo" }));
  out.push(D([at([knob[0], knob[1], 23.2])], { size: 0.5, tone: "hi" }));

  // 悬臂连杆到表盘
  out.push(
    S(
      k.slabOf({ x: POST[0] - 2.5, y: POST[1] + 6, w: 5, d: DIAL_C[1] - POST[1] - 6, r: 1.5 }, DIAL_Z - 2, 4, P, 3, 0.4),
      { tone: "mid" }
    )
  );

  // 圆形空闲率百分表外壳（Dial Gauge Housing）
  out.push(S(k.cylinder(DIAL_C[0], DIAL_C[1], DIAL_R, DIAL_Z - 4, 9, P, 44), { tone: "hi" }));
  out.push(S(k.cylinder(DIAL_C[0], DIAL_C[1], DIAL_R - 2.4, DIAL_Z + 5, 1.2, P, 40), { tone: "mid", crease: "none" }));
  out.push(L(k.ring(DIAL_C[0], DIAL_C[1], DIAL_R - 3.6, DIAL_Z + 6.2, P, 40), { tone: "lo" }));

  // 表盘径向刻度（0%–100%）: radialTicks(cx, cy, radius, count, every, z, lengths, projection)
  const radT = k.radialTicks(DIAL_C[0], DIAL_C[1], DIAL_R - 4.2, 20, 5, DIAL_Z + 6.2, [2.2, 4.2], P);
  out.push(L(radT.minor, { tone: "lo" }), L(radT.major, { tone: "hi" }));

  return out.join("");
}

/** 竖直 Z 轴螺旋弹簧（严格按等轴测深度分离背半圈与前半圈） */
function verticalCoil(cx, cy, r, z0, z1, turns = 4) {
  const steps = turns * 14;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const a = t * turns * Math.PI * 2;
    pts.push(at([cx + r * Math.cos(a), cy + r * Math.sin(a), z0 + (z1 - z0) * t]));
  }
  return k.pathOf(pts);
}

function buildPinSvg(idx, strokeH, { isFree, isActive }) {
  const px = PIN_X0 + idx * PIN_STEP;
  const baseZ = MANIFOLD_H + 2.2;
  const topZ = baseZ + strokeH;
  const tone = isActive ? "lit" : isFree ? "hi" : "lo";
  const lit = isActive;
  const out = [];

  // 中心推杆
  out.push(S(k.cylinder(px, PIN_Y, 1.9, baseZ, Math.max(2, strokeH - 3), P, 16), { tone: isFree ? "mid" : "lo", crease: "none" }));
  // 柱塞弹簧螺旋线（只在伸出时可见，体现真实物理机制）
  if (strokeH > 6.5) {
    out.push(L(verticalCoil(px, PIN_Y, 3.1, baseZ + 0.6, topZ - 3.6, 4), { tone: isActive ? "hi" : "mid" }));
  }
  // 倒角圆柱顶帽
  out.push(S(k.cylinder(px, PIN_Y, 4.6, topZ - 3.5, 4.4, P, 24), { tone, lit }));
  // 顶帽中心状态点（空闲为亮圆点，占用为微暗凹点）
  out.push(D([at([px, PIN_Y, topZ + 0.9])], { size: isActive ? 0.9 : isFree ? 0.65 : 0.35, tone: isActive ? "hi" : isFree ? "hi" : "lo" }));

  // 不可见的大尺寸点击/悬停热区（精准交互）
  const [hx, hy] = at([px, PIN_Y, baseZ + 12]);
  out.push(
    `<circle class="an-pin-hit" data-pin-idx="${idx}" cx="${hx.toFixed(1)}" cy="${hy.toFixed(1)}" r="13" fill="transparent" style="cursor:pointer"/>`
  );
  return out.join("");
}

function buildCarriageSvg() {
  const out = [];
  out.push(`<path class="iso-halo" d="${k.haloOf(k.insetPlan(CARRIAGE, 2), 3.2, 0.2, P)}" style="filter:blur(3px)"/>`);
  out.push(S(k.slabOf(CARRIAGE, 3.2, 6.2, P, 4, 0.6), { tone: "hi", lit: true }));
  // 四个直线轴承螺丝
  out.push(
    D(
      [
        at([CARRIAGE.x + 3.5, CARRIAGE.y + 3.5, 9.4]),
        at([CARRIAGE.x + CARRIAGE.w - 3.5, CARRIAGE.y + 3.5, 9.4]),
        at([CARRIAGE.x + 3.5, CARRIAGE.y + CARRIAGE.d - 3.5, 9.4]),
        at([CARRIAGE.x + CARRIAGE.w - 3.5, CARRIAGE.y + CARRIAGE.d - 3.5, 9.4]),
      ],
      { size: 0.45, tone: "hi" }
    )
  );
  // 指向后方对应柱塞的精密探针
  out.push(
    S(k.slabOf({ x: -1.6, y: -12, w: 3.2, d: 18, r: 0.8 }, 6.4, 2.2, P, 2), { tone: "hi", lit: true })
  );
  // 滚花手动微调轮
  out.push(S(k.cylinder(0, 22, 5.2, 9.4, 3.4, P, 24), { tone: "mid" }));
  out.push(L(k.knurl(0, 22, 5.2, 9.4, 12.8, 22, P), { tone: "lo" }));
  return out.join("");
}

export function mountAnatomyGauge(container, { onSelectPeriod } = {}) {
  if (!container) return { updateRoom() {}, setPeriod() {}, setTheme() {}, destroy() {} };

  container.innerHTML = `
    <div class="iso" data-theme="light" data-an-root>
      <div class="iso-plate an-plate">
        <div class="iso-plate-corners">
          <span class="iso-plate-corner" data-corner="fig">FIG 01 · /ANATOMY</span>
          <span class="iso-plate-corner" data-corner="title">13-PERIOD MECHANICAL RIG</span>
          <span class="iso-plate-corner" data-corner="hint">CLICK PIN · ← → SCRUB</span>
          <span class="iso-plate-corner" data-corner="readout" data-an-readout>READY</span>
        </div>
        <svg class="iso-svg" viewBox="0 0 ${W} ${H}" role="img" aria-label="教室 13 节排课机械监测台">
          <g data-an-base>${buildStaticBase()}</g>
          <g data-an-pins></g>
          <g data-an-rails>${buildStaticRailsAndStand()}</g>
          <g data-an-carriage>${buildCarriageSvg()}</g>
          <g data-an-needle></g>
        </svg>
      </div>
      <div class="iso-legend">
        <div class="iso-keys">
          <span class="iso-key">
            <svg class="iso-swatch" data-mark="lit" viewBox="0 0 16 10"><path d="M1 8L8 2L15 8"/></svg>
            当前选中节次（滑车探针对齐）
          </span>
          <span class="iso-key">
            <svg class="iso-swatch" data-mark="raised" viewBox="0 0 16 10"><path d="M2 8V2H14V8"/></svg>
            柱塞弹出 = 该节空闲可自习
          </span>
          <span class="iso-key">
            <svg class="iso-swatch" data-mark="dim" viewBox="0 0 16 10"><path d="M2 8V6H14V8"/></svg>
            柱塞压下 = 该节排课占用
          </span>
        </div>
      </div>
    </div>
  `;

  const root = container.querySelector("[data-an-root]");
  const pinsG = container.querySelector("[data-an-pins]");
  const carriageG = container.querySelector("[data-an-carriage]");
  const needleG = container.querySelector("[data-an-needle]");
  const readoutEl = container.querySelector("[data-an-readout]");

  let roomName = "博109";
  let freeMask = Array(PIN_COUNT).fill(true); // true = 空闲(弹出)
  let lessonsByPeriod = new Map();
  let activePeriod = 3; // 1..13

  // 连续弹簧/指数跟随状态
  const pinH = Array(PIN_COUNT).fill(14);
  const pinTargetH = Array(PIN_COUNT).fill(14);
  let carriageX = PIN_X0 + (activePeriod - 1) * PIN_STEP;
  let targetCarriageX = carriageX;
  let needleFrac = 0.6;
  let targetNeedleFrac = 0.6;

  let raf = 0;
  let lastT = 0;
  let visible = true;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  const follow = (cur, dst, dt, tau) => (reduced.matches ? dst : dst + (cur - dst) * Math.exp(-dt / tau));

  function updateReadout() {
    const isFree = freeMask[activePeriod - 1];
    const freeTotal = freeMask.filter(Boolean).length;
    const pct = Math.round((freeTotal / PIN_COUNT) * 100);
    const l = lessonsByPeriod.get(activePeriod);
    const status = isFree ? "空闲" : l?.course ? l.course.slice(0, 8) : "上课";
    readoutEl.textContent = `${roomName} · 第${activePeriod}节 ${status} · 空闲率 ${pct}%`;
  }

  function renderNeedle(frac) {
    // 0% 在左下方 (-225°)，100% 在右下方 (+45°)，跨度 270°
    const deg = -225 + frac * 270;
    const rad = (deg * Math.PI) / 180;
    const rTip = DIAL_R - 6.2;
    const rTail = 5.5;
    const tip = [DIAL_C[0] + Math.cos(rad) * rTip, DIAL_C[1] + Math.sin(rad) * rTip, DIAL_Z + 6.6];
    const tail = [DIAL_C[0] - Math.cos(rad) * rTail, DIAL_C[1] - Math.sin(rad) * rTail, DIAL_Z + 6.6];
    const center = [DIAL_C[0], DIAL_C[1], DIAL_Z + 6.6];

    const dNeedle = k.segment(tail, tip, P);
    const hub = S(k.cylinder(DIAL_C[0], DIAL_C[1], 3.1, DIAL_Z + 6.2, 1.5, P, 18), { tone: "lit", lit: true });
    const tipDot = D([at(tip)], { size: 0.75, tone: "hi" });
    needleG.innerHTML = L(dNeedle, { tone: "lit" }) + hub + tipDot;
  }

  function renderDynamicFrame() {
    // 1. 13 根柱塞
    let pinHtml = "";
    for (let i = 0; i < PIN_COUNT; i++) {
      pinHtml += buildPinSvg(i, pinH[i], {
        isFree: freeMask[i],
        isActive: i + 1 === activePeriod,
      });
    }
    pinsG.innerHTML = pinHtml;

    // 2. 滑车沿 X 轴精密平移 (translateAlong(projection, by))
    carriageG.setAttribute("transform", k.translateAlong(P, [carriageX, 0, 0]));

    // 3. 百分表指针
    renderNeedle(needleFrac);
  }

  function tick(now) {
    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016);
    lastT = now;

    let moving = false;
    for (let i = 0; i < PIN_COUNT; i++) {
      pinH[i] = follow(pinH[i], pinTargetH[i], dt, 0.14);
      if (Math.abs(pinH[i] - pinTargetH[i]) > 0.04) moving = true;
    }
    carriageX = follow(carriageX, targetCarriageX, dt, 0.12);
    if (Math.abs(carriageX - targetCarriageX) > 0.05) moving = true;

    needleFrac = follow(needleFrac, targetNeedleFrac, dt, 0.18);
    if (Math.abs(needleFrac - targetNeedleFrac) > 0.0015) moving = true;

    renderDynamicFrame();

    if (moving && visible) {
      raf = requestAnimationFrame(tick);
    } else {
      raf = 0;
      lastT = 0;
    }
  }

  function wake() {
    if (!raf && visible) raf = requestAnimationFrame(tick);
  }

  function syncTargets() {
    for (let i = 0; i < PIN_COUNT; i++) {
      const base = freeMask[i] ? 19.5 : 5.2;
      pinTargetH[i] = i + 1 === activePeriod ? base + 3.2 : base;
    }
    targetCarriageX = PIN_X0 + (activePeriod - 1) * PIN_STEP;
    const freeCount = freeMask.filter(Boolean).length;
    targetNeedleFrac = freeCount / PIN_COUNT;
    updateReadout();
    wake();
  }

  // 事件委托：点击或悬停任意柱塞热区
  pinsG.addEventListener("pointerdown", (e) => {
    const hit = e.target.closest("[data-pin-idx]");
    if (!hit) return;
    activePeriod = Number(hit.dataset.pinIdx) + 1;
    syncTargets();
    if (onSelectPeriod) onSelectPeriod(activePeriod);
  });

  pinsG.addEventListener("pointermove", (e) => {
    const hit = e.target.closest("[data-pin-idx]");
    if (!hit) return;
    const p = Number(hit.dataset.pinIdx) + 1;
    if (p !== activePeriod) {
      activePeriod = p;
      syncTargets();
    }
  });

  // 离屏休眠（Anatomy 性能规范）
  const io = new IntersectionObserver((entries) => {
    visible = entries[0]?.isIntersecting ?? true;
    if (visible) wake();
  });
  io.observe(container);

  // 初始绘制
  syncTargets();
  renderDynamicFrame();

  return {
    updateRoom({ room, lessons, period }) {
      roomName = room?.roomName || "教室";
      lessonsByPeriod = new Map();
      if (Array.isArray(lessons)) {
        for (const l of lessons) {
          for (let p = l.startIdx; p <= l.endIdx; p++) lessonsByPeriod.set(p, l);
        }
      }
      freeMask = Array.from({ length: PIN_COUNT }, (_, i) => !lessonsByPeriod.has(i + 1));
      if (period >= 1 && period <= PIN_COUNT) activePeriod = period;
      syncTargets();
    },
    setPeriod(p) {
      if (p >= 1 && p <= PIN_COUNT) {
        activePeriod = p;
        syncTargets();
      }
    },
    setTheme(theme) {
      root.dataset.theme = theme;
    },
    destroy() {
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    },
  };
}
