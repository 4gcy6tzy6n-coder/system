/**
 * Skill 06 — /anatomy-reveal (annnguyentt/anatomy-reveal-skill)
 * 使用原版未修改的 TURN + turn-build.mjs + audit.mjs + iso-kit.mjs 3D 凸多面体引擎，
 * 将 UIBE 五大教学楼（宁远楼 8F / 新求索楼 7F / 博学楼 4F / 知行楼 4F / 诚信楼 2F）
 * 构造成可 360° 拖拽旋转 + 分层爆炸拆解的等轴测纸墨建筑解剖模型。
 *
 * 每一层楼的教室舱室模块都由当日、当节次真实课表数据驱动！
 */

import * as k from "../lib/anatomy/iso-kit.mjs";
import * as G from "../lib/anatomy/lathe.mjs";
import * as A from "../lib/anatomy/audit.mjs";
import { turning } from "../lib/anatomy/turn-build.mjs";
import { TURN, TURN_CSS } from "../lib/anatomy/turn.mjs";

// 浏览器端轻量 Buffer.from(bytes).toString("base64") 兼容层，使原版 turn-build.mjs 零修改运行于浏览器
if (typeof globalThis.Buffer === "undefined") {
  globalThis.Buffer = {
    from(input) {
      const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
      return {
        toString(enc) {
          if (enc === "base64") {
            let bin = "";
            for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
            return btoa(bin);
          }
          return new TextDecoder().decode(bytes);
        },
      };
    },
  };
}

const W = 580;
const H = 500;
const AX = { x: [1, 0, 0], y: [0, 1, 0], z: [0, 0, 1] };

function frame(o, a, u) {
  const Au = G.unit3(a);
  const Uu = G.unit3(G.sub3(u, G.mul3(Au, G.dot3(u, Au))));
  return { o, a: Au, u: Uu, v: G.cross3(Au, Uu) };
}

function roundedRect(u0, v0, u1, v1, r, steps = 5) {
  const out = [];
  const corner = (cu, cv, a0) => {
    for (let j = 0; j <= steps; j++) {
      const a = a0 + (j / steps) * (Math.PI / 2);
      out.push([cu + r * Math.cos(a), cv + r * Math.sin(a)]);
    }
  };
  corner(u0 + r, v0 + r, Math.PI);
  corner(u1 - r, v0 + r, 1.5 * Math.PI);
  corner(u1 - r, v1 - r, 0);
  corner(u0 + r, v1 - r, 0.5 * Math.PI);
  return out;
}

const mat3 = (a, b) => {
  const o = new Array(9);
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      o[r * 3 + c] = a[r * 3] * b[c] + a[r * 3 + 1] * b[3 + c] + a[r * 3 + 2] * b[6 + c];
    }
  }
  return o;
};

const rotAbout = (axis, deg) => {
  const [x, y, z] = axis;
  const a = (deg * Math.PI) / 180;
  const c = Math.cos(a);
  const s = Math.sin(a);
  const t = 1 - c;
  return [
    t * x * x + c, t * x * y - s * z, t * x * z + s * y,
    t * x * y + s * z, t * y * y + c, t * y * z - s * x,
    t * x * z - s * y, t * y * z + s * x, t * z * z + c,
  ];
};

const M0 = [-1, 0, 0, 0, 0, 1, 0, 1, 0];

/**
 * 为指定教学楼实时构建凸多面体 3D 解剖模型（零穿透，严格满足分离平面约束）
 */
