/**
 * UIBE 教室空闲时间表 — 多视图路由与主应用编排器
 * - 分页路由切换（首页总览 / 查单间教室 / 按时段找空 / 3D 教学楼 / 每日数据视频）+ Hash 历史支持
 * - 星期（周一~周日）+ 教学周步进 + 日历选择三位一体日期组件，全局实时同步
 * - 串联 6 大技能引擎（Motion Design / CSS-Spring / Hairline / Anatomy / Anatomy-Reveal / Remotion）
 */

import {
  UibeDataStore,
  BUILDING_ORDER,
  busySet,
  currentPeriod,
  dateLabel,
  fmtDate,
  parseDate,
  weekNumber,
  periodRange,
  periodTime,
} from "./data-store.js";
import { MotionDirector } from "./motion-system.js";
import { mountHairlinePeriods } from "./hairline-periods.js";
import { mountAnatomyGauge } from "./anatomy-gauge.js";
import { mountAnatomyRevealBuilding } from "./anatomy-reveal-building.js";
import { mountRemotionReel } from "./remotion-reel.js";

const $ = (sel) => document.querySelector(sel);
const VALID_VIEWS = ["overview", "room-inspector", "free-finder", "dissection", "remotion-studio"];
const WK_NAMES = ["周一", "周二", "周三", "周四", "周五", "周六", "周日"];

/** 计算指定日期所在教学周的周一至周日（7 个 YYYY-MM-DD） */
function getWeekDates(dateStr) {
  const d = parseDate(dateStr);
  const dow = (d.getDay() + 6) % 7; // 周一 = 0, 周日 = 6
  const mon = new Date(d.getFullYear(), d.getMonth(), d.getDate() - dow);
  const out = [];
  for (let i = 0; i < 7; i++) {
    const cur = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + i);
    out.push({
      date: fmtDate(cur),
      label: WK_NAMES[i],
      short: `${cur.getMonth() + 1}/${cur.getDate()}`,
      isWeekend: i >= 5,
    });
  }
  return out;
}

function clampDate(dateStr, minDate, maxDate) {
  if (dateStr < minDate) return minDate;
  if (dateStr > maxDate) return maxDate;
  return dateStr;
}

