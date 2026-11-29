import React from "react";
import {
  AbsoluteFill,
  Sequence,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";

export interface PeriodStat {
  period: number;
  free: number;
  total: number;
  start: string;
}

export interface BuildingStat {
  building: string;
  free: number;
  total: number;
}

export interface CampusReelProps {
  date: string;
  dateLabel: string;
  week: number;
  activePeriod: number;
  totalRooms: number;
  periodStats: PeriodStat[];
  buildingStats: BuildingStat[];
  bestRoomName: string;
  bestRoomBuilding: string;
  bestRoomFreeCount: number;
  bestRoomMaxStreak: number;
}

/**
 * UIBE 教室空闲时间表 — 标准 Remotion 4 可编辑多幕组合组件
 * 遵循 remotion-markup & remotion-interactivity 规范：
 * 每个独立视觉片段使用独立 <Sequence>，所有动效基于 frame + spring() / interpolate()
 */
export const CampusReel: React.FC<CampusReelProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const peak = props.periodStats.reduce(
    (best, cur) => (cur.free > best.free ? cur : best),
    props.periodStats[0] ?? { period: 1, free: 140, total: 211, start: "08:00" }
  );

  return (
    <AbsoluteFill
      style={{
        backgroundColor: "#f6f5f0",
        color: "#16171a",
        fontFamily: '"Noto Sans SC", system-ui, sans-serif',
        padding: 64,
      }}
    >
      {/* Scene 1: 标题动力学入场 */}
      <Sequence from={0} durationInFrames={75} name="TitleReveal">
        <TitleScene
          dateLabel={props.dateLabel}
          week={props.week}
          totalRooms={props.totalRooms}
        />
      </Sequence>

      {/* Scene 2: 13 节弹簧柱状波浪 */}
      <Sequence from={70} durationInFrames={95} name="PeriodWave">
        <PeriodWaveScene
          periodStats={props.periodStats}
          peak={peak}
          activePeriod={props.activePeriod}
        />
      </Sequence>

      {/* Scene 3: 五大教学楼空闲排行 */}
      <Sequence from={160} durationInFrames={80} name="BuildingRanking">
        <BuildingRankingScene
          buildingStats={props.buildingStats}
          activePeriod={props.activePeriod}
        />
      </Sequence>

      {/* Scene 4: 最佳自习教室推荐卡 */}
      <Sequence from={235} durationInFrames={65} name="BestRoomCard">
        <BestRoomScene
          roomName={props.bestRoomName}
          building={props.bestRoomBuilding}
          freeCount={props.bestRoomFreeCount}
          maxStreak={props.bestRoomMaxStreak}
        />
      </Sequence>

      {/* 底部全局进度条 */}
      <div
        style={{
          position: "absolute",
          left: 0,
          bottom: 0,
          height: 6,
          width: `${interpolate(frame, [0, 299], [0, 100])}%`,
          backgroundColor: "#2554c7",
        }}
      />
    </AbsoluteFill>
  );
};

const TitleScene: React.FC<{ dateLabel: string; week: number; totalRooms: number }> = ({
  dateLabel,
  week,
  totalRooms,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const enter = spring({ frame, fps, config: { damping: 14, stiffness: 120 } });
  const opacity = interpolate(frame, [55, 72], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "center", opacity, transform: `translateY(${(1 - enter) * 40}px)` }}>
      <div style={{ fontSize: 18, fontFamily: "monospace", color: "#1f7a5a", marginBottom: 16 }}>
        UIBE TELEMETRY · WK {week} · {totalRooms} ROOMS
      </div>
      <div style={{ fontSize: 76, fontWeight: 900, lineHeight: 1.15 }}>对外经贸大学</div>
      <div style={{ fontSize: 76, fontWeight: 900, color: "#2554c7", lineHeight: 1.15 }}>教室空闲态势</div>
      <div style={{ fontSize: 28, color: "#6b6c72", marginTop: 28 }}>{dateLabel} · 全校 13 节实时排课快照</div>
    </AbsoluteFill>
  );
};