function buildBuildingScene(floorStats) {
  const nFloors = Math.max(2, floorStats.length);
  const floorH = nFloors >= 7 ? 20 : 26;
  const slabH = 4.2;
  const bayH = floorH - slabH - 1.2;
  const halfW = nFloors >= 6 ? 66 : 58;
  const halfD = nFloors >= 6 ? 44 : 40;
  const totalH = nFloors * floorH;
  const midZ = totalH * 0.5;
  const radius = Math.max(halfW, halfD, totalH * 0.62) * 1.15;

  const box = { x: -radius, y: -radius, w: 2 * radius, d: 2 * radius, r: 0 };
  const P = k.fitProjection(k.boxCorners(box, -radius, radius), W, H, {
    pad: 16,
    azimuth: 45,
    elevation: 30,
  });
  const R = A.recorder(P);
  const T = turning(P, { recorder: R });
  const layer = T.layer("live");
  T.stack(["live"]);

  const root = T.group("root", { free: { origin: [0, 0, midZ] } });
  const explode = [];

  const assembly = (name, dir, travel, delay = 0) => {
    const g = T.group(name, { parent: root, slide: { direction: G.unit3(dir), travel } });
    explode.push({ name, travel, delay });
    return g;
  };

  const prismZ = (name, group, poly, z0, z1, opts = {}) =>
    T.prism({
      name,
      group,
      layer,
      F: frame([0, 0, 0], AX.z, AX.x),
      polygon: poly,
      s0: z0,
      s1: z1,
      steps: 4,
      tone: opts.tone ?? "hi",
      crease: opts.crease ?? "lo",
      material: opts.material,
      lit: opts.lit,
    });

  // 1. 建筑台基（Plinth）— 拆解时轻微下沉，稳住画面重心
  const plinthG = assembly("plinth", [0, 0, -1], 22, 0.25);
  prismZ("plinth_sub", plinthG, roundedRect(-halfW - 10, -halfD - 10, halfW + 10, halfD + 10, 6), -12, -5.5, {
    tone: "mid",
    material: "steel",
  });
  prismZ("plinth_top", plinthG, roundedRect(-halfW - 5, -halfD - 5, halfW + 5, halfD + 5, 4), -5.3, -0.4, {
    tone: "hi",
  });

  // 2. 逐层楼板与 4 个真实教室翼区（由真实空闲率决定材质与高光状态）
  const gapStep = nFloors >= 7 ? 17 : 22;
  floorStats.forEach((fl, idx) => {
    const zBase = idx * floorH;
    // 顶部楼层领先滑出，低层依次跟随（符合 anatomy-reveal 外壳先导规则）
    const delay = ((nFloors - 1 - idx) / Math.max(1, nFloors)) * 0.42;
    const travel = (idx + 0.5) * gapStep;
    const g = assembly(`fl_${fl.floor}`, [0, 0, 1], travel, delay);

    // 楼板实体
    prismZ(`slab_${fl.floor}`, g, roundedRect(-halfW, -halfD, halfW, halfD, 3.5), zBase, zBase + slabH, {
      tone: fl.rate >= 0.5 ? "hi" : "mid",
    });

    // 将本层真实教室均分到 4 个建筑翼区（西北、东北、西南、东南），中间留十字采光走廊
    const rooms = fl.rooms || [];
    const wingBoxes = [
      [-halfW + 3, -halfD + 3, -9, -7],
      [9, -halfD + 3, halfW - 3, -7],
      [-halfW + 3, 7, -9, halfD - 3],
      [9, 7, halfW - 3, halfD - 3],
    ];

    wingBoxes.forEach(([x0, y0, x1, y1], wi) => {
      // 按翼区采样真实教室状态
      const slice = rooms.filter((_, ri) => ri % 4 === wi);
      const wingFree = slice.length ? slice.filter((r) => !r.isBusy).length / slice.length : fl.rate;
      const isLit = wingFree >= 0.65;
      const material = wingFree >= 0.65 ? "porcelain" : wingFree >= 0.3 ? "steel" : "gunmetal";
      const tone = wingFree >= 0.65 ? "hi" : wingFree >= 0.3 ? "mid" : "lo";
      prismZ(
        `wing_${fl.floor}_${wi}`,
        g,
        roundedRect(x0, y0, x1, y1, 2.2),
        zBase + slabH + 0.3,
        zBase + slabH + bayH,
        { tone, material, lit: isLit }
      );
    });

    // 中央交通核心筒（电梯厅/楼梯井，严格置于走廊间隙内零穿透）
    prismZ(
      `core_${fl.floor}`,
      g,
      roundedRect(-6.2, -4.6, 6.2, 4.6, 1.5),
      zBase + slabH + 0.3,
      zBase + slabH + bayH,
      { tone: "mid", material: "brass" }
    );
  });

  // 3. 屋顶女儿墙与设备采光顶棚（最高层，delay = 0 最先升起）
  const roofG = assembly("roof", [0, 0, 1], (nFloors + 0.9) * gapStep, 0);
  const zRoof = nFloors * floorH;
  prismZ("roof_cap", roofG, roundedRect(-halfW + 1, -halfD + 1, halfW - 1, halfD - 1, 3.5), zRoof, zRoof + 4.5, {
    tone: "hi",
  });
  prismZ("roof_penthouse", roofG, roundedRect(-24, -14, 24, 14, 3), zRoof + 4.8, zRoof + 13.5, {
    tone: "hi",
    material: "glass",
    lit: true,
  });

  const explodeValues = (apart, stretch = 0.52) => {
    const out = {};
    for (const { name, travel, delay } of explode) {
      const t = Math.max(0, Math.min(1, (apart - delay * stretch) / (1 - stretch)));
      out[name] = travel * t * t * (3 - 2 * t);
    }
    return out;
  };

  const poses = () => [explodeValues(0), explodeValues(0.5), explodeValues(1)];
  const built = T.build({ statics: [], poses, verify: false, strict: false });
  const basis = A.cameraBasis(P);
  const BV = [basis.R[0], -basis.D[0], basis.V[0], basis.R[1], -basis.D[1], basis.V[1], basis.R[2], -basis.D[2], basis.V[2]];

  const orient = (yaw, pitch = 0, roll = 0) => {
    let M = mat3(rotAbout([0, 1, 0], yaw), M0);
    M = mat3(rotAbout([1, 0, 0], pitch), M);
    M = mat3(rotAbout([0, 0, 1], roll), M);
    return mat3(BV, M);
  };

  return {
    turn: built,
    explodeValues,
    orient,
    partsCount: built.report?.parts || nFloors * 6 + 4,
    nFloors,
  };
}

