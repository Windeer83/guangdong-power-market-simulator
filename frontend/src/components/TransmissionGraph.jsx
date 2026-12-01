import React, { useEffect, useRef, useState } from "react";
import { unit } from "../lib.js";
import {
  MECHANISMS,
  SHORT_NAMES,
  deltaText,
  nodeValue,
  routeEdges,
  valueText,
} from "../transmission.js";

export default function TransmissionGraph({
  route,
  index,
  active,
  neighborhood,
  result,
  baseline,
  at,
  onNode,
  onEdge,
}) {
  const viewport = useRef(null),
    [available, setAvailable] = useState(1200),
    [zoom, setZoom] = useState(1);
  useEffect(() => {
    const observer = new ResizeObserver((entries) =>
      setAvailable(entries[0].contentRect.width),
    );
    observer.observe(viewport.current);
    return () => observer.disconnect();
  }, []);
  let nodes, edges, headings;
  if (neighborhood) {
    const upstream = index.variables[active].dependencies,
      downstream = index.dependents[active];
    const count = Math.max(upstream.length, downstream.length, 1);
    nodes = [
      ...upstream.map((id, row) => ({ id, key: `${id}-in`, col: 0, row })),
      { id: active, key: "focus", col: 1, row: (count - 1) / 2 },
      ...downstream.map((id, row) => ({ id, key: `${id}-out`, col: 2, row })),
    ];
    edges = [
      ...upstream.map((id) => ({
        source: `${id}-in`,
        target: "focus",
        path: [id, active],
      })),
      ...downstream.map((id) => ({
        source: "focus",
        target: `${id}-out`,
        path: [active, id],
      })),
    ];
    headings = ["直接输入 / 上游因素", "当前节点", "直接使用此值的节点"];
  } else {
    nodes = route.nodes.map((n) => ({ ...n, key: n.id }));
    edges = routeEdges(route, index).map((e) => ({
      ...e,
      source: e.from,
      target: e.to,
    }));
    headings = route.headings;
  }
  const nodeWidth = neighborhood ? 230 : 166,
    columnWidth = neighborhood ? 340 : 193;
  nodes = nodes.map((n) => ({
    ...n,
    x: 22 + n.col * columnWidth,
    y: 55 + n.row * 135,
  }));
  const byKey = Object.fromEntries(nodes.map((n) => [n.key, n]));
  const width = Math.max(...nodes.map((n) => n.x)) + nodeWidth + 22;
  const height = Math.max(...nodes.map((n) => n.y)) + 150;
  const scale = Math.min(1, Math.max(0.88, available / width)) * zoom;
  useEffect(() => {
    if (neighborhood && viewport.current) {
      const focus = nodes.find((n) => n.key === "focus");
      viewport.current.scrollTop = Math.max(0, focus.y * scale - 180);
      viewport.current.scrollLeft = Math.max(
        0,
        (focus.x + nodeWidth / 2) * scale - viewport.current.clientWidth / 2,
      );
    } else if (viewport.current) {
      viewport.current.scrollTop = 0;
      viewport.current.scrollLeft = 0;
    }
  }, [neighborhood, active, route.id]);
  return (
    <>
      <div className="map-tools">
        <div className="map-legend">
          <span>
            <i className="legend-input" />
            输入参数
          </span>
          <span>
            <i className="legend-derived" />
            计算节点
          </span>
          <span>
            <i className="legend-stock" />
            动态存量
          </span>
          <span className="legend-edge">虚线可展开中间步骤</span>
        </div>
        <div className="map-zoom">
          <button
            aria-label="缩小传导图"
            onClick={() => setZoom((z) => Math.max(0.5, z - 0.15))}
          >
            −
          </button>
          <span>{Math.round(scale * 100)}%</span>
          <button
            aria-label="放大传导图"
            onClick={() => setZoom((z) => Math.min(1.8, z + 0.15))}
          >
            +
          </button>
          <button
            className="fit-map"
            onClick={() =>
              setZoom(
                available /
                  width /
                  Math.min(1, Math.max(0.88, available / width)),
              )
            }
          >
            适应全图
          </button>
        </div>
      </div>
      <div
        className="transmission-viewport"
        ref={viewport}
        tabIndex={0}
        aria-label="价格传导图，可滚动并点选节点"
      >
        <div style={{ width: width * scale, height: height * scale }}>
          <div
            className="transmission-canvas"
            style={{ width, height, transform: `scale(${scale})` }}
          >
            {headings.map((label, col) => (
              <div
                className="map-column-title"
                key={label}
                style={{ left: 22 + col * columnWidth, width: nodeWidth }}
              >
                <span>{String(col + 1).padStart(2, "0")}</span>
                {label}
              </div>
            ))}
            <svg
              className="map-connections"
              width={width}
              height={height}
              aria-label="节点之间的公式依赖"
            >
              <defs>
                <marker
                  id="arrow-normal"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#94aac5" />
                </marker>
                <marker
                  id="arrow-selected"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#2b71ce" />
                </marker>
              </defs>
              {edges.map((edge, i) => {
                const a = byKey[edge.source],
                  b = byKey[edge.target],
                  backward = b.col <= a.col;
                const sx = a.x + nodeWidth,
                  sy = a.y + 55,
                  tx = b.x - 3,
                  ty = b.y + 55;
                const bend = backward ? 72 : Math.max(16, (tx - sx) * 0.5);
                const d = backward
                  ? `M${a.x + nodeWidth / 2},${a.y + 112} C${a.x + nodeWidth / 2},${a.y + 160} ${b.x + nodeWidth / 2},${b.y + 160} ${b.x + nodeWidth / 2},${b.y + 114}`
                  : `M${sx},${sy} C${sx + bend},${sy} ${tx - bend},${ty} ${tx},${ty}`;
                const selected = edge.path.includes(active),
                  collapsed = edge.path.length > 2;
                return (
                  <g
                    key={`${edge.source}:${edge.target}:${i}`}
                    className="map-edge"
                    role="button"
                    tabIndex={0}
                    aria-label={`查看路径：${edge.path.map((id) => index.variables[id].name).join(" → ")}`}
                    onClick={() => onEdge(edge.path)}
                    onKeyDown={(e) => {
                      if (e.key === "Enter" || e.key === " ") {
                        e.preventDefault();
                        onEdge(edge.path);
                      }
                    }}
                  >
                    <title>
                      {edge.path
                        .map((id) => index.variables[id].name)
                        .join(" → ")}
                    </title>
                    <path
                      d={d}
                      stroke="transparent"
                      strokeWidth="15"
                      fill="none"
                    />
                    <path
                      d={d}
                      className={selected ? "edge-selected" : ""}
                      stroke={selected ? "#2b71ce" : "#b4c3d5"}
                      strokeWidth={selected ? 2 : 1.3}
                      strokeDasharray={collapsed ? "5 4" : undefined}
                      fill="none"
                      markerEnd={`url(#arrow-${selected ? "selected" : "normal"})`}
                    />
                    {collapsed && !backward && (
                      <text
                        x={(sx + tx) / 2}
                        y={(sy + ty) / 2 - 8}
                        textAnchor="middle"
                      >
                        +{edge.path.length - 2} 步
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>
            {nodes.map((n) => {
              const v = index.variables[n.id],
                value = nodeValue(n.id, result, at),
                before = nodeValue(n.id, baseline, at),
                delta = value - before;
              const kind =
                v.type === "存量" ? "stock" : v.editable ? "input" : "derived";
              return (
                <button
                  key={n.key}
                  type="button"
                  data-testid={`node-${n.id}`}
                  className={`transmission-node ${kind} ${n.id === active ? "selected" : ""} ${Math.abs(delta) > 1e-8 ? "has-change" : ""}`}
                  style={{ left: n.x, top: n.y, width: nodeWidth }}
                  onClick={() => onNode(n.id)}
                  aria-label={`${v.name}，${valueText(value, v.units)} ${unit(v.units)}，查看公式`}
                >
                  <div className="node-title">
                    <span>{SHORT_NAMES[n.id] || v.name}</span>
                    <i title={v.type} />
                  </div>
                  <div className="node-value">
                    <b>{valueText(value, v.units)}</b>
                    <small>{unit(v.units)}</small>
                  </div>
                  <div
                    className={`node-delta ${delta > 1e-8 ? "positive" : delta < -1e-8 ? "negative" : ""}`}
                  >
                    较基准 {deltaText(delta, v.units)}
                  </div>
                  <div
                    className="node-equation-preview"
                    title={MECHANISMS[n.id] || v.equation}
                  >
                    {MECHANISMS[n.id] || v.equation.replaceAll('"', "")}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="map-instruction">
        点选节点查看公式、数值代入和全部上下游；点选连线展开完整路径。节点差值均与同一时点的基准情景比较。
      </div>
    </>
  );
}
