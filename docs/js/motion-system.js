/**
 * Motion Design + CSS Spring + Transition Preview 统一动效引擎
 * 融合技能：
 * - 01 motion-design (LottieFiles): 三大支柱、Motion Personality、1/3 法则、<400ms Stagger 预算、Enter > Exit
 * - 02 motion / css-spring / animate / transition-preview (motiondivision/ai-kit):
 *   真实阻尼谐振子求解 CSS linear() 弹簧曲线、可调参数实时预览面板
 */

export const MOTION_PRESETS = {
  premium: {
    id: "premium",
    label: "Premium · 建筑精密",
    visualDuration: 0.42,
    bounce: 0.14,
    staggerMs: 36,
    ease: "cubic-bezier(0.2, 0, 0, 1)",
    desc: "冷静克制、微阻尼回弹，适合精密建筑仪表与课表检索",
  },
  corporate: {
    id: "corporate",
    label: "Corporate · 干脆高效",
    visualDuration: 0.28,
    bounce: 0.04,
    staggerMs: 24,
    ease: "cubic-bezier(0.2, 0, 0, 1)",
    desc: "几乎零过冲、瞬时响应，适合高频快速查教室",
  },
  playful: {
    id: "playful",
    label: "Playful · 迪士尼弹性",
    visualDuration: 0.36,
    bounce: 0.34,
    staggerMs: 44,
    ease: "cubic-bezier(0.175, 0.885, 0.32, 1.275)",
    desc: "带预备动作与 15% 过冲跟随，富有机械玩具触感",
  },
  energetic: {
    id: "energetic",
    label: "Energetic · 强劲动势",
    visualDuration: 0.24,
    bounce: 0.26,
    staggerMs: 28,
    ease: "cubic-bezier(0.05, 0.7, 0.1, 1)",
    desc: "爆发起步、快速定格，适合数据波浪与状态切换",
  },
};

/**
 * 求解真实阻尼弹簧物理方程，生成 CSS linear() 弹簧缓动函数
 * 与 css-spring 技能的 generate-css-easing({ kind: "spring", duration, bounce }) 一致
 */
export function solveSpringSampled(visualDuration = 0.4, bounce = 0.2, samples = 36) {
  const d = Math.max(0.12, Math.min(1.2, visualDuration));
  const b = Math.max(0, Math.min(0.85, bounce));
  // Motion 的 visualDuration + bounce 到物理参数 (zeta, omega0) 映射
  const zeta = 1 - b;
  const omega0 = (2 * Math.PI) / (d * (1.25 + b * 0.45));
  // 总稳定时间包含视觉到达后的余振收尾（css-spring 核心原则）
  const settleDuration = Number((d * (1.35 + b * 1.45)).toFixed(3));

  const evalAt = (tSec) => {
    if (tSec <= 0) return 0;
    const x = omega0 * tSec;
    if (zeta < 0.999) {
      const wd = omega0 * Math.sqrt(1 - zeta * zeta);
      const env = Math.exp(-zeta * x);
      return 1 - env * (Math.cos(wd * tSec) + (zeta / Math.sqrt(1 - zeta * zeta)) * Math.sin(wd * tSec));
    }
    const env = Math.exp(-x);
    return 1 - env * (1 + x);
  };

  const pts = [];
  for (let i = 0; i <= samples; i++) {
    const u = i / samples;
    const y = i === 0 ? 0 : i === samples ? 1 : evalAt(u * settleDuration);
    pts.push({ t: u, y: Number(y.toFixed(4)) });
  }
  const linearStr = `linear(${pts.map((p) => p.y.toFixed(3)).join(", ")})`;
  return {
    visualDuration: d,
    settleDuration,
    bounce: b,
    points: pts,
    cssEasing: linearStr,
    cssTransition: `${settleDuration}s ${linearStr}`,
  };
}

export class MotionDirector {
  constructor() {
    this.config = { ...MOTION_PRESETS.premium };
    this.reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    this.listeners = new Set();
    this.applyCssVars();
  }

  subscribe(fn) {
    this.listeners.add(fn);
    return () => this.listeners.delete(fn);
  }

  emit() {
    for (const fn of this.listeners) fn(this.config, this.currentSpring);
  }