export function mountAnatomyRevealBuilding(container, { onSelectBuilding, onSelectRoom } = {}) {
  if (!container) return { update() {}, setTheme() {}, destroy() {} };

  if (!document.getElementById("ar-turn-style")) {
    const st = document.createElement("style");
    st.id = "ar-turn-style";
    st.textContent = TURN_CSS;
    document.head.appendChild(st);
  }

  container.innerHTML = `
    <div class="ar-shell">
      <div class="ar-left iso" data-theme="light" data-ar-iso>
        <div class="iso-plate ar-plate">
          <div class="iso-plate-corners">
            <span class="iso-plate-corner" data-corner="fig">FIG 02 · /ANATOMY-REVEAL</span>
            <span class="iso-plate-corner" data-corner="title" data-ar-title>3D BUILDING DISSECTION</span>
            <span class="iso-plate-corner" data-corner="hint">DRAG TO ORBIT · SPACE EXPLODE</span>
            <span class="iso-plate-corner" data-corner="readout" data-ar-readout>0% APART</span>
          </div>
          <div class="iso-stage iso-turn ar-stage" data-ar-stage tabindex="0" role="application" aria-label="教学楼 3D 可旋转分层拆解模型"></div>
        </div>
        <div class="ar-toolbar">
          <div class="ar-toolbar__buildings" data-ar-btabs></div>
          <div class="ar-toolbar__controls">
            <button type="button" class="btn btn--sm" data-ar-explode-btn>✦ 展开楼层拆解</button>
            <button type="button" class="mini-btn" data-ar-tour-btn>↻ 自动巡航</button>
            <label class="mini-slider">
              <span>拆解度</span>
              <input type="range" min="0" max="100" value="28" data-ar-apart>
            </label>
          </div>
        </div>
      </div>

      <aside class="ar-right">
        <div class="ar-right__head">
          <div>
            <span class="skill-pill">06 · 逐层空间透视</span>
            <h3 data-ar-bname>宁远楼</h3>
          </div>
          <div class="ar-right__kpi" data-ar-bkpi>--</div>
        </div>
        <div class="ar-legend-row">
          <span><i class="ar-dot ar-dot--free"></i>空闲教室舱（纸面亮块）</span>
          <span><i class="ar-dot ar-dot--busy"></i>排课占用舱（深墨暗块）</span>
        </div>
        <div class="ar-floors" data-ar-floors></div>
      </aside>
    </div>
  `;

  const isoRoot = container.querySelector("[data-ar-iso]");
  const stage = container.querySelector("[data-ar-stage]");
  const titleEl = container.querySelector("[data-ar-title]");
  const readoutEl = container.querySelector("[data-ar-readout]");
  const bTabsEl = container.querySelector("[data-ar-btabs]");
  const explodeBtn = container.querySelector("[data-ar-explode-btn]");
  const tourBtn = container.querySelector("[data-ar-tour-btn]");
  const apartSlider = container.querySelector("[data-ar-apart]");
  const bNameEl = container.querySelector("[data-ar-bname]");
  const bKpiEl = container.querySelector("[data-ar-bkpi]");
  const floorsEl = container.querySelector("[data-ar-floors]");

  let sceneObj = null;
  let ctl = null;
  let svgs = [];
  let liveSvg = null;
  let haloEl = null;
  let VB = [0, 0, W, H];
  let view = { zoom: 1.25, cx: W / 2, cy: H / 2, y1: H * 0.72, w: W * 0.45 };

  const target = { yaw: -36, pitch: 12, apart: 0.28 };
  const drawn = { yaw: -36, pitch: 12, apart: 0.28 };
  let touring = true;
  let tourClock = 0;
  let drag = null;
  let visible = true;
  let raf = 0;
  let lastT = 0;
  let currentBuilding = "宁远楼";
  let activeFloor = null;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");

  const follow = (cur, dst, dt, tau) => (reduced.matches ? dst : dst + (cur - dst) * Math.exp(-dt / tau));

  function frameView(dt) {
    if (!liveSvg) return;
    let b;
    try {
      b = liveSvg.getBBox();
    } catch {
      return;
    }
    if (!b || !b.width) return;
    const goal = {
      zoom: Math.min(1.85, (VB[2] * 0.78) / b.width, (VB[3] * 0.76) / b.height),
      cx: b.x + b.width / 2,
      cy: b.y + b.height / 2,
      y1: b.y + b.height,
      w: b.width,
    };
    for (const key in goal) view[key] = dt ? follow(view[key], goal[key], dt, 0.24) : goal[key];
    const vw = VB[2] / view.zoom;
    const vh = VB[3] / view.zoom;
    const vbStr = `${(view.cx - vw / 2).toFixed(2)} ${(view.cy - vh / 2).toFixed(2)} ${vw.toFixed(2)} ${vh.toFixed(2)}`;
    for (const s of svgs) s.setAttribute("viewBox", vbStr);
    if (haloEl) {
      haloEl.setAttribute("cx", view.cx.toFixed(2));
      haloEl.setAttribute("cy", (view.y1 + 10 / view.zoom + 4).toFixed(2));
      haloEl.setAttribute("rx", (view.w * 0.36).toFixed(2));
      haloEl.setAttribute("ry", (view.w * 0.036 + 2).toFixed(2));
    }
  }

  function paint(dt = 0) {
    if (!ctl || !sceneObj) return;
    ctl.set({
      root: { R: sceneObj.orient(drawn.yaw, drawn.pitch, 0) },
      ...sceneObj.explodeValues(drawn.apart),
    });
    frameView(dt);
    const deg = (((drawn.yaw % 360) + 360) % 360).toFixed(0);
    const pct = Math.round(drawn.apart * 100);
    readoutEl.textContent = `${currentBuilding} · ${sceneObj.nFloors}F · APART ${pct}% · ${deg}°`;
  }

  function tick(now) {
    const dt = Math.min(0.05, lastT ? (now - lastT) / 1000 : 0.016);
    lastT = now;

    if (touring && !drag && !reduced.matches) {
      tourClock += dt;
      target.yaw = -36 + tourClock * 11;
      target.pitch = 12 + 5 * Math.sin(tourClock * 0.45);
    }

    const yawTau = drag ? 0.05 : 0.2;
    drawn.yaw = follow(drawn.yaw, target.yaw, dt, yawTau);
    drawn.pitch = follow(drawn.pitch, target.pitch, dt, yawTau);
    drawn.apart = follow(drawn.apart, target.apart, dt, 0.22);

    paint(dt);

    const moving =
      (touring && !reduced.matches) ||
      drag ||
      Math.abs(drawn.yaw - target.yaw) > 0.04 ||
      Math.abs(drawn.pitch - target.pitch) > 0.04 ||
      Math.abs(drawn.apart - target.apart) > 0.004;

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

  function mountScene(floorStats) {
    stage.replaceChildren();
    sceneObj = buildBuildingScene(floorStats);
    const halo = `<ellipse cx="${W / 2}" cy="${H * 0.74}" rx="${W * 0.18}" ry="${H * 0.024}" class="iso-halo" style="filter:blur(8px)"/>`;
    const baseSvg = k.figureSvg({ width: W, height: H, label: `${currentBuilding} 3D 剖解`, body: halo });
    const liveLayerSvg = sceneObj.turn.layerSvg("live", { width: W, height: H });
    stage.innerHTML = baseSvg + liveLayerSvg;
    ctl = TURN.mount(stage, sceneObj.turn.data, {
      onHold: () => {
        touring = false;
        updateTourBtn();
      },
    });
    svgs = [...stage.querySelectorAll("svg")];
    liveSvg = svgs[svgs.length - 1];
    haloEl = svgs[0].querySelector(".iso-halo");
    VB = [0, 0, W, H];
    paint(0);
    wake();
  }

  function updateExplodeBtn() {
    explodeBtn.textContent = target.apart > 0.5 ? "✦ 合拢建筑楼层" : "✦ 展开楼层拆解";
    apartSlider.value = String(Math.round(target.apart * 100));
  }

  function updateTourBtn() {
    tourBtn.classList.toggle("is-active", touring);
    tourBtn.textContent = touring ? "⏸ 暂停巡航" : "↻ 自动巡航";
  }

  // 拖拽 360° 轨道旋转
  stage.addEventListener("pointerdown", (e) => {
    touring = false;
    updateTourBtn();
    drag = { x: e.clientX, y: e.clientY, yaw: target.yaw, pitch: target.pitch };
    stage.setPointerCapture(e.pointerId);
    wake();
  });
  stage.addEventListener("pointermove", (e) => {
    if (!drag) return;
    target.yaw = drag.yaw + (e.clientX - drag.x) * 0.55;
    target.pitch = Math.max(-24, Math.min(48, drag.pitch + (e.clientY - drag.y) * 0.42));
    wake();
  });
  const endDrag = () => {
    drag = null;
  };
  stage.addEventListener("pointerup", endDrag);
  stage.addEventListener("pointercancel", endDrag);

  stage.addEventListener("keydown", (e) => {
    if (e.code === "Space") {
      e.preventDefault();
      target.apart = target.apart > 0.5 ? 0 : 1;
      updateExplodeBtn();
      wake();
    } else if (e.key === "ArrowLeft") {
      touring = false;
      updateTourBtn();
      target.yaw -= 24;
      wake();
    } else if (e.key === "ArrowRight") {
      touring = false;
      updateTourBtn();
      target.yaw += 24;
      wake();
    }
  });

  explodeBtn.addEventListener("click", () => {
    target.apart = target.apart > 0.5 ? 0 : 1;
    updateExplodeBtn();
    wake();
  });

  apartSlider.addEventListener("input", () => {
    target.apart = Number(apartSlider.value) / 100;
    updateExplodeBtn();
    wake();
  });

  tourBtn.addEventListener("click", () => {
    touring = !touring;
    updateTourBtn();
    wake();
  });

  const io = new IntersectionObserver((entries) => {
    visible = entries[0]?.isIntersecting ?? true;
    if (visible) wake();
  });
  io.observe(container);

  updateTourBtn();
  updateExplodeBtn();

  return {
    update({ building, buildingsList, floorStats, period }) {
      currentBuilding = building;
      titleEl.textContent = `${building} · 第 ${period} 节 3D 剖解`;
      bNameEl.textContent = building;

      const totalFree = floorStats.reduce((s, f) => s + f.free, 0);
      const totalRooms = floorStats.reduce((s, f) => s + f.total, 0);
      const pct = totalRooms ? Math.round((totalFree / totalRooms) * 100) : 0;
      bKpiEl.innerHTML = `<strong>${totalFree}</strong><span>/${totalRooms} 间空 · ${pct}%</span>`;

      // 教学楼切换按钮
      bTabsEl.innerHTML = buildingsList
        .map(
          (b) =>
            `<button type="button" class="ar-btab ${b.building === building ? "is-active" : ""}" data-bname="${b.building}">
              ${b.building}<em>${b.free}/${b.total}</em>
            </button>`
        )
        .join("");

      bTabsEl.querySelectorAll("[data-bname]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (onSelectBuilding) onSelectBuilding(btn.dataset.bname);
        });
      });

      // 右侧逐层真实教室列表（与 3D 楼层对应，从顶楼到一楼排列）
      const reversed = [...floorStats].reverse();
      if (!activeFloor || !floorStats.some((f) => f.floor === activeFloor)) {
        activeFloor = reversed[0]?.floor ?? 1;
      }

      floorsEl.innerHTML = reversed
        .map((fl) => {
          const isOpen = fl.floor === activeFloor;
          const pctFl = fl.total ? Math.round(fl.rate * 100) : 0;
          return `
            <div class="ar-floor ${isOpen ? "is-open" : ""}" data-fl="${fl.floor}">
              <button type="button" class="ar-floor__head" data-fl-toggle="${fl.floor}">
                <span class="ar-floor__badge">${fl.label}</span>
                <span class="ar-floor__bar"><i style="width:${pctFl}%"></i></span>
                <span class="ar-floor__stat">${fl.free}/${fl.total} 空</span>
              </button>
              <div class="ar-floor__rooms">
                ${fl.rooms
                  .map(
                    (r) => `
                  <button type="button" class="ar-room-pill ${r.isBusy ? "is-busy" : "is-free"}"
                    data-room-uid="${r.roomUid}"
                    title="${r.roomName}${r.seatCount ? ` (${r.seatCount}座)` : ""} · ${
                      r.isBusy ? `上课：${r.currentCourse || "有课"}` : `第${period}节空闲`
                    }">
                    <b>${r.roomName.replace(/（.*?）/g, "")}</b>
                    <span>${r.isBusy ? "上课" : "空"}</span>
                  </button>`
                  )
                  .join("")}
              </div>
            </div>
          `;
        })
        .join("");

      floorsEl.querySelectorAll("[data-fl-toggle]").forEach((btn) => {
        btn.addEventListener("click", () => {
          const fl = Number(btn.dataset.flToggle);
          activeFloor = activeFloor === fl ? null : fl;
          // 点击任意楼层自动展开 3D 拆解以方便观察
          if (activeFloor && target.apart < 0.65) {
            target.apart = 0.85;
            updateExplodeBtn();
            wake();
          }
          floorsEl.querySelectorAll(".ar-floor").forEach((el) => {
            el.classList.toggle("is-open", Number(el.dataset.fl) === activeFloor);
          });
        });
      });

      floorsEl.querySelectorAll("[data-room-uid]").forEach((btn) => {
        btn.addEventListener("click", () => {
          if (onSelectRoom) onSelectRoom(btn.dataset.roomUid);
        });
      });

      mountScene(floorStats);
    },
    onShow() {
      visible = true;
      requestAnimationFrame(() => {
        paint(0);
        wake();
      });
    },
    setTheme(theme) {
      isoRoot.dataset.theme = theme;
    },
    destroy() {
      io.disconnect();
      if (raf) cancelAnimationFrame(raf);
    },
  };
}
