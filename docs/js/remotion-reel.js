/**
 * Skill 03 — Remotion Skills (remotion-create / remotion-markup / remotion-interactivity)
 * 浏览器端确定性 30fps 可编程视频引擎（完全对齐 Remotion API：frame / fps / interpolate / spring）
 *
 * 将 UIBE 当日真实教室数据实时编排为 10 秒（300 帧）4 幕数据导览片：
 * - Scene 1 (0–70f):   Kinetic Title & Date Reveal（校徽 + 日期 + 全校总量）
 * - Scene 2 (70–160f): 13-Period Spring Wave（13 节弹簧柱状波浪 + 黄金空闲峰值标注）
 * - Scene 3 (160–235f): 5-Building Live Ranking（五大教学楼实时空闲率对比）
 * - Scene 4 (235–300f): Best Study Room Card（当日最长连空自习教室推荐卡）
 *
 * 支持 16:9 / 9:16 比例切换、逐帧拖动时间轴、以及基于 Canvas MediaRecorder 的一键导出 WebM 视频！
 */

const FPS = 30;
const DURATION_FRAMES = 300; // 10.0s

/** 与 Remotion interpolate() 完全一致的确定性帧插值函数 */
function interpolate(frame, [inMin, inMax], [outMin, outMax], { clamp = true, ease = (t) => t } = {}) {
  let t = (frame - inMin) / (inMax - inMin || 1);
  if (clamp) t = Math.max(0, Math.min(1, t));
  return outMin + (outMax - outMin) * ease(t);
}

/** 与 Remotion spring() 一致的物理弹簧帧求解 */
function remotionSpring({ frame, fps = FPS, damping = 14, stiffness = 140, mass = 1 }) {
  if (frame <= 0) return 0;
  const t = frame / fps;
  const w0 = Math.sqrt(stiffness / mass);
  const zeta = damping / (2 * Math.sqrt(stiffness * mass));
  if (zeta < 1) {
    const wd = w0 * Math.sqrt(1 - zeta * zeta);
    return 1 - Math.exp(-zeta * w0 * t) * (Math.cos(wd * t) + (zeta / Math.sqrt(1 - zeta * zeta)) * Math.sin(wd * t));
  }
  return 1 - Math.exp(-w0 * t) * (1 + w0 * t);
}

const easeOutCubic = (t) => 1 - Math.pow(1 - t, 3);

