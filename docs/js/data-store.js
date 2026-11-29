/**
 * UIBE 教室空闲时间表 — 核心数据引擎
 * 忠实还原 4gcy6tzy6n-coder/system 三级兜底逻辑：
 * ① /api/* (本地 server.js 直连教务实时接口)
 * ② data/* (112 天离线快照，211 间实体教室，43,795 条课次)
 * ③ 内置 13 节作息表
 */

export const DEFAULT_PERIODS = [
  { i: 1, start: "08:00", end: "08:45", block: "上午" },
  { i: 2, start: "08:46", end: "09:30", block: "上午" },
  { i: 3, start: "09:50", end: "10:35", block: "上午" },
  { i: 4, start: "10:36", end: "11:20", block: "上午" },
  { i: 5, start: "11:25", end: "12:10", block: "上午" },
  { i: 6, start: "13:30", end: "14:15", block: "下午" },
  { i: 7, start: "14:16", end: "15:00", block: "下午" },
  { i: 8, start: "15:20", end: "16:05", block: "下午" },
  { i: 9, start: "16:06", end: "16:50", block: "下午" },
  { i: 10, start: "16:55", end: "17:40", block: "下午" },
  { i: 11, start: "18:30", end: "19:15", block: "晚上" },
  { i: 12, start: "19:16", end: "20:00", block: "晚上" },
  { i: 13, start: "20:05", end: "20:50", block: "晚上" },
];

export const DEFAULT_TERM = {
  start: "2026-09-07",
  end: "2026-12-27",
  fullEnd: "2027-01-08",
  name: "2026-2027-1",
};

export const WEEKDAYS = ["日", "一", "二", "三", "四", "五", "六"];
const BUILDING_ALIAS = { "宁": "宁远楼" };

export const BUILDING_ORDER = ["宁远楼", "新求索楼", "博学楼", "知行楼", "诚信楼"];

export const BUILDING_META = {
  宁远楼: { code: "NY", en: "Ningyuan Hall", floors: [1, 2, 3, 4, 5, 6, 7, 8], wings: 2 },
  新求索楼: { code: "QS", en: "Qiusuo Hall", floors: [1, 2, 3, 4, 5, 6, 7], wings: 2 },
  博学楼: { code: "BX", en: "Boxue Hall", floors: [1, 2, 3, 4], wings: 1 },
  知行楼: { code: "ZX", en: "Zhixing Hall", floors: [2, 3, 4, 5], wings: 1 },
  诚信楼: { code: "CX", en: "Chengxin Hall", floors: [1, 2], wings: 1 },
};

export function pad2(n) {
  return String(n).padStart(2, "0");
}

