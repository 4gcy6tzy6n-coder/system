/**
 * Skill 04 — /hairline-create (@lucasmarkes/hairline)
 * 使用原版未修改的 kernel.js (window.HL) 构建 UIBE 13 节空闲教室动态线条艺术装置
 *
 * 严格遵循 Hairline 十项法则：
 * 01 hit: 静态斜向命中带，绝不读取当前抬升高度
 * 02 order: 以鼠标命中节次为中心按 |i - a| * step 向两侧扩散延迟
 * 03 reach: 所有抬升量 clamp 限制在 400×320 视口安全边界内
 * 04 accent: 全图仅一条亮描边 (hi) 与圆点标识当前节次，无多余色块
 * 05 rest: 静止态绝不扁平——每块高度直接编码当日 13 节真实全校空闲率
 * 06 honesty: 严格按 x+y 升序由远及近绘制不透明底色面片
 * 07 cost: 全部动画运行在 HL.register(stage, tick) 单循环中，静止自动休眠
 * 08 clock: 离散切换用 700ms tween (EASE_LIFT)，连续响应使用 spring
 * 09 radius: 每根立柱由双圆角环 (rings + prism) 构成外轮廓 + 单内折痕
 * 10 quiet: SVG 内部零文字，所有数值输出至角落 read-out
 */

