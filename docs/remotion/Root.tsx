import React from "react";
import { Composition } from "remotion";
import { CampusReel, CampusReelProps } from "./CampusReel";

const defaultProps: CampusReelProps = {
  date: "2026-11-30",
  dateLabel: "11 月 30 日 · 周一",
  week: 13,
  activePeriod: 3,
  totalRooms: 211,
  periodStats: [
    { period: 1, free: 112, total: 211, start: "08:00" },
    { period: 2, free: 112, total: 211, start: "08:46" },
    { period: 3, free: 78, total: 211, start: "09:50" },
    { period: 4, free: 78, total: 211, start: "10:36" },
    { period: 5, free: 146, total: 211, start: "11:25" },
    { period: 6, free: 94, total: 211, start: "13:30" },
    { period: 7, free: 94, total: 211, start: "14:16" },
    { period: 8, free: 103, total: 211, start: "15:20" },
    { period: 9, free: 103, total: 211, start: "16:06" },
    { period: 10, free: 174, total: 211, start: "16:55" },
    { period: 11, free: 158, total: 211, start: "18:30" },
    { period: 12, free: 158, total: 211, start: "19:16" },
    { period: 13, free: 192, total: 211, start: "20:05" },
  ],
  buildingStats: [
    { building: "宁远楼", free: 32, total: 78 },
    { building: "新求索楼", free: 24, total: 68 },
    { building: "博学楼", free: 14, total: 36 },
    { building: "知行楼", free: 7, total: 27 },
    { building: "诚信楼", free: 1, total: 2 },
  ],
  bestRoomName: "宁203",
  bestRoomBuilding: "宁远楼",
  bestRoomFreeCount: 11,
  bestRoomMaxStreak: 9,
};

export const RemotionRoot: React.FC = () => {
  return (
    <>
      <Composition
        id="UibeCampusReelLandscape"
        component={CampusReel}
        durationInFrames={300}
        fps={30}
        width={1280}
        height={720}
        defaultProps={defaultProps}
      />
      <Composition
        id="UibeCampusReelVertical"
        component={CampusReel}
        durationInFrames={300}
        fps={30}
        width={720}
        height={1280}
        defaultProps={defaultProps}
      />
    </>
  );
};