export function fmtDate(d) {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`;
}

export function parseDate(s) {
  const [y, m, d] = s.split("-").map(Number);
  return new Date(y, m - 1, d);
}

export function dateLabel(s) {
  const d = parseDate(s);
  return `${d.getMonth() + 1} 月 ${d.getDate()} 日 · 周${WEEKDAYS[d.getDay()]}`;
}

export function weekNumber(s, termStart = DEFAULT_TERM.start) {
  const days = (parseDate(s) - parseDate(termStart)) / 86400000;
  return Math.min(18, Math.max(1, Math.floor(days / 7) + 1));
}

export function extractFloor(roomName) {
  const m = String(roomName).match(/(\d)(\d{2})/);
  return m ? Number(m[1]) : 1;
}

export function periodRange(lo, hi) {
  return lo === hi ? `第 ${lo} 节` : `第 ${lo}–${hi} 节`;
}

export function periodTime(periods, lo, hi) {
  const a = periods[lo - 1];
  const b = periods[hi - 1];
  return a && b ? `${a.start}–${b.end}` : "";
}

export function currentPeriod(periods = DEFAULT_PERIODS) {
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  for (const p of periods) {
    const sh = Number(p.start.slice(0, 2)) * 60 + Number(p.start.slice(3));
    const eh = Number(p.end.slice(0, 2)) * 60 + Number(p.end.slice(3));
    if (mins >= sh && mins <= eh) return p.i;
  }
  return 3; // 默认展示上午黄金时段第 3 节，便于直观体验
}

export function blockToLesson(b) {
  return {
    startIdx: b[0],
    endIdx: b[1],
    course: b[2] || "排课占用",
    teacher: b[3] || "",
    classes: b[4] || "",
    studentCount: b[5] || 0,
  };
}

export function busySet(blocks) {
  const set = new Set();
  if (!blocks) return set;
  for (const b of blocks) {
    for (let p = b[0]; p <= b[1]; p++) set.add(p);
  }
  return set;
}

export class UibeDataStore {
  constructor() {
    this.periods = DEFAULT_PERIODS.slice();
    this.term = { ...DEFAULT_TERM };
    this.meta = null;
    this.rooms = [];
    this.roomByUid = new Map();
    this.dayCache = new Map();
    this.liveAvailable = false;
    this.dataSource = "cache";
  }

  async jget(url) {
    const r = await fetch(url, { cache: "no-store" });
    if (!r.ok) throw new Error(`${url} -> ${r.status}`);
    return r.json();
  }

  normalizeRooms(list) {
    return list
      .filter((r) => !r.roomName.includes("虚拟") && !r.roomName.includes("线上"))
      .map((r) => {
        const building = BUILDING_ALIAS[r.building] || r.building;
        return {
          ...r,
          building,
          floor: extractFloor(r.roomName),
        };
      })
      .sort((a, b) => {
        const bi = BUILDING_ORDER.indexOf(a.building) - BUILDING_ORDER.indexOf(b.building);
        if (bi !== 0) return bi;
        if (a.floor !== b.floor) return a.floor - b.floor;
        return a.roomName.localeCompare(b.roomName, "zh-CN", { numeric: true });
      });
  }

  async init() {
    // 1. 尝试本地实时 API（当运行在原仓库 server.js 默认 8787 端口或带 ?live=1 时启用，避免静态预览 404 噪音）
    const shouldTryLive =
      (location.hostname === "127.0.0.1" || location.hostname === "localhost") &&
      (location.port === "8787" || new URLSearchParams(location.search).get("live") === "1");
    if (shouldTryLive) {
      try {
        const s = await this.jget("/api/state");
        if (s && s.periods) {
          this.liveAvailable = true;
          this.dataSource = "live";
          this.periods = s.periods.map((p, idx) => ({
            ...DEFAULT_PERIODS[idx],
            ...p,
          }));
          if (s.term) this.term = { ...this.term, ...s.term };
        }
      } catch {
        this.liveAvailable = false;
      }
    }

    // 2. 加载离线快照 meta.json + rooms.json
    try {
      const m = await this.jget("data/meta.json");
      this.meta = m;
      if (m.periods?.length) {
        this.periods = m.periods.map((p, idx) => ({
          ...DEFAULT_PERIODS[idx],
          ...p,
        }));
      }
      if (m.term) this.term = { ...this.term, ...m.term };
    } catch {
      /* 使用内置作息表 */
    }

    try {
      const rawRooms = this.liveAvailable
        ? (await this.jget("/api/rooms")).rooms
        : await this.jget("data/rooms.json");
      this.rooms = this.normalizeRooms(rawRooms || []);
      this.roomByUid = new Map(this.rooms.map((r) => [r.roomUid, r]));
    } catch {
      this.rooms = [];
    }

    return this;
  }

  async loadDay(date) {
    if (this.dayCache.has(date)) return this.dayCache.get(date);
    try {
      const day = await this.jget(`data/days/${date}.json`);
      this.dayCache.set(date, day);
      return day;
    } catch {
      this.dayCache.set(date, null);
      return null;
    }
  }

  async loadRoomDay(roomUid, date) {
    const day = await this.loadDay(date);
    let lessons = day ? (day[roomUid] || []).map(blockToLesson) : null;
    let source = lessons === null ? "none" : "cache";

    if (this.liveAvailable) {
      try {
        const live = await this.jget(
          `/api/day?roomUid=${encodeURIComponent(roomUid)}&date=${encodeURIComponent(date)}`
        );
        if (live?.lessons) {
          lessons = live.lessons;
          source = "live";
        } else if (live?.source === "expired") {
          source = "expired";
        }
      } catch {
        /* 保持快照 */
      }
    }

    return { lessons, source };
  }

  /** 挑选一个有丰富排课数据的默认上课日（如果今天是周末/无数据，自动跳到最近上课日） */
  async pickDefaultDate() {
    const candidates = ["2026-11-30", "2026-11-27", "2026-11-11", "2026-11-10"];
    const today = fmtDate(new Date());
    if (today >= this.term.start && today <= this.term.end) {
      const day = await this.loadDay(today);
      if (day && Object.keys(day).length > 30) return today;
    }
    for (const c of candidates) {
      const day = await this.loadDay(c);
      if (day && Object.keys(day).length > 30) return c;
    }
    return "2026-11-11";
  }

  /** 按 13 节统计全校空闲教室数量 */
  getPeriodStats(day) {
    const total = this.rooms.length || 211;
    return this.periods.map((p) => {
      if (!day) return { period: p.i, free: total, busy: 0, rate: 1, meta: p };
      let free = 0;
      for (const r of this.rooms) {
        if (!busySet(day[r.roomUid]).has(p.i)) free++;
      }
      return {
        period: p.i,
        free,
        busy: total - free,
        rate: total ? free / total : 0,
        meta: p,
      };
    });
  }

  /** 按教学楼统计某节次空闲率 */
  getBuildingStats(day, period) {
    const map = new Map();
    for (const b of BUILDING_ORDER) {
      map.set(b, { building: b, total: 0, free: 0, busy: 0, rooms: [] });
    }
    for (const r of this.rooms) {
      if (!map.has(r.building)) {
        map.set(r.building, { building: r.building, total: 0, free: 0, busy: 0, rooms: [] });
      }
      const entry = map.get(r.building);
      const isBusy = day ? busySet(day[r.roomUid]).has(period) : false;
      entry.total++;
      if (isBusy) entry.busy++;
      else entry.free++;
      entry.rooms.push({ ...r, isBusy, blocks: day ? day[r.roomUid] || [] : [] });
    }
    return [...map.values()]
      .filter((x) => x.total > 0)
      .map((x) => ({ ...x, rate: x.total ? x.free / x.total : 0 }));
  }

  /** 按教学楼的每一层统计空闲情况（驱动 Anatomy-Reveal 3D 教学楼拆解） */
  getFloorStats(day, building, period) {
    const meta = BUILDING_META[building] || { floors: [1, 2, 3, 4] };
    const bRooms = this.rooms.filter((r) => r.building === building);
    const floorsSet = new Set(meta.floors);
    for (const r of bRooms) floorsSet.add(r.floor);
    const floors = [...floorsSet].sort((a, b) => a - b);

    return floors.map((fl) => {
      const rooms = bRooms
        .filter((r) => r.floor === fl)
        .map((r) => {
          const blocks = day ? day[r.roomUid] || [] : [];
          const busy = busySet(blocks);
          const currentBlock = blocks.find((b) => period >= b[0] && period <= b[1]);
          return {
            ...r,
            isBusy: busy.has(period),
            busyCount: busy.size,
            freeCount: 13 - busy.size,
            currentCourse: currentBlock ? currentBlock[2] : null,
            currentTeacher: currentBlock ? currentBlock[3] : null,
          };
        });
      const free = rooms.filter((r) => !r.isBusy).length;
      const total = rooms.length;
      return {
        floor: fl,
        label: `${fl}F`,
        total,
        free,
        busy: total - free,
        rate: total ? free / total : 1,
        rooms,
      };
    });
  }

  /** 按节次范围反向查询整段空闲教室 */
  findFreeRooms(day, lo, hi, { building = "", minSeats = 0, query = "" } = {}) {
    if (!day) return [];
    const q = query.trim().toLowerCase();
    const out = [];
    for (const r of this.rooms) {
      if (building && r.building !== building) continue;
      if (minSeats && (r.seatCount || 0) < minSeats) continue;
      if (q && !r.roomName.toLowerCase().includes(q) && !r.building.toLowerCase().includes(q)) continue;
      const busy = busySet(day[r.roomUid]);
      let ok = true;
      for (let p = lo; p <= hi; p++) {
        if (busy.has(p)) {
          ok = false;
          break;
        }
      }
      if (ok) {
        out.push({
          ...r,
          dayFreeCount: 13 - busy.size,
          freeStreaks: this.getFreeStreaks(busy),
        });
      }
    }
    return out;
  }

  getFreeStreaks(busy) {
    const streaks = [];
    let a = null;
    for (let p = 1; p <= 13; p++) {
      if (!busy.has(p)) {
        if (a === null) a = p;
      } else if (a !== null) {
        streaks.push([a, p - 1]);
        a = null;
      }
    }
    if (a !== null) streaks.push([a, 13]);
    return streaks;
  }

  /** 为 Remotion 每日导览片挑选最佳自习推荐教室 */
  getBestStudyRoom(day, preferredPeriod = 3) {
    if (!day || !this.rooms.length) return null;
    let best = null;
    for (const r of this.rooms) {
      if (r.roomName.includes("手动") || r.roomName.includes("默认")) continue;
      const busy = busySet(day[r.roomUid]);
      const streaks = this.getFreeStreaks(busy);
      const maxStreak = streaks.reduce((acc, s) => Math.max(acc, s[1] - s[0] + 1), 0);
      const freeAtP = !busy.has(preferredPeriod);
      const score =
        (freeAtP ? 20 : 0) +
        maxStreak * 3 +
        (13 - busy.size) +
        (r.seatCount >= 40 && r.seatCount <= 120 ? 6 : 0);
      if (!best || score > best.score) {
        best = {
          room: r,
          score,
          freeCount: 13 - busy.size,
          maxStreak,
          streaks,
        };
      }
    }
    return best;
  }
}
