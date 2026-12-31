"use client";

import { memo } from "react";

export function buildSmoothPath(pts: { x: number; y: number }[]) {
  if (pts.length < 2) return pts.length ? `M ${pts[0].x} ${pts[0].y}` : "";
  let d = `M ${pts[0].x} ${pts[0].y}`;
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i];
    const p1 = pts[i + 1];
    const cx = (p0.x + p1.x) / 2;
    d += ` C ${cx} ${p0.y}, ${cx} ${p1.y}, ${p1.x} ${p1.y}`;
  }
  return d;
}

export const Sparkline = memo(function Sparkline({
  data,
  color,
  height = 44,
  strokeWidth = 2,
}: {
  data: number[];
  color: string;
  height?: number;
  strokeWidth?: number;
}) {
  if (data.length < 2) return <div style={{ height }} />;
  const w = 100;
  const min = Math.min(...data);
  const max = Math.max(...data);
  const span = max - min || 1;
  const pts = data.map((v, i) => ({
    x: (i / (data.length - 1)) * w,
    y: height - 4 - ((v - min) / span) * (height - 8),
  }));
  const line = buildSmoothPath(pts);
  const area = `${line} L ${w} ${height} L 0 ${height} Z`;
  return (
    <svg
      viewBox={`0 0 ${w} ${height}`}
      preserveAspectRatio="none"
      className="block h-full w-full"
      style={{ height }}
      aria-hidden
    >
      <path d={area} fill={color} fillOpacity={0.14} />
      <path
        d={line}
        fill="none"
        stroke={color}
        strokeWidth={strokeWidth}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
      />
    </svg>
  );
});