function roundRectPath(ctx, x, y, w, h, r) {
  const rr = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

export function mountRemotionReel(container) {
  if (!container) return { updateData() {}, setTheme() {}, destroy() {} };

  container.innerHTML = `
    <div class="rm-shell">
      <div class="rm-head">
        <div>
          <span class="skill-pill">03 · Remotion Programmatic Video</span>
          <h3>UIBE 每日教室空闲态势 · 10s 可编程导览片</h3>
        </div>
        <div class="rm-head__tools">
          <div class="rm-ratio" role="group" aria-label="画幅比例">
            <button type="button" class="mini-btn is-active" data-rm-ratio="16:9">16:9 横屏</button>
            <button type="button" class="mini-btn" data-rm-ratio="9:16">9:16 竖屏</button>
          </div>
          <button type="button" class="btn btn--sm" data-rm-export>⬇ 录制导出 WebM</button>
          <a class="mini-btn" href="remotion/CampusReel.tsx" target="_blank" rel="noopener">查看 TSX 源码 ↗</a>
        </div>
      </div>

      <div class="rm-stage-wrap" data-rm-wrap data-ratio="16:9">
        <canvas class="rm-canvas" data-rm-canvas width="960" height="540"></canvas>
      </div>

      <div class="rm-transport">
        <button type="button" class="btn btn--sm" data-rm-play>▶ 播放</button>
        <button type="button" class="mini-btn" data-rm-restart>⟲ 重播</button>
        <div class="rm-scrub-wrap">
          <div class="rm-tracks" aria-hidden="true">
            <span style="left:0;width:23.3%">01 标题</span>
            <span style="left:23.3%;width:30%">02 13节弹簧波</span>
            <span style="left:53.3%;width:25%">03 教学楼排行</span>
            <span style="left:78.3%;width:21.7%">04 推荐自习室</span>
          </div>
          <input type="range" class="rm-scrub" min="0" max="${DURATION_FRAMES - 1}" value="95" data-rm-scrub>
        </div>
        <span class="rm-timecode" data-rm-tc>095f / 300f · 03.17s</span>
      </div>
      <p class="rm-status" data-rm-status>确定性 30fps 逐帧渲染引擎 · 配套标准 Remotion 4 源码位于 <code>remotion/CampusReel.tsx</code></p>
    </div>
  `;

  const wrap = container.querySelector("[data-rm-wrap]");
  const canvas = container.querySelector("[data-rm-canvas]");
  const ctx = canvas.getContext("2d");
  const playBtn = container.querySelector("[data-rm-play]");
  const restartBtn = container.querySelector("[data-rm-restart]");
  const scrub = container.querySelector("[data-rm-scrub]");
  const tcEl = container.querySelector("[data-rm-tc]");
  const exportBtn = container.querySelector("[data-rm-export]");
  const statusEl = container.querySelector("[data-rm-status]");

  let ratio = "16:9";
  let theme = "light";
  let currentFrame = 95; // 默认停在极具视觉冲击力的第 2 幕 13 节波浪中段
  let playing = false;
  let raf = 0;
  let lastTs = 0;

  let reelData = {
    date: "2026-11-30",
    dateText: "11 月 30 日 · 周一",
    week: 13,
    period: 3,
    totalRooms: 211,
    periodStats: [],
    buildingStats: [],
    bestRoom: null,
  };

  function palette() {
    if (theme === "dark") {
      return {
        bg: "#0f1013",
        grid: "rgba(255,255,255,0.05)",
        card: "#17191e",
        border: "#2a2e36",
        ink: "#f2f2ef",
        muted: "#9499a6",
        free: "#5ad69d",
        busy: "#ff6b6b",
        accent: "#78a2ff",
      };
    }
    return {
      bg: "#f6f5f0",
      grid: "rgba(24,24,26,0.055)",
      card: "#ffffff",
      border: "#d8d6ce",
      ink: "#16171a",
      muted: "#6b6c72",
      free: "#1f7a5a",
      busy: "#c93b3b",
      accent: "#2554c7",
    };
  }

  function renderFrame(f) {
    const W = canvas.width;
    const H = canvas.height;
    const isVert = ratio === "9:16";
    const C = palette();

    ctx.save();
    ctx.fillStyle = C.bg;
    ctx.fillRect(0, 0, W, H);

    // 建筑制图底网格（Ambient Layer）
    ctx.strokeStyle = C.grid;
    ctx.lineWidth = 1;
    const step = isVert ? 36 : 40;
    for (let x = step; x < W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = step; y < H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // 顶部角标信息（贯穿全片）
    const pad = isVert ? 40 : 54;
    ctx.fillStyle = C.muted;
    ctx.font = `600 ${isVert ? 15 : 13}px "JetBrains Mono", monospace`;
    ctx.fillText(`UIBE CLASSROOM TELEMETRY · WK ${String(reelData.week).padStart(2, "0")}`, pad, pad);
    ctx.textAlign = "right";
    ctx.fillText(`${reelData.date} · FRAME ${String(Math.round(f)).padStart(3, "0")}/300`, W - pad, pad);
    ctx.textAlign = "left";

    // ---------------- SCENE 1: 0–70f Kinetic Title ----------------
    if (f < 78) {
      const enter = remotionSpring({ frame: f, damping: 14, stiffness: 120 });
      const exitOp = interpolate(f, [58, 76], [1, 0]);
      ctx.save();
      ctx.globalAlpha = exitOp;
      const cy = H * 0.46;
      const yShift = (1 - enter) * 44;

      // 徽章胶囊
      ctx.fillStyle = C.card;
      ctx.strokeStyle = C.border;
      roundRectPath(ctx, pad, cy - 110 + yShift, isVert ? 270 : 250, 34, 17);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = C.free;
      ctx.beginPath();
      ctx.arc(pad + 18, cy - 93 + yShift, 5, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = C.ink;
      ctx.font = `600 13px "JetBrains Mono", monospace`;
      ctx.fillText(`LIVE SNAPSHOT · ${reelData.totalRooms} ROOMS`, pad + 32, cy - 88 + yShift);

      // 主标题
      ctx.fillStyle = C.ink;
      ctx.font = `900 ${isVert ? 54 : 62}px "Noto Serif SC", serif`;
      ctx.fillText("对外经贸大学", pad, cy - 14 + yShift);
      ctx.fillStyle = C.accent;
      ctx.fillText("教室空闲态势", pad, cy + (isVert ? 56 : 64) + yShift);

      // 副标题与日期
      const subSpring = remotionSpring({ frame: Math.max(0, f - 14), damping: 16, stiffness: 130 });
      ctx.globalAlpha = exitOp * subSpring;
      ctx.fillStyle = C.muted;
      ctx.font = `500 ${isVert ? 20 : 22}px "Noto Sans SC", sans-serif`;
      ctx.fillText(`${reelData.dateText} · 全校 13 节 × 5 栋教学楼实时播报`, pad, cy + (isVert ? 112 : 122));
      ctx.restore();
    }

    // ---------------- SCENE 2: 70–160f 13-Period Spring Wave ----------------
    if (f >= 66 && f < 168) {
      const localF = f - 70;
      const inOp = interpolate(f, [66, 76], [0, 1]);
      const outOp = interpolate(f, [152, 168], [1, 0]);
      ctx.save();
      ctx.globalAlpha = inOp * outOp;

      const stats = reelData.periodStats.length
        ? reelData.periodStats
        : Array.from({ length: 13 }, (_, i) => ({ period: i + 1, free: 120, rate: 0.6, meta: { start: "" } }));
      const peak = stats.reduce((a, b) => (b.free > a.free ? b : a), stats[0]);

      ctx.fillStyle = C.ink;
      ctx.font = `700 ${isVert ? 32 : 34}px "Noto Serif SC", serif`;
      ctx.fillText("全天 13 节空闲波峰", pad, pad + 64);

      ctx.fillStyle = C.free;
      ctx.font = `600 ${isVert ? 18 : 17}px "JetBrains Mono", monospace`;
      ctx.fillText(
        `PEAK: 第 ${peak.period} 节 (${peak.meta?.start || ""}) · ${peak.free} 间教室空闲`,
        pad,
        pad + 98
      );

      const chartX = pad;
      const chartW = W - pad * 2;
      const chartBottom = H - (isVert ? 140 : 90);
      const chartH = isVert ? 420 : 255;
      const colW = chartW / 13;
      const barW = colW * 0.64;

      stats.forEach((st, idx) => {
        const sp = remotionSpring({ frame: Math.max(0, localF - idx * 2.4), damping: 12, stiffness: 150 });
        const targetH = Math.max(18, (st.free / (reelData.totalRooms || 211)) * chartH);
        const h = targetH * Math.max(0, sp);
        const x = chartX + idx * colW + (colW - barW) / 2;
        const y = chartBottom - h;
        const isPeak = st.period === peak.period;
        const isSel = st.period === reelData.period;

        ctx.fillStyle = isPeak ? C.free : isSel ? C.accent : C.border;
        roundRectPath(ctx, x, y, barW, h, 5);
        ctx.fill();

        // 顶部数字
        if (sp > 0.45) {
          ctx.fillStyle = isPeak || isSel ? C.ink : C.muted;
          ctx.font = `600 ${isVert ? 11 : 12}px "JetBrains Mono", monospace`;
          ctx.textAlign = "center";
          ctx.fillText(String(st.free), x + barW / 2, y - 8);
        }
        // 底部节次号
        ctx.fillStyle = isPeak || isSel ? C.ink : C.muted;
        ctx.font = `500 ${isVert ? 12 : 12}px "JetBrains Mono", monospace`;
        ctx.textAlign = "center";
        ctx.fillText(`P${st.period}`, x + barW / 2, chartBottom + 24);
      });
      ctx.textAlign = "left";
      ctx.restore();
    }

    // ---------------- SCENE 3: 160–235f 5-Building Ranking ----------------
    if (f >= 158 && f < 242) {
      const localF = f - 160;
      const inOp = interpolate(f, [158, 168], [0, 1]);
      const outOp = interpolate(f, [228, 242], [1, 0]);
      ctx.save();
      ctx.globalAlpha = inOp * outOp;

      ctx.fillStyle = C.ink;
      ctx.font = `700 ${isVert ? 32 : 34}px "Noto Serif SC", serif`;
      ctx.fillText(`第 ${reelData.period} 节 · 五大教学楼空闲排行`, pad, pad + 64);

      const list = [...(reelData.buildingStats || [])].sort((a, b) => b.free - a.free);
      const startY = pad + (isVert ? 150 : 128);
      const rowH = isVert ? 118 : 66;
      const maxBarW = W - pad * 2 - (isVert ? 16 : 210);

      list.forEach((b, idx) => {
        const sp = remotionSpring({ frame: Math.max(0, localF - idx * 5), damping: 14, stiffness: 135 });
        const y = startY + idx * rowH;
        const pct = Math.round(b.rate * 100);

        ctx.fillStyle = C.ink;
        ctx.font = `700 ${isVert ? 22 : 20}px "Noto Sans SC", sans-serif`;
        ctx.fillText(b.building, pad, y + 22);

        const trackX = isVert ? pad : pad + 135;
        const trackY = isVert ? y + 36 : y + 6;
        const trackH = 24;

        ctx.fillStyle = C.card;
        ctx.strokeStyle = C.border;
        roundRectPath(ctx, trackX, trackY, maxBarW, trackH, 6);
        ctx.fill();
        ctx.stroke();

        const fillW = Math.max(8, maxBarW * b.rate * Math.max(0, sp));
        ctx.fillStyle = idx === 0 ? C.free : C.accent;
        roundRectPath(ctx, trackX, trackY, fillW, trackH, 6);
        ctx.fill();

        ctx.fillStyle = C.ink;
        ctx.font = `600 14px "JetBrains Mono", monospace`;
        ctx.textAlign = "right";
        ctx.fillText(`${b.free}/${b.total} (${pct}%)`, W - pad, isVert ? y + 22 : y + 23);
        ctx.textAlign = "left";
      });
      ctx.restore();
    }

    // ---------------- SCENE 4: 235–300f Best Study Room Recommendation ----------------
    if (f >= 232) {
      const localF = f - 236;
      const sp = remotionSpring({ frame: Math.max(0, localF), damping: 13, stiffness: 120 });
      const inOp = interpolate(f, [232, 244], [0, 1]);
      ctx.save();
      ctx.globalAlpha = inOp;

      const best = reelData.bestRoom;
      const cardW = W - pad * 2;
      const cardH = isVert ? 390 : 280;
      const cx = pad;
      const cy = (H - cardH) / 2 + (1 - sp) * 32;

      ctx.fillStyle = C.card;
      ctx.strokeStyle = C.free;
      ctx.lineWidth = 2;
      roundRectPath(ctx, cx, cy, cardW, cardH, 16);
      ctx.fill();
      ctx.stroke();

      ctx.fillStyle = C.free;
      ctx.font = `700 14px "JetBrains Mono", monospace`;
      ctx.fillText("★ TODAY'S TOP STUDY ROOM · 最优自习教室推荐", cx + 32, cy + 48);

      ctx.fillStyle = C.ink;
      ctx.font = `900 ${isVert ? 48 : 56}px "Noto Serif SC", serif`;
      ctx.fillText(best ? best.room.roomName : "博109", cx + 32, cy + 124);

      ctx.fillStyle = C.muted;
      ctx.font = `500 20px "Noto Sans SC", sans-serif`;
      const desc = best
        ? `${best.room.building} · ${best.room.seatCount || 50} 座 · 今日共 ${best.freeCount}/13 节空闲（最长连续 ${best.maxStreak} 节）`
        : "全天多时段空闲，适合沉浸式自习";
      ctx.fillText(desc, cx + 32, cy + 174);

      // 底部装饰进度条
      const prog = interpolate(localF, [8, 56], [0, 1], { ease: easeOutCubic });
      ctx.fillStyle = C.border;
      roundRectPath(ctx, cx + 32, cy + cardH - 54, cardW - 64, 10, 5);
      ctx.fill();
      ctx.fillStyle = C.free;
      roundRectPath(ctx, cx + 32, cy + cardH - 54, (cardW - 64) * prog, 10, 5);
      ctx.fill();
      ctx.restore();
    }

    // 底部时间进度条
    ctx.fillStyle = C.accent;
    ctx.fillRect(0, H - 4, W * (f / (DURATION_FRAMES - 1)), 4);
    ctx.restore();

    const sec = (f / FPS).toFixed(2).padStart(5, "0");
    tcEl.textContent = `${String(Math.round(f)).padStart(3, "0")}f / ${DURATION_FRAMES}f · ${sec}s`;
    scrub.value = String(Math.round(f));
  }

  function loop(ts) {
    if (!playing) return;
    const dt = lastTs ? (ts - lastTs) / 1000 : 1 / FPS;
    lastTs = ts;
    currentFrame = (currentFrame + dt * FPS) % DURATION_FRAMES;
    renderFrame(currentFrame);
    raf = requestAnimationFrame(loop);
  }

  function setPlaying(next) {
    playing = next;
    playBtn.textContent = playing ? "⏸ 暂停" : "▶ 播放";
    if (playing) {
      lastTs = 0;
      raf = requestAnimationFrame(loop);
    } else if (raf) {
      cancelAnimationFrame(raf);
      raf = 0;
    }
  }

  playBtn.addEventListener("click", () => setPlaying(!playing));
  restartBtn.addEventListener("click", () => {
    currentFrame = 0;
    renderFrame(0);
    setPlaying(true);
  });

  scrub.addEventListener("input", () => {
    setPlaying(false);
    currentFrame = Number(scrub.value);
    renderFrame(currentFrame);
  });

  container.querySelectorAll("[data-rm-ratio]").forEach((btn) => {
    btn.addEventListener("click", () => {
      ratio = btn.dataset.rmRatio;
      wrap.dataset.ratio = ratio;
      canvas.width = ratio === "9:16" ? 540 : 960;
      canvas.height = ratio === "9:16" ? 960 : 540;
      container.querySelectorAll("[data-rm-ratio]").forEach((b) => b.classList.toggle("is-active", b === btn));
      renderFrame(currentFrame);
    });
  });

  // 一键录制导出真实 WebM 视频文件
  exportBtn.addEventListener("click", () => {
    if (typeof MediaRecorder === "undefined" || !canvas.captureStream) {
      statusEl.textContent = "当前浏览器不支持 Canvas MediaRecorder，请直接使用 remotion/CampusReel.tsx 离线渲染。";
      return;
    }
    setPlaying(false);
    exportBtn.disabled = true;
    exportBtn.textContent = "● 正在录制 10s…";
    statusEl.textContent = "正在以 30fps 确定性录制 300 帧画面，完成后自动下载 .webm 视频文件…";

    const stream = canvas.captureStream(FPS);
    const mime = MediaRecorder.isTypeSupported("video/webm;codecs=vp9")
      ? "video/webm;codecs=vp9"
      : "video/webm";
    const rec = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 4_000_000 });
    const chunks = [];
    rec.ondataavailable = (e) => {
      if (e.data.size > 0) chunks.push(e.data);
    };
    rec.onstop = () => {
      const blob = new Blob(chunks, { type: "video/webm" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `uibe-campus-reel-${reelData.date}-${ratio.replace(":", "x")}.webm`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 5000);
      exportBtn.disabled = false;
      exportBtn.textContent = "⬇ 录制导出 WebM";
      statusEl.textContent = `已导出 ${a.download}（300 帧 · 30fps）！`;
    };

    rec.start();
    let recFrame = 0;
    const stepRec = () => {
      renderFrame(recFrame);
      recFrame++;
      if (recFrame < DURATION_FRAMES) {
        setTimeout(stepRec, 1000 / FPS);
      } else {
        rec.stop();
      }
    };
    stepRec();
  });

  renderFrame(currentFrame);

  return {
    updateData(next) {
      reelData = { ...reelData, ...next };
      renderFrame(currentFrame);
    },
    setTheme(nextTheme) {
      theme = nextTheme;
      renderFrame(currentFrame);
    },
    destroy() {
      setPlaying(false);
    },
  };
}