  applyCssVars() {
    const root = document.documentElement;
    const snappy = solveSpringSampled(Math.max(0.18, this.config.visualDuration * 0.62), this.config.bounce);
    const standard = solveSpringSampled(this.config.visualDuration, this.config.bounce);
    const gentle = solveSpringSampled(Math.min(0.8, this.config.visualDuration * 1.38), this.config.bounce * 0.7);
    this.currentSpring = standard;

    root.style.setProperty("--spring-snappy", this.reduced ? "0.01s linear" : snappy.cssTransition);
    root.style.setProperty("--spring-standard", this.reduced ? "0.01s linear" : standard.cssTransition);
    root.style.setProperty("--spring-gentle", this.reduced ? "0.01s linear" : gentle.cssTransition);
    root.style.setProperty("--ease-signature", this.config.ease);
    root.style.setProperty("--dur-quick", `${Math.round(this.config.visualDuration * 360)}ms`);
    root.style.setProperty("--dur-standard", `${Math.round(this.config.visualDuration * 700)}ms`);
    root.style.setProperty("--dur-slow", `${Math.round(this.config.visualDuration * 1300)}ms`);
    root.style.setProperty("--stagger-ms", `${this.config.staggerMs}ms`);
    root.dataset.reducedMotion = this.reduced ? "true" : "false";
    this.emit();
  }

  setPreset(id) {
    if (!MOTION_PRESETS[id]) return;
    this.config = { ...MOTION_PRESETS[id] };
    this.applyCssVars();
  }

  update(patch) {
    this.config = { ...this.config, ...patch, id: "custom" };
    this.applyCssVars();
  }

  setReduced(flag) {
    this.reduced = Boolean(flag);
    this.applyCssVars();
  }

  /**
   * 遵循 motion-design 编排规范：
   * 总 stagger 预算严守 <= 380ms（自动压缩超长列表的单项延迟）
   */
  staggerReveal(nodes, { y = 14, scale = 0.985, duration = null, maxBudgetMs = 360 } = {}) {
    const list = Array.from(nodes || []);
    if (!list.length) return;
    if (this.reduced || !window.gsap) {
      list.forEach((n) => {
        n.style.opacity = "";
        n.style.transform = "";
      });
      return;
    }
    const count = list.length;
    const rawStep = this.config.staggerMs / 1000;
    const step = count > 1 ? Math.min(rawStep, maxBudgetMs / 1000 / (count - 1)) : 0;
    const dur = duration ?? Math.max(0.24, this.config.visualDuration * 0.9);
    const ease = this.config.bounce > 0.25 ? "back.out(1.4)" : "power3.out";
    window.gsap.fromTo(
      list,
      { y, opacity: 0, scale },
      {
        y: 0,
        opacity: 1,
        scale: 1,
        duration: dur,
        stagger: step,
        ease,
        clearProps: "transform,opacity",
      }
    );
  }

  /** 数字滚动（用于核心指标卡片） */
  countUp(node, target, { duration = 0.9, suffix = "" } = {}) {
    if (!node) return;
    const num = Number(target) || 0;
    if (this.reduced || !window.gsap) {
      node.textContent = num.toLocaleString("en-US") + suffix;
      return;
    }
    const obj = { v: 0 };
    window.gsap.to(obj, {
      v: num,
      duration,
      ease: "power2.out",
      onUpdate: () => {
        node.textContent = Math.round(obj.v).toLocaleString("en-US") + suffix;
      },
    });
  }