export function mountHairlinePeriods(container, { onSelectPeriod } = {}) {
  const HL = window.HL;
  if (!HL || !container) {
    return { updateData() {}, setSelectedPeriod() {}, setTheme() {}, destroy() {} };
  }

  // 注入 Hairline 官方样式表（一次）
  if (!document.getElementById("hl-kernel-style")) {
    const st = document.createElement("style");
    st.id = "hl-kernel-style";
    st.textContent = HL.css(true);
    document.head.appendChild(st);
  }

  container.innerHTML = `
    <div class="hl-card">
      <div class="hl-card__top">
        <div class="hl-card__meta">
          <span class="skill-pill">04 · /hairline-create</span>
          <span class="hl-card__title">全校 13 节空闲律动槽 · 交互式线条模型</span>
        </div>
        <div class="hl-card__actions">
          <button type="button" class="mini-btn" data-hl-tour>▶ 播放导览</button>
          <label class="mini-slider">
            <span>波纹步进</span>
            <input type="range" min="18" max="64" step="2" value="36" data-hl-stagger>
          </label>
        </div>
      </div>
      <div class="hl-stage-wrap">
        <div class="hl-stage" data-hl-stage tabindex="0" role="img" aria-label="UIBE 13 节全校教室空闲分布等轴测线条模型">
          <svg viewBox="0 0 400 320" data-hl-svg></svg>
          <span class="hl-readout" data-hl-read>P03 · READY</span>
        </div>
      </div>
      <p class="hl-card__caption">悬停滑过 13 根节次立柱感受等轴测波纹，点击任意立柱立即将全站锁定至该节次。</p>
    </div>
  `;

  const stage = container.querySelector("[data-hl-stage]");
  const svg = container.querySelector("[data-hl-svg]");
  const read = container.querySelector("[data-hl-read]");
  const tourBtn = container.querySelector("[data-hl-tour]");
  const stagInput = container.querySelector("[data-hl-stagger]");

  const {
    Cam, clamp, facing, fit, hull, open, poly, prism, proj, ringAt, rings, rrect, run,
    solid, put, flatDot, place, reflect, mk, disposer, pointer, register,
    tween, tset, tval, tdone, tour,
  } = HL;

  const bag = disposer();
  const N = 13;
  const SLAB_W = 54;
  const SLAB_D = 10.5;
  const GAP = 14.2;
  const X0 = -8, X1 = SLAB_W + 8;
  const Y0 = -10, Y1 = (N - 1) * GAP + SLAB_D + 10;
  const BASE_H = 10;
  const MAX_H = 54;
  const LIFT_MAX = 20;

  // 默认数据（初始化前先构成有节奏的波峰，满足 Rule 05）
  let periodStats = Array.from({ length: N }, (_, i) => ({
    period: i + 1,
    free: 120 + Math.round(Math.sin(i * 0.65) * 45),
    busy: 91,
    rate: 0.55 + Math.sin(i * 0.65) * 0.2,
    meta: { start: "", end: "" },
  }));
  let selectedIdx = 2; // 第 3 节
  let hoverIdx = -1;
  let staggerMs = 36;
  let activeTour = null;

  // Cam(45, 0.5, S): 经典 2:1 等轴测视角，含最大抬升极值拟合到 400×320
  const C = Cam(45, 0.5, 1.34);
  fit(
    C,
    [
      [X0, Y0, -6],
      [X1, Y1, -6],
      [X1, Y0, 0],
      [X0, Y1, 0],
      [X0, Y0, BASE_H + MAX_H + LIFT_MAX + 6],
      [X1, Y1, BASE_H + MAX_H + LIFT_MAX],
    ],
    200,
    166
  );
  const P = proj(C);
  const front = facing(C);

  const rootG = mk("g", {}, svg);

  // 托盘底板与淡出倒影（Rule 06: 最远先画）
  const [trayOuter, trayInner] = rings(X0, Y0, X1, Y1, 6, 1.5);
  reflect(svg, rootG, P, front, trayOuter, 0, 13);
  const traySolid = solid(rootG);
  put(traySolid, prism(P, front, trayOuter, trayInner, 0, BASE_H));

  // 托盘顶面内凹槽线（安静的几何边界，不抢主轮廓）
  const groove = rrect(X0 + 4.5, Y0 + 4.5, X1 - 4.5, Y1 - 4.5, 3.2, 4);
  mk("path", { d: poly(ringAt(P, groove, BASE_H)), class: "nf lo" }, rootG);

  // 13 根节次圆角立柱（严格按 y 递增由远及近追加，确保正确遮挡关系）
  const slabs = [];
  for (let i = 0; i < N; i++) {
    const y0 = i * GAP;
    const y1 = y0 + SLAB_D;
    const [rOuter, rInner] = rings(0, y0, SLAB_W, y1, 3.2, 1.15);
    const s = solid(rootG);
    // 每根立柱前缘地面的圆点标识（Rule 04 & Rule 10）
    const dot = flatDot(rootG, C, 1.5, "dot off");
    place(dot, P(SLAB_W + 4.2, (y0 + y1) / 2, BASE_H + 0.2));

    const restH = 14 + periodStats[i].rate * (MAX_H - 14);
    slabs.push({
      i,
      rOuter,
      rInner,
      solid: s,
      dot,
      hTw: tween(restH, 680),
      liftTw: tween(0, 620),
      lastH: -1,
      lastLift: -1,
    });
  }

  // Rule 01: 静态命中带（完全基于静止地面中心，绝不随抬升移动而抖动）
  const centers = slabs.map((_, i) => P(SLAB_W * 0.5, i * GAP + SLAB_D * 0.5, BASE_H + 14));
  const c0 = centers[0];
  const c1 = centers[1];
  const dy = [c1[0] - c0[0], c1[1] - c0[1]];
  const px0 = P(0, 0, BASE_H + 14);
  const px1 = P(1, 0, BASE_H + 14);
  const dx = [px1[0] - px0[0], px1[1] - px0[1]];
  const det = dy[0] * dx[1] - dy[1] * dx[0];
  const HALF_W = SLAB_W * 0.62;

  function hit([sx, sy]) {
    const qx = sx - c0[0];
    const qy = sy - c0[1];
    const s = (qx * dx[1] - qy * dx[0]) / det;
    const r = (dy[0] * qy - dy[1] * qx) / det;
    if (Math.abs(r) > HALF_W || s < -0.6 || s > N - 0.4) return -1;
    return clamp(Math.round(s), 0, N - 1);
  }

  function updateReadout(idx) {
    const target = idx >= 0 ? idx : selectedIdx;
    const st = periodStats[target];
    if (!st) return;
    const pStr = `P${String(st.period).padStart(2, "0")}`;
    const timeStr = st.meta?.start ? ` · ${st.meta.start}` : "";
    read.textContent = `${pStr} · ${st.free} FREE${timeStr}`;
  }

  function updateHighlights() {
    const active = hoverIdx >= 0 ? hoverIdx : selectedIdx;
    for (let i = 0; i < N; i++) {
      const isHi = i === active;
      slabs[i].solid.sil.classList.toggle("hi", isHi);
      slabs[i].dot.setAttribute(
        "class",
        i === active ? "dot" : i === selectedIdx ? "dot m" : "dot off"
      );
    }
    updateReadout(hoverIdx);
  }

  function applyTargets(now) {
    const anchor = hoverIdx >= 0 ? hoverIdx : selectedIdx;
    for (let i = 0; i < N; i++) {
      const baseH = 12 + clamp(periodStats[i]?.rate ?? 0.5, 0.04, 1) * (MAX_H - 12);
      const dist = Math.abs(i - anchor);
      // Rule 02 & Rule 03: 按距离衰减并严格限制最大抬升
      let lift = 0;
      if (hoverIdx >= 0) {
        if (dist === 0) lift = LIFT_MAX;
        else if (dist === 1) lift = LIFT_MAX * 0.42;
        else if (dist === 2) lift = LIFT_MAX * 0.16;
      } else if (i === selectedIdx) {
        lift = LIFT_MAX * 0.48;
      }
      const delay = dist * staggerMs;
      tset(slabs[i].hTw, baseH, now, Math.min(delay, 220));
      tset(slabs[i].liftTw, clamp(lift, 0, LIFT_MAX), now, Math.min(delay, 260));
    }
  }

  function drawSlab(sl, h, lift) {
    if (Math.abs(h - sl.lastH) < 0.03 && Math.abs(lift - sl.lastLift) < 0.03) return;
    sl.lastH = h;
    sl.lastLift = lift;
    const z0 = BASE_H + lift * 0.35;
    const z1 = BASE_H + h + lift;
    put(sl.solid, prism(P, front, sl.rOuter, sl.rInner, z0, z1));
  }

  // Rule 07: 单一渲染循环，静止自动休眠
  const loop = register(stage, (_dt, now) => {
    let moving = false;
    for (let i = 0; i < N; i++) {
      const sl = slabs[i];
      const h = tval(sl.hTw, now);
      const lift = tval(sl.liftTw, now);
      drawSlab(sl, h, lift);
      if (!tdone(sl.hTw, now) || !tdone(sl.liftTw, now)) moving = true;
    }
    return moving;
  });
  bag.add(loop.unregister);

  // 初始绘制一帧
  const t0 = performance.now();
  applyTargets(t0);
  updateHighlights();
  for (const sl of slabs) drawSlab(sl, tval(sl.hTw, t0), tval(sl.liftTw, t0));
  loop.wake();

  // 指针交互（通过 HL.pointer 自动转换为 viewBox 坐标）
  bag.add(
    pointer(stage, {
      move(pt) {
        const idx = hit(pt);
        if (idx === hoverIdx) return;
        hoverIdx = idx;
        applyTargets(performance.now());
        updateHighlights();
        loop.wake();
      },
      down(pt) {
        const idx = hit(pt);
        if (idx >= 0) {
          selectedIdx = idx;
          hoverIdx = idx;
          applyTargets(performance.now());
          updateHighlights();
          loop.wake();
          if (onSelectPeriod) onSelectPeriod(idx + 1);
        }
      },
      leave() {
        if (hoverIdx === -1) return;
        hoverIdx = -1;
        applyTargets(performance.now());
        updateHighlights();
        loop.wake();
      },
    })
  );

  // 键盘左右键切换节次
  bag.on(stage, "keydown", (e) => {
    if (e.key === "ArrowRight" || e.key === "ArrowDown") {
      e.preventDefault();
      selectedIdx = (selectedIdx + 1) % N;
      applyTargets(performance.now());
      updateHighlights();
      loop.wake();
      if (onSelectPeriod) onSelectPeriod(selectedIdx + 1);
    } else if (e.key === "ArrowLeft" || e.key === "ArrowUp") {
      e.preventDefault();
      selectedIdx = (selectedIdx - 1 + N) % N;
      applyTargets(performance.now());
      updateHighlights();
      loop.wake();
      if (onSelectPeriod) onSelectPeriod(selectedIdx + 1);
    }
  });

  // 步进滑块
  bag.on(stagInput, "input", () => {
    staggerMs = Number(stagInput.value);
  });

  // 官方 Tour 导览：依次滑过早八(P01)、黄金上午(P03)、午后(P07)、晚课(P11)，再优雅离场
  const tourStops = [centers[0], centers[2], centers[6], centers[10], null];
  bag.on(tourBtn, "click", () => {
    if (activeTour) {
      activeTour.stop();
      activeTour = null;
      tourBtn.textContent = "▶ 播放导览";
      return;
    }
    tourBtn.textContent = "■ 停止导览";
    activeTour = tour(stage, tourStops, (stopIdx) => {
      if (stopIdx === tourStops.length - 1) {
        setTimeout(() => {
          activeTour = null;
          tourBtn.textContent = "▶ 播放导览";
        }, 700);
      }
    });
  });

  return {
    updateData(newStats, activePeriod) {
      if (Array.isArray(newStats) && newStats.length === N) {
        periodStats = newStats;
      }
      if (activePeriod >= 1 && activePeriod <= N) {
        selectedIdx = activePeriod - 1;
      }
      applyTargets(performance.now());
      updateHighlights();
      loop.wake();
    },
    setSelectedPeriod(p) {
      if (p >= 1 && p <= N) {
        selectedIdx = p - 1;
        applyTargets(performance.now());
        updateHighlights();
        loop.wake();
      }
    },
    setTheme(theme) {
      stage.dataset.theme = theme;
      container.querySelector(".hl-card").dataset.theme = theme;
    },
    destroy() {
      if (activeTour) activeTour.stop();
      bag.dispose();
      svg.replaceChildren();
    },
  };
}