const PeriodWaveScene: React.FC<{
  periodStats: PeriodStat[];
  peak: PeriodStat;
  activePeriod: number;
}> = ({ periodStats, peak, activePeriod }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const fadeOut = interpolate(frame, [78, 94], [1, 0], { extrapolateLeft: "clamp", extrapolateRight: "clamp" });

  return (
    <AbsoluteFill style={{ justifyContent: "space-between", opacity: fadeOut, paddingTop: 24, paddingBottom: 32 }}>
      <div>
        <div style={{ fontSize: 42, fontWeight: 800 }}>全天 13 节空闲波峰</div>
        <div style={{ fontSize: 22, color: "#1f7a5a", marginTop: 8, fontFamily: "monospace" }}>
          PEAK: 第 {peak.period} 节 ({peak.start}) · {peak.free} 间教室空闲
        </div>
      </div>
      <div style={{ display: "flex", alignItems: "flex-end", gap: 14, height: 340 }}>
        {periodStats.map((st, idx) => {
          const sp = spring({ frame: Math.max(0, frame - idx * 2), fps, config: { damping: 12, stiffness: 150 } });
          const pct = Math.max(8, (st.free / (st.total || 211)) * 100);
          const color = st.period === peak.period ? "#1f7a5a" : st.period === activePeriod ? "#2554c7" : "#d4d2c9";
          return (
            <div key={st.period} style={{ flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 8 }}>
              <span style={{ fontFamily: "monospace", fontSize: 16 }}>{st.free}</span>
              <div style={{ width: "100%", height: `${pct * sp * 2.6}px`, backgroundColor: color, borderRadius: 8 }} />
              <span style={{ fontFamily: "monospace", fontSize: 15, color: "#6b6c72" }}>P{st.period}</span>
            </div>
          );
        })}
      </div>
    </AbsoluteFill>
  );
};

const BuildingRankingScene: React.FC<{ buildingStats: BuildingStat[]; activePeriod: number }> = ({
  buildingStats,
  activePeriod,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const sorted = [...buildingStats].sort((a, b) => b.free - a.free);

  return (
    <AbsoluteFill style={{ justifyContent: "center", gap: 22 }}>
      <div style={{ fontSize: 42, fontWeight: 800, marginBottom: 12 }}>第 {activePeriod} 节 · 教学楼空闲排行</div>
      {sorted.map((b, idx) => {
        const sp = spring({ frame: Math.max(0, frame - idx * 5), fps, config: { damping: 14, stiffness: 135 } });
        const rate = b.total ? b.free / b.total : 0;
        return (
          <div key={b.building} style={{ display: "flex", alignItems: "center", gap: 20 }}>
            <div style={{ width: 150, fontSize: 26, fontWeight: 700 }}>{b.building}</div>
            <div style={{ flex: 1, height: 32, backgroundColor: "#ffffff", borderRadius: 8, overflow: "hidden", border: "1px solid #d8d6ce" }}>
              <div
                style={{
                  width: `${rate * sp * 100}%`,
                  height: "100%",
                  backgroundColor: idx === 0 ? "#1f7a5a" : "#2554c7",
                }}
              />
            </div>
            <div style={{ width: 150, textAlign: "right", fontFamily: "monospace", fontSize: 20 }}>
              {b.free}/{b.total}
            </div>
          </div>
        );
      })}
    </AbsoluteFill>
  );
};

const BestRoomScene: React.FC<{
  roomName: string;
  building: string;
  freeCount: number;
  maxStreak: number;
}> = ({ roomName, building, freeCount, maxStreak }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const pop = spring({ frame, fps, config: { damping: 13, stiffness: 125 } });

  return (
    <AbsoluteFill style={{ justifyContent: "center", alignItems: "center" }}>
      <div
        style={{
          width: "100%",
          padding: 48,
          backgroundColor: "#ffffff",
          border: "3px solid #1f7a5a",
          borderRadius: 20,
          transform: `translateY(${(1 - pop) * 32}px)`,
        }}
      >
        <div style={{ fontSize: 18, fontFamily: "monospace", color: "#1f7a5a", fontWeight: 700 }}>
          ★ TODAY&apos;S TOP STUDY ROOM
        </div>
        <div style={{ fontSize: 72, fontWeight: 900, marginTop: 14 }}>{roomName}</div>
        <div style={{ fontSize: 26, color: "#6b6c72", marginTop: 12 }}>
          {building} · 今日共 {freeCount}/13 节空闲（最长连续 {maxStreak} 节）
        </div>
      </div>
    </AbsoluteFill>
  );
};