  /** 渲染交互式 Transition Preview / Spring Lab 调参抽屉 */
  mountLab(rootEl) {
    if (!rootEl) return;
    rootEl.innerHTML = `
      <div class="mlab__head">
        <div>
          <span class="mlab__eyebrow">MOTION + CSS-SPRING LAB</span>
          <h3>实时物理弹簧调参台</h3>
        </div>
        <button class="icon-btn" type="button" data-mlab-close aria-label="关闭调参台">✕</button>
      </div>

      <div class="mlab__presets" role="group" aria-label="动效人格预设">
        ${Object.values(MOTION_PRESETS)
          .map(
            (p) =>
              `<button type="button" class="mlab__preset" data-preset="${p.id}">${p.label.split("·")[0].trim()}</button>`
          )
          .join("")}
      </div>

      <div class="mlab__graph-wrap">
        <svg class="mlab__graph" viewBox="0 0 280 116" aria-label="弹簧曲线预览">
          <line x1="16" y1="26" x2="264" y2="26" class="mlab__ref" />
          <line x1="16" y1="96" x2="264" y2="96" class="mlab__axis" />
          <line x1="16" y1="12" x2="16" y2="96" class="mlab__axis" />
          <path class="mlab__area" d="" />
          <path class="mlab__curve" d="" />
          <circle class="mlab__dot" cx="264" cy="26" r="3.5" />
          <text x="20" y="21" class="mlab__lbl">1.0 target</text>
          <text x="20" y="109" class="mlab__lbl" data-mlab-timing></text>
        </svg>
        <div class="mlab__puck-track">
          <div class="mlab__puck" data-mlab-puck></div>
        </div>
      </div>

      <div class="mlab__controls">
        <label class="mlab__ctrl">
          <span>visualDuration <b data-out="dur"></b></span>
          <input type="range" min="0.16" max="0.80" step="0.02" data-in="dur">
        </label>
        <label class="mlab__ctrl">
          <span>bounce 弹性过冲 <b data-out="bounce"></b></span>
          <input type="range" min="0" max="0.65" step="0.02" data-in="bounce">
        </label>
        <label class="mlab__ctrl">
          <span>stagger 级联步进 <b data-out="stagger"></b></span>
          <input type="range" min="12" max="70" step="2" data-in="stagger">
        </label>
      </div>

      <div class="mlab__footer">
        <label class="mlab__check">
          <input type="checkbox" data-in="reduced">
          <span>减弱动态 (Reduced Motion)</span>
        </label>
        <button type="button" class="btn btn--sm" data-mlab-replay>触发弹簧试跳</button>
      </div>
      <code class="mlab__code" data-mlab-code></code>
    `;

    const curve = rootEl.querySelector(".mlab__curve");
    const area = rootEl.querySelector(".mlab__area");
    const timingLbl = rootEl.querySelector("[data-mlab-timing]");
    const codeEl = rootEl.querySelector("[data-mlab-code]");
    const puck = rootEl.querySelector("[data-mlab-puck]");
    const inDur = rootEl.querySelector('[data-in="dur"]');
    const inBounce = rootEl.querySelector('[data-in="bounce"]');
    const inStag = rootEl.querySelector('[data-in="stagger"]');
    const inRed = rootEl.querySelector('[data-in="reduced"]');
    const outDur = rootEl.querySelector('[data-out="dur"]');
    const outBounce = rootEl.querySelector('[data-out="bounce"]');
    const outStag = rootEl.querySelector('[data-out="stagger"]');
    let toggled = false;

    const triggerPuck = () => {
      toggled = !toggled;
      puck.style.transition = `transform ${this.currentSpring.cssTransition}`;
      puck.style.transform = toggled ? "translateX(206px) scale(1.04)" : "translateX(0px) scale(1)";
    };

    const syncUI = (cfg, spring) => {
      inDur.value = cfg.visualDuration;
      inBounce.value = cfg.bounce;
      inStag.value = cfg.staggerMs;
      inRed.checked = this.reduced;
      outDur.textContent = `${cfg.visualDuration.toFixed(2)}s`;
      outBounce.textContent = `${Math.round(cfg.bounce * 100)}%`;
      outStag.textContent = `${cfg.staggerMs}ms`;

      rootEl.querySelectorAll("[data-preset]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.dataset.preset === cfg.id);
      });

      // 绘制真实弹簧曲线 SVG
      const x0 = 16, w = 248, yBase = 96, yTarget = 26, span = yBase - yTarget;
      const pts = spring.points.map((p) => [
        (x0 + p.t * w).toFixed(1),
        (yBase - p.y * span).toFixed(1),
      ]);
      const d = pts.map((p, i) => `${i === 0 ? "M" : "L"}${p[0]} ${p[1]}`).join(" ");
      curve.setAttribute("d", d);
      area.setAttribute("d", `${d} L${x0 + w} ${yBase} L${x0} ${yBase} Z`);
      timingLbl.textContent = `visual ${spring.visualDuration.toFixed(2)}s → settle ${spring.settleDuration.toFixed(2)}s`;
      codeEl.textContent = `transition: transform ${spring.settleDuration}s linear(0, ${spring.points
        .slice(1, 7)
        .map((p) => p.y.toFixed(2))
        .join(", ")}, … 1);`;
    };

    this.subscribe(syncUI);
    syncUI(this.config, this.currentSpring);

    rootEl.querySelectorAll("[data-preset]").forEach((btn) => {
      btn.addEventListener("click", () => {
        this.setPreset(btn.dataset.preset);
        triggerPuck();
      });
    });

    inDur.addEventListener("input", () => {
      this.update({ visualDuration: Number(inDur.value) });
    });
    inBounce.addEventListener("input", () => {
      this.update({ bounce: Number(inBounce.value) });
    });
    inStag.addEventListener("input", () => {
      this.update({ staggerMs: Number(inStag.value) });
    });
    inRed.addEventListener("change", () => this.setReduced(inRed.checked));
    rootEl.querySelector("[data-mlab-replay]").addEventListener("click", triggerPuck);
  }
}