async function bootstrap() {
  const store = new UibeDataStore();
  const motion = new MotionDirector();
  await store.init();

  const minDate = store.term.start || "2026-09-07";
  const maxDate = "2026-12-27"; // 快照覆盖的最后一天
  const defaultDate = await store.pickDefaultDate();

  const initialHash = location.hash.replace(/^#/, "");
  const state = {
    view: VALID_VIEWS.includes(initialHash) ? initialHash : "overview",
    theme: "light",
    date: defaultDate,
    period: currentPeriod(store.periods),
    building: "宁远楼",
    roomBuildingFilter: "",
    roomUid: "",
    finderFrom: 3,
    finderTo: 4,
    finderBuilding: "",
    finderMinSeats: 0,
    finderQuery: "",
    dayData: null,
  };

  const defaultRoomObj =
    store.rooms.find((r) => r.roomName === "博109") ||
    store.rooms.find((r) => !r.roomName.includes("手动") && !r.roomName.includes("默认")) ||
    store.rooms[0];
  state.roomUid = defaultRoomObj ? defaultRoomObj.roomUid : "";

  // ---------------- 挂载 6 大技能组件 ----------------
  const hairline = mountHairlinePeriods($("#hairline-mount"), {
    onSelectPeriod: (p) => setGlobalPeriod(p),
  });

  const anatomyGauge = mountAnatomyGauge($("#anatomy-gauge-mount"), {
    onSelectPeriod: (p) => setGlobalPeriod(p),
  });

  const building3D = mountAnatomyRevealBuilding($("#anatomy-reveal-mount"), {
    onSelectBuilding: (b) => {
      state.building = b;
      refreshBuilding3D();
    },
    onSelectRoom: (uid) => {
      jumpToRoom(uid);
    },
  });

  const remotionReel = mountRemotionReel($("#remotion-mount"));

  // 悬浮 Motion + CSS-Spring 调参抽屉
  const labDrawer = $("#motion-lab-drawer");
  motion.mountLab(labDrawer);
  $("#btn-motion-lab").addEventListener("click", () => {
    const open = !labDrawer.classList.contains("is-open");
    labDrawer.classList.toggle("is-open", open);
    labDrawer.setAttribute("aria-hidden", String(!open));
  });
  labDrawer.querySelector("[data-mlab-close]").addEventListener("click", () => {
    labDrawer.classList.remove("is-open");
    labDrawer.setAttribute("aria-hidden", "true");
  });

  // ---------------- 多视图路由切换（跳转效果 + Motion Design 转场） ----------------
  function navigate(nextView, { pushHash = true, animate = true } = {}) {
    if (!VALID_VIEWS.includes(nextView)) nextView = "overview";
    state.view = nextView;

    if (pushHash && location.hash !== `#${nextView}`) {
      history.pushState(null, "", `#${nextView}`);
    }

    document.querySelectorAll(".view[data-view]").forEach((sec) => {
      const active = sec.dataset.view === nextView;
      sec.hidden = !active;
      sec.classList.toggle("is-active", active);
    });

    document.querySelectorAll(".nav__btn[data-route]").forEach((btn) => {
      const active = btn.dataset.route === nextView;
      btn.classList.toggle("is-active", active);
      btn.setAttribute("aria-current", active ? "page" : "false");
    });

    window.scrollTo({ top: 0, behavior: "instant" });

    // 视图切换后的按需重绘与 Motion Design 转场入场
    const activeEl = document.querySelector(`.view[data-view="${nextView}"]`);
    if (animate && activeEl && !motion.reduced && window.gsap) {
      window.gsap.fromTo(
        activeEl,
        { y: 14, opacity: 0 },
        { y: 0, opacity: 1, duration: 0.34, ease: "power3.out", clearProps: "transform,opacity" }
      );
    }

    if (nextView === "dissection") {
      building3D.onShow();
    } else if (nextView === "room-inspector") {
      anatomyGauge.setPeriod(state.period);
    } else if (nextView === "remotion-studio") {
      refreshRemotion();
    }
  }

  // 绑定所有带 data-route 的按钮和链接
  document.addEventListener("click", (e) => {
    const trigger = e.target.closest("[data-route]");
    if (!trigger) return;
    e.preventDefault();
    navigate(trigger.dataset.route);
  });

  window.addEventListener("hashchange", () => {
    const target = location.hash.replace(/^#/, "");
    if (VALID_VIEWS.includes(target) && target !== state.view) {
      navigate(target, { pushHash: false });
    }
  });

  // ---------------- 星期（周一~周日）+ 教学周 + 日历选择器 ----------------
  function setGlobalDate(nextDate) {
    const clamped = clampDate(nextDate, minDate, maxDate);
    if (clamped === state.date && state.dayData !== null) return;
    state.date = clamped;
    refreshAllForDate();
  }

  function shiftWeek(deltaWeeks) {
    const d = parseDate(state.date);
    d.setDate(d.getDate() + deltaWeeks * 7);
    setGlobalDate(fmtDate(d));
  }

  function renderWeekdayBars() {
    const wk = weekNumber(state.date, minDate);
    const days = getWeekDates(state.date);

    document.querySelectorAll("[data-weekday-bar]").forEach((bar) => {
      bar.innerHTML = `
        <div class="weekday-bar__week" role="group" aria-label="切换教学周">
          <button type="button" class="mini-btn" data-wk-prev title="上一周">‹ 上周</button>
          <span class="weekday-bar__wklabel">第 ${wk} 周</span>
          <button type="button" class="mini-btn" data-wk-next title="下一周">下周 ›</button>
        </div>
        <div class="weekday-bar__days" role="group" aria-label="选择星期">
          ${days
            .map((d) => {
              const disabled = d.date < minDate || d.date > maxDate;
              const isAct = d.date === state.date;
              return `<button type="button" class="wk-pill${isAct ? " is-active" : ""}${
                d.isWeekend ? " is-weekend" : ""
              }" data-pick-date="${d.date}" ${disabled ? "disabled" : ""}>
                <b>${d.label}</b>
                <span>${d.short}</span>
              </button>`;
            })
            .join("")}
        </div>
        <label class="weekday-bar__picker">
          <span>日历</span>
          <input type="date" min="${minDate}" max="${maxDate}" value="${state.date}" data-pick-input>
        </label>
      `;

      bar.querySelector("[data-wk-prev]").addEventListener("click", () => shiftWeek(-1));
      bar.querySelector("[data-wk-next]").addEventListener("click", () => shiftWeek(1));
      bar.querySelectorAll("[data-pick-date]").forEach((btn) => {
        btn.addEventListener("click", () => setGlobalDate(btn.dataset.pickDate));
      });
      bar.querySelector("[data-pick-input]").addEventListener("change", (e) => {
        if (e.target.value) setGlobalDate(e.target.value);
      });
    });
  }

  // ---------------- 初始化节次与楼宇下拉框 ----------------
  const periodSel = $("#global-period");
  const finderFromSel = $("#finder-from");
  const finderToSel = $("#finder-to");
  store.periods.forEach((p) => {
    const label = `第 ${p.i} 节 · ${p.start}`;
    [periodSel, finderFromSel, finderToSel].forEach((sel) => {
      const opt = document.createElement("option");
      opt.value = String(p.i);
      opt.textContent = label;
      sel.appendChild(opt);
    });
  });
  periodSel.value = String(state.period);
  finderFromSel.value = String(state.finderFrom);
  finderToSel.value = String(state.finderTo);

  function populateBuildingSelect(sel) {
    sel.replaceChildren();
    const all = document.createElement("option");
    all.value = "";
    all.textContent = `全部教学楼（${store.rooms.length} 间）`;
    sel.appendChild(all);
    for (const b of BUILDING_ORDER) {
      const count = store.rooms.filter((r) => r.building === b).length;
      if (!count) continue;
      const opt = document.createElement("option");
      opt.value = b;
      opt.textContent = `${b}（${count} 间）`;
      sel.appendChild(opt);
    }
  }
  populateBuildingSelect($("#room-sel-building"));
  populateBuildingSelect($("#finder-building"));

  function populateRoomSelect(query = "") {
    const sel = $("#room-sel-room");
    const q = query.trim().toLowerCase();
    const list = store.rooms.filter((r) => {
      if (state.roomBuildingFilter && r.building !== state.roomBuildingFilter) return false;
      if (q && !r.roomName.toLowerCase().includes(q) && !r.building.toLowerCase().includes(q)) return false;
      return true;
    });
    sel.replaceChildren();
    const groups = new Map();
    for (const r of list) {
      if (!groups.has(r.building)) groups.set(r.building, []);
      groups.get(r.building).push(r);
    }
    for (const [b, rs] of groups) {
      const og = document.createElement("optgroup");
      og.label = b;
      for (const r of rs) {
        const opt = document.createElement("option");
        opt.value = r.roomUid;
        opt.textContent = `${r.roomName}${r.seatCount ? ` · ${r.seatCount} 座` : ""}`;
        og.appendChild(opt);
      }
      sel.appendChild(og);
    }
    if (list.length && !list.some((r) => r.roomUid === state.roomUid)) {
      state.roomUid = list[0].roomUid;
    }
    sel.value = state.roomUid;
  }
  populateRoomSelect();

  // ---------------- 渲染各视图 ----------------
  function refreshOverview() {
    const stats = store.getPeriodStats(state.dayData);
    const cur = stats[state.period - 1] || stats[0];
    const peak = stats.reduce((best, s) => (s.free > best.free ? s : best), stats[0]);
    const wk = weekNumber(state.date, minDate);

    $("#hero-week-badge").textContent = `第 ${wk} 教学周 · ${dateLabel(state.date)}`;
    $("#hero-summary").innerHTML = `${dateLabel(state.date)} 第 <strong>${state.period}</strong> 节（${
      cur.meta.start
    }–${cur.meta.end}），全校 <strong>${cur.free} / ${store.rooms.length}</strong> 间教室空闲可自习；全天峰值在第 <strong>${
      peak.period
    }</strong> 节（${peak.free} 间空）。`;

    $("#kpi-now-free").textContent = String(cur.free);
    $("#kpi-now-sub").textContent = `第 ${state.period} 节 · 占比 ${Math.round(cur.rate * 100)}%`;
    $("#kpi-peak-period").textContent = `第 ${peak.period} 节`;
    $("#kpi-peak-sub").textContent = `${peak.free} 间空 · ${peak.meta.start}`;
    $("#strip-overview-meta").textContent = `${dateLabel(state.date)} · 点击柱条同步全局`;

    const barsEl = $("#overview-bars");
    barsEl.replaceChildren();
    const maxFree = Math.max(...stats.map((s) => s.free), 1);
    stats.forEach((s) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className =
        "ov-bar" +
        (s.period === state.period ? " is-active" : "") +
        (s.period === peak.period ? " is-peak" : "");
      btn.title = `第 ${s.period} 节 ${s.meta.start}–${s.meta.end} · ${s.free} 间空闲`;
      btn.innerHTML = `
        <span class="ov-bar__n">${s.free}</span>
        <span class="ov-bar__track"><span class="ov-bar__fill" style="height:${Math.max(
          8,
          Math.round((s.free / maxFree) * 100)
        )}%"></span></span>
        <span class="ov-bar__p">${s.period}</span>
      `;
      btn.addEventListener("click", () => setGlobalPeriod(s.period));
      barsEl.appendChild(btn);
    });

    hairline.updateData(stats, state.period);
  }

  function refreshBuilding3D() {
    const bStats = store.getBuildingStats(state.dayData, state.period);
    const flStats = store.getFloorStats(state.dayData, state.building, state.period);
    building3D.update({
      building: state.building,
      buildingsList: bStats,
      floorStats: flStats,
      period: state.period,
    });
  }

  async function refreshRoomInspector() {
    const room = store.roomByUid.get(state.roomUid);
    if (!room) return;
    const { lessons, source } = await store.loadRoomDay(room.roomUid, state.date);

    $("#room-title").textContent = `${room.roomName}`;
    $("#room-subtitle").textContent = `${room.building} · ${room.floor}F${
      room.seatCount ? ` · ${room.seatCount} 座` : ""
    } · ${dateLabel(state.date)}`;

    const sourceMap = {
      live: "实时数据：刚自教务系统读取",
      cache: `离线快照：${store.meta?.generatedAt || "2026-11-10"} 采集`,
      expired: "教务会话过期，已自动降级为离线快照",
      none: "当日暂无排课快照，请切换教学日",
    };
    $("#room-source-note").textContent = sourceMap[source] || "";

    anatomyGauge.updateRoom({ room, lessons: lessons || [], period: state.period });

    const pMap = new Map();
    (lessons || []).forEach((l) => {
      for (let i = l.startIdx; i <= l.endIdx; i++) pMap.set(i, l);
    });

    const freeCount = 13 - pMap.size;
    const freePct = Math.round((freeCount / 13) * 100);
    $("#room-rate-badge").textContent = `${freePct}% 空闲 (${freeCount}/13节)`;

    const stripEl = $("#room-strip");
    stripEl.replaceChildren();
    store.periods.forEach((p) => {
      const l = pMap.get(p.i);
      const cell = document.createElement("button");
      cell.type = "button";
      cell.className = "slot-cell" + (l ? " is-busy" : "") + (p.i === state.period ? " is-active" : "");
      cell.textContent = String(p.i);
      cell.title = `第 ${p.i} 节 ${p.start}–${p.end} · ${l ? l.course : "空闲"}`;
      cell.addEventListener("click", () => setGlobalPeriod(p.i));
      stripEl.appendChild(cell);
    });

    const freeBox = $("#room-free-list");
    freeBox.replaceChildren();
    const streaks = store.getFreeStreaks(new Set(pMap.keys()));
    if (!streaks.length) {
      freeBox.innerHTML = `<p class="calm-msg">这间教室当日 13 节满课，暂无空闲时段。</p>`;
    } else {
      streaks.forEach(([lo, hi]) => {
        const div = document.createElement("div");
        div.className = "free-chip";
        div.innerHTML = `<span>${periodRange(lo, hi)}</span><i>${periodTime(store.periods, lo, hi)}</i>`;
        freeBox.appendChild(div);
      });
    }

    const busyBox = $("#room-busy-list");
    busyBox.replaceChildren();
    if (!lessons || !lessons.length) {
      busyBox.innerHTML = `<p class="calm-msg"><strong>全天空闲</strong> · 13 节均无排课记录。</p>`;
    } else {
      lessons.forEach((l) => {
        const row = document.createElement("div");
        row.className = "lesson-row";
        row.innerHTML = `
          <div class="lesson-row__top">
            <span>${periodRange(l.startIdx, l.endIdx)}</span>
            <span>${periodTime(store.periods, l.startIdx, l.endIdx)}</span>
          </div>
          <div class="lesson-row__course">${l.course}</div>
          <div class="lesson-row__meta">${l.teacher ? `教师：${l.teacher}` : ""}${
          l.studentCount ? ` · ${l.studentCount} 人` : ""
        }</div>
        `;
        busyBox.appendChild(row);
      });
    }

    if (state.view === "room-inspector") {
      motion.staggerReveal(freeBox.children, { y: 8 });
      motion.staggerReveal(busyBox.children, { y: 8 });
    }

    // 强化版新增：异步渲染本周 7×13 教室全景热力矩阵
    renderRoomWeekMatrix(room);
  }

  async function renderRoomWeekMatrix(room) {
    const box = $("#room-week-matrix");
    if (!box || !room) return;
    const weekDays = getWeekDates(state.date);
    const dayObjs = await Promise.all(
      weekDays.map((d) => (d.date >= minDate && d.date <= maxDate ? store.loadDay(d.date) : Promise.resolve(null)))
    );
    // 防止异步竞态
    if (state.roomUid !== room.roomUid) return;

    box.replaceChildren();
    const head = document.createElement("div");
    head.className = "wm-row wm-row--head";
    head.innerHTML = `<span></span>${store.periods.map((p) => `<span>${p.i}</span>`).join("")}`;
    box.appendChild(head);

    weekDays.forEach((d, idx) => {
      const row = document.createElement("div");
      row.className = "wm-row";
      const daySpan = document.createElement("span");
      daySpan.className = "wm-day" + (d.date === state.date ? " is-today" : "");
      daySpan.textContent = d.label;
      row.appendChild(daySpan);

      const blocks = dayObjs[idx] ? dayObjs[idx][room.roomUid] || [] : [];
      const bSet = busySet(blocks);
      store.periods.forEach((p) => {
        const isBusy = bSet.has(p.i);
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className =
          "wm-cell " +
          (isBusy ? "is-busy" : "is-free") +
          (d.date === state.date && p.i === state.period ? " is-active" : "");
        btn.title = `${d.label} (${d.short}) 第 ${p.i} 节 · ${isBusy ? "排课占用" : "空闲"}`;
        btn.addEventListener("click", () => {
          state.period = p.i;
          periodSel.value = String(p.i);
          if (d.date !== state.date) {
            setGlobalDate(d.date);
          } else {
            setGlobalPeriod(p.i);
          }
        });
        row.appendChild(btn);
      });
      box.appendChild(row);
    });
  }

  function refreshFreeFinder() {
    let lo = state.finderFrom;
    let hi = state.finderTo;
    if (lo > hi) [lo, hi] = [hi, lo];

    const list = store.findFreeRooms(state.dayData, lo, hi, {
      building: state.finderBuilding,
      minSeats: state.finderMinSeats,
      query: state.finderQuery,
    });

    const summaryEl = $("#finder-summary");
    summaryEl.innerHTML = `
      <div><strong>${list.length}</strong>间教室在 <b>${periodRange(lo, hi)}</b>（${periodTime(
      store.periods,
      lo,
      hi
    )}）整段空闲 · ${dateLabel(state.date)}</div>
      <span class="source-note">点击任意教室卡片直接跳转至「查单间教室」</span>
    `;

    const resEl = $("#finder-results");
    resEl.replaceChildren();
    if (!list.length) {
      resEl.innerHTML = `<div class="f-group"><p class="calm-msg">当前筛选条件下没有整段空闲教室，试试换一天或调整节次范围。</p></div>`;
      return;
    }

    const groups = new Map();
    for (const r of list) {
      if (!groups.has(r.building)) groups.set(r.building, []);
      groups.get(r.building).push(r);
    }

    const allChips = [];
    for (const [b, rs] of groups) {
      const card = document.createElement("div");
      card.className = "f-group";
      card.innerHTML = `<div class="f-group__head"><h3>${b}</h3><span>${rs.length} 间可用</span></div>`;
      const chips = document.createElement("div");
      chips.className = "f-chips";
      for (const r of rs) {
        const btn = document.createElement("button");
        btn.type = "button";
        btn.className = "f-chip";
        btn.innerHTML = `${r.roomName}${r.seatCount ? `<i>${r.seatCount}座</i>` : ""}`;
        btn.addEventListener("click", () => jumpToRoom(r.roomUid));
        chips.appendChild(btn);
        allChips.push(btn);
      }
      card.appendChild(chips);
      resEl.appendChild(card);
    }

    if (state.view === "free-finder") {
      motion.staggerReveal(allChips.slice(0, 60), { y: 8, maxBudgetMs: 320 });
    }
  }

  function refreshRemotion() {
    const pStats = store.getPeriodStats(state.dayData);
    const bStats = store.getBuildingStats(state.dayData, state.period);
    const best = store.getBestStudyRoom(state.dayData, state.period);
    remotionReel.updateData({
      date: state.date,
      dateText: dateLabel(state.date),
      week: weekNumber(state.date, minDate),
      period: state.period,
      totalRooms: store.rooms.length,
      periodStats: pStats,
      buildingStats: bStats,
      bestRoom: best,
    });
  }

  async function refreshAllForDate() {
    renderWeekdayBars();
    state.dayData = await store.loadDay(state.date);
    refreshOverview();
    refreshBuilding3D();
    await refreshRoomInspector();
    refreshFreeFinder();
    refreshRemotion();
  }

  function setGlobalPeriod(p) {
    if (p < 1 || p > 13) return;
    state.period = p;
    periodSel.value = String(p);
    refreshOverview();
    refreshBuilding3D();
    anatomyGauge.setPeriod(p);
    document.querySelectorAll("#room-strip .slot-cell").forEach((el, idx) => {
      el.classList.toggle("is-active", idx + 1 === p);
    });
    refreshRemotion();
  }

  function jumpToRoom(roomUid) {
    const r = store.roomByUid.get(roomUid);
    if (!r) return;
    state.roomBuildingFilter = "";
    $("#room-sel-building").value = "";
    $("#room-search").value = "";
    state.roomUid = roomUid;
    populateRoomSelect();
    refreshRoomInspector();
    navigate("room-inspector");
  }

  // ---------------- 事件绑定 ----------------
  periodSel.addEventListener("change", () => setGlobalPeriod(Number(periodSel.value)));

  $("#room-sel-building").addEventListener("change", (e) => {
    state.roomBuildingFilter = e.target.value;
    populateRoomSelect($("#room-search").value);
    refreshRoomInspector();
  });
  $("#room-sel-room").addEventListener("change", (e) => {
    state.roomUid = e.target.value;
    refreshRoomInspector();
  });
  $("#room-search").addEventListener("input", (e) => {
    populateRoomSelect(e.target.value);
    refreshRoomInspector();
  });

  $("#finder-form").addEventListener("submit", (e) => e.preventDefault());
  finderFromSel.addEventListener("change", () => {
    state.finderFrom = Number(finderFromSel.value);
    refreshFreeFinder();
  });
  finderToSel.addEventListener("change", () => {
    state.finderTo = Number(finderToSel.value);
    refreshFreeFinder();
  });
  $("#finder-building").addEventListener("change", (e) => {
    state.finderBuilding = e.target.value;
    refreshFreeFinder();
  });
  $("#finder-seats").addEventListener("change", (e) => {
    state.finderMinSeats = Number(e.target.value);
    refreshFreeFinder();
  });
  $("#finder-query").addEventListener("input", (e) => {
    state.finderQuery = e.target.value;
    refreshFreeFinder();
  });

  // 主题切换（明确文字标签：深色 ↔ 浅色）
  const themeBtn = $("#btn-theme");
  themeBtn.addEventListener("click", () => {
    state.theme = state.theme === "light" ? "dark" : "light";
    document.documentElement.dataset.theme = state.theme;
    themeBtn.textContent = state.theme === "light" ? "◐ 深色" : "☀ 浅色";
    hairline.setTheme(state.theme);
    anatomyGauge.setTheme(state.theme);
    building3D.setTheme(state.theme);
    remotionReel.setTheme(state.theme);
  });

  // ---------------- 强化版新增：一键 5 幕自动演示导览 ----------------
  const demoBtn = $("#btn-demo-tour");
  const demoDock = $("#demo-dock");
  const demoStepEl = $("#demo-step");
  const demoTextEl = $("#demo-text");
  const DEMO_BEATS = [
    {
      view: "overview",
      text: "Skill 04 /hairline · 首页总览与 13 节等轴测动态线条装置",
      action: () => {
        const t = document.querySelector("[data-hl-tour]");
        if (t && t.textContent.includes("播放")) t.click();
      },
    },
    {
      view: "dissection",
      text: "Skill 06 /anatomy-reveal · 宁远楼 8 层 3D 凸多面体自动爆炸拆解",
      action: () => {
        setTimeout(() => {
          const b = document.querySelector("[data-ar-explode-btn]");
          if (b && b.textContent.includes("展开")) b.click();
        }, 420);
      },
    },
    {
      view: "room-inspector",
      text: "Skill 05 /anatomy · 60+ 零件机械监测台 + 本周 7×13 全景矩阵",
      action: () => {
        setGlobalPeriod(3);
      },
    },
    {
      view: "free-finder",
      text: "Skill 01 & 02 Motion/Spring · 星期 × 节次反向检索空教室",
      action: () => {},
    },
    {
      view: "remotion-studio",
      text: "Skill 03 Remotion · 30fps 可编程每日态势 10s 短片自动播放",
      action: () => {
        const play = document.querySelector("[data-rm-restart]");
        if (play) play.click();
      },
    },
  ];
  let demoIdx = -1;
  let demoTimer = 0;

  function stopDemo() {
    demoIdx = -1;
    clearTimeout(demoTimer);
    demoDock.hidden = true;
    demoBtn.classList.remove("is-active");
    demoBtn.textContent = "▶ 演示";
  }

  function runDemoBeat(idx) {
    clearTimeout(demoTimer);
    if (idx >= DEMO_BEATS.length) {
      stopDemo();
      return;
    }
    demoIdx = idx;
    const beat = DEMO_BEATS[idx];
    demoDock.hidden = false;
    demoStepEl.textContent = `${idx + 1}/${DEMO_BEATS.length}`;
    demoTextEl.textContent = beat.text;
    navigate(beat.view);
    beat.action();
    demoTimer = setTimeout(() => runDemoBeat(idx + 1), 5200);
  }

  demoBtn.addEventListener("click", () => {
    if (demoIdx >= 0) {
      stopDemo();
    } else {
      demoBtn.classList.add("is-active");
      demoBtn.textContent = "■ 演示中";
      runDemoBeat(0);
    }
  });
  $("#demo-next").addEventListener("click", () => runDemoBeat(demoIdx + 1));
  $("#demo-stop").addEventListener("click", stopDemo);

  // ---------------- 首屏加载 ----------------
  await refreshAllForDate();
  navigate(state.view, { pushHash: false, animate: false });

  motion.countUp($("#kpi-rooms"), store.rooms.length || 211, { duration: 0.85 });
  motion.countUp($("#kpi-lessons"), store.meta?.stats?.lessonInstances || 43795, { duration: 1.05 });
  motion.staggerReveal(document.querySelectorAll(".hero-copy h1, .hero-lead, .kpi-card, .portal-card"), {
    y: 16,
    maxBudgetMs: 340,
  });
}

bootstrap();
