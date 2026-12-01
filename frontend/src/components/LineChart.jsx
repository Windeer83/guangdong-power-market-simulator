import React, { useEffect, useRef, useState } from "react";
import { fmt } from "../lib.js";

export default function LineChart({
  series,
  unit = "元/MWh",
  height = 310,
  label = "成交价格演进",
}) {
  const [hover, setHover] = useState(null);
  const [width, setWidth] = useState(880);
  const container = useRef(null);
  useEffect(() => {
    const observer = new ResizeObserver((entries) =>
      setWidth(Math.max(280, entries[0].contentRect.width)),
    );
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, []);
  const left = width < 500 ? 52 : 72,
    right = width < 500 ? 14 : 25,
    top = 25,
    bottom = 48;
  height = width < 500 ? 235 : height;
  const points = series
    .flatMap((s) => s.rows.map((r) => r[s.key]))
    .filter(Number.isFinite);
  if (!points.length) return <div className="empty">运行仿真后查看曲线</div>;
  let min = Math.min(...points),
    max = Math.max(...points);
  const spread = Math.max(max - min, Math.abs(max) * 0.025, 1);
  min = Math.max(0, min - spread * 0.12);
  max += spread * 0.18;
  if (Math.min(...points) < 0) min = Math.min(...points) - spread * 0.12;
  const xmax = Math.max(...series.map((s) => s.rows.at(-1).Time), 1);
  const x = (t) => left + (t / xmax) * (width - left - right);
  const y = (n) => top + ((max - n) / (max - min)) * (height - top - bottom);
  const ticks = Array.from(
    { length: 5 },
    (_, i) => min + ((max - min) * i) / 4,
  );
  const hoverT = hover === null ? null : hover * xmax;
  const values =
    hoverT === null
      ? []
      : series.map((s) => ({
          ...s,
          row: s.rows.reduce((a, b) =>
            Math.abs(a.Time - hoverT) <= Math.abs(b.Time - hoverT) ? a : b,
          ),
        }));
  const selectedT = values[0]?.row.Time;
  return (
    <div className="chart-wrap" ref={container}>
      <div className="chart-unit">{unit}</div>
      <svg
        className="line-chart"
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={label}
        onPointerLeave={() => setHover(null)}
        onPointerMove={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          setHover(
            Math.max(
              0,
              Math.min(
                1,
                (((e.clientX - rect.left) / rect.width) * width - left) /
                  (width - left - right),
              ),
            ),
          );
        }}
      >
        <desc>
          横轴为交易推进时间（月），{series.map((s) => s.name).join("、")}
          的时间序列。
        </desc>
        {ticks.map((tick, i) => (
          <g key={i}>
            <line
              x1={left}
              x2={width - right}
              y1={y(tick)}
              y2={y(tick)}
              stroke="#e4eaf2"
              strokeDasharray="4 5"
            />
            <text x={left - 13} y={y(tick) + 4} textAnchor="end">
              {fmt(tick, tick > 1000 ? 0 : 1)}
            </text>
          </g>
        ))}
        {Array.from({ length: 7 }, (_, i) => (xmax * i) / 6).map((t) => (
          <text key={t} x={x(t)} y={height - 23} textAnchor="middle">
            {fmt(t, Number.isInteger(t) ? 0 : 1)}
          </text>
        ))}
        <line
          x1={left}
          x2={width - right}
          y1={height - bottom}
          y2={height - bottom}
          stroke="#dce4ee"
        />
        {series.map((s) => (
          <path
            key={s.name}
            d={s.rows
              .map(
                (r, i) =>
                  `${i ? "L" : "M"} ${x(r.Time).toFixed(2)} ${y(r[s.key]).toFixed(2)}`,
              )
              .join(" ")}
            fill="none"
            stroke={s.color}
            strokeWidth={s.dashed ? 2 : 2.8}
            strokeDasharray={s.dashed ? "6 5" : undefined}
            strokeLinejoin="round"
            strokeLinecap="round"
          />
        ))}
        {values.length > 0 && (
          <g>
            <line
              x1={x(selectedT)}
              x2={x(selectedT)}
              y1={top}
              y2={height - bottom}
              stroke="#a6b4c5"
              strokeDasharray="3 4"
            />
            {values.map((s) => (
              <circle
                key={s.name}
                cx={x(s.row.Time)}
                cy={y(s.row[s.key])}
                r="4"
                fill="white"
                stroke={s.color}
                strokeWidth="2"
              />
            ))}
          </g>
        )}
      </svg>
      {values.length > 0 && (
        <div
          className="chart-tooltip"
          style={{ left: `${Math.min(70, Math.max(12, hover * 85))}%` }}
        >
          <strong>第 {Number(selectedT.toFixed(3))} 月</strong>
          {values.map((s) => (
            <span key={s.name}>
              <i style={{ background: s.color }} />
              {s.name}
              <b>{fmt(s.row[s.key])}</b>
            </span>
          ))}
        </div>
      )}
      <div className="axis-label">交易推进时间（月）</div>
      <div className="chart-legend">
        {series.map((s) => (
          <span key={s.name}>
            <i
              style={{
                borderColor: s.color,
                borderTopStyle: s.dashed ? "dashed" : "solid",
              }}
            />
            {s.name}
          </span>
        ))}
      </div>
    </div>
  );
}
