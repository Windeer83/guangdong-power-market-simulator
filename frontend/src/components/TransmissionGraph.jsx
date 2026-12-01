import React, {
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import Icon from "./Icon.jsx";
import { unit } from "../lib.js";
import {
  FACTOR_ROOT,
  GRAPH_SIZE,
  MECHANISMS,
  SHORT_NAMES,
  deltaText,
  layoutFactors,
  nodeValue,
  valueText,
} from "../transmission.js";

export default function TransmissionGraph({
  index,
  expanded,
  active,
  result,
  baseline,
  at,
  onNode,
  onExpand,
  onReset,
  onDismiss,
  resetVersion,
}) {
  const viewport = useRef(null),
    timer = useRef(null),
    anchor = useRef(null),
    drag = useRef(null);
  const [size, setSize] = useState({ width: 1200, height: 620 }),
    [zoom, setZoom] = useState(1),
    [dragging, setDragging] = useState(false);
  const layout = useMemo(
    () => layoutFactors(index, expanded),
    [index, expanded],
  );
  const { nodeWidth, nodeHeight } = GRAPH_SIZE;
  const width = Math.max(layout.width * zoom, size.width),
    height = Math.max(layout.height * zoom, size.height);
  const offsetX = (width / zoom - layout.width) / 2,
    offsetY = (height / zoom - layout.height) / 2;
  const positions = Object.fromEntries(
    layout.nodes.map((n) => [
      n.id,
      { ...n, x: n.x + offsetX, y: n.y + offsetY },
    ]),
  );
  useEffect(() => {
    const observer = new ResizeObserver(([entry]) =>
      setSize({
        width: entry.contentRect.width,
        height: entry.contentRect.height,
      }),
    );
    observer.observe(viewport.current);
    const cancelClick = () => clearTimeout(timer.current);
    window.addEventListener("scroll", cancelClick);
    return () => {
      observer.disconnect();
      clearTimeout(timer.current);
      window.removeEventListener("scroll", cancelClick);
    };
  }, []);
  useLayoutEffect(() => {
    if (anchor.current) {
      const n = positions[anchor.current.id];
      if (n) {
        viewport.current.scrollLeft = n.x * zoom - anchor.current.x;
        viewport.current.scrollTop = n.y * zoom - anchor.current.y;
      }
      anchor.current = null;
    }
  }, [layout, zoom, size]);
  useEffect(() => {
    setZoom(1);
    viewport.current.scrollTo({ left: 0, top: 0 });
  }, [resetVersion]);
  function expand(id, element) {
    clearTimeout(timer.current);
    const rect = element.getBoundingClientRect(),
      view = viewport.current.getBoundingClientRect();
    anchor.current = { id, x: rect.left - view.left, y: rect.top - view.top };
    onExpand(id);
  }
  function select(id, event) {
    clearTimeout(timer.current);
    if (event.detail > 1) return;
    const element = event.currentTarget,
      rect = element.getBoundingClientRect().toJSON();
    if (event.detail === 0) onNode(id, rect, element);
    else timer.current = setTimeout(() => onNode(id, rect, element), 230);
  }
  function startDrag(event) {
    clearTimeout(timer.current);
    if (event.button !== 0 || event.target.closest("button")) return;
    onDismiss();
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      left: viewport.current.scrollLeft,
      top: viewport.current.scrollTop,
    };
    viewport.current.setPointerCapture(event.pointerId);
    setDragging(true);
  }
  return (
    <>
      <div className="factor-map-toolbar">
        <div className="factor-map-legend">
          <span>
            <i className="legend-input" />
            输入参数
          </span>
          <span>
            <i className="legend-derived" />
            计算因素
          </span>
          <span>
            <i className="legend-stock" />
            签约状态
          </span>
        </div>
        <div className="factor-map-controls">
          <button className="map-reset" onClick={onReset}>
            <Icon name="reset" size={13} />
            收起展开
          </button>
          <div className="map-zoom">
            <button
              aria-label="缩小因素图"
              onClick={() => {
                onDismiss();
                setZoom((z) => Math.max(0.05, z - 0.15));
              }}
            >
              −
            </button>
            <span>{Math.round(zoom * 100)}%</span>
            <button
              aria-label="放大因素图"
              onClick={() => {
                onDismiss();
                setZoom((z) => Math.min(2, z + 0.15));
              }}
            >
              +
            </button>
            <button
              className="fit-map"
              onClick={() => {
                onDismiss();
                setZoom(
                  Math.max(
                    0.05,
                    Math.min(
                      size.width / layout.width,
                      size.height / layout.height,
                      1,
                    ),
                  ),
                );
              }}
            >
              适应全图
            </button>
          </div>
        </div>
      </div>
      <div
        className={`factor-viewport ${dragging ? "dragging" : ""}`}
        ref={viewport}
        tabIndex={0}
        aria-label="价格影响因素图，可拖动空白区域或滚动查看"
        onScroll={() => {
          clearTimeout(timer.current);
          onDismiss();
        }}
        onPointerDown={startDrag}
        onPointerMove={(event) => {
          if (drag.current) {
            viewport.current.scrollLeft =
              drag.current.left + drag.current.x - event.clientX;
            viewport.current.scrollTop =
              drag.current.top + drag.current.y - event.clientY;
          }
        }}
        onPointerUp={() => {
          drag.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          drag.current = null;
          setDragging(false);
        }}
      >
        <div style={{ width, height }}>
          <div
            className="factor-canvas"
            style={{
              width: width / zoom,
              height: height / zoom,
              transform: `scale(${zoom})`,
            }}
          >
            <svg
              className="factor-connections"
              width={width / zoom}
              height={height / zoom}
              aria-label="实际公式依赖连线"
            >
              <defs>
                <marker
                  id="factor-arrow"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#9db1cb" />
                </marker>
                <marker
                  id="factor-arrow-active"
                  viewBox="0 0 10 10"
                  refX="9"
                  refY="5"
                  markerWidth="6"
                  markerHeight="6"
                  orient="auto-start-reverse"
                >
                  <path d="M 0 0 L 10 5 L 0 10 z" fill="#3278cd" />
                </marker>
              </defs>
              {layout.edges.map(({ source, target }) => {
                const a = positions[source],
                  b = positions[target],
                  forward = b.x > a.x,
                  selected = source === active || target === active;
                const sx = a.x + nodeWidth,
                  sy = a.y + nodeHeight / 2,
                  tx = b.x - 3,
                  ty = b.y + nodeHeight / 2,
                  bend = Math.max(30, (tx - sx) / 2);
                const d = forward
                  ? `M${sx},${sy} C${sx + bend},${sy} ${tx - bend},${ty} ${tx},${ty}`
                  : b.x === a.x
                    ? `M${a.x},${sy} C${a.x - 44},${sy} ${b.x - 44},${ty} ${b.x - 3},${ty}`
                    : `M${a.x},${sy} C${a.x - 44},${sy} ${b.x + nodeWidth + 44},${ty} ${b.x + nodeWidth + 3},${ty}`;
                return (
                  <path
                    key={`${source}:${target}`}
                    d={d}
                    className={selected ? "selected" : ""}
                    stroke={selected ? "#3278cd" : "#b6c6d9"}
                    strokeWidth={selected ? 2 : 1.4}
                    fill="none"
                    markerEnd={`url(#factor-arrow${selected ? "-active" : ""})`}
                  >
                    <title>
                      {index.variables[source].name} →{" "}
                      {index.variables[target].name}
                    </title>
                  </path>
                );
              })}
            </svg>
            {layout.nodes.map((n) => {
              const v = index.variables[n.id],
                p = positions[n.id],
                current = nodeValue(n.id, result, at),
                delta = current - nodeValue(n.id, baseline, at);
              const kind =
                v.type === "存量"
                  ? "stock"
                  : v.type === "参数"
                    ? "input"
                    : "derived";
              const open = expanded.has(n.id),
                count = v.dependencies.length;
              const hidden = v.dependencies.filter(
                (id) => !positions[id],
              ).length;
              return (
                <button
                  key={n.id}
                  className={`factor-node ${kind} ${n.id === FACTOR_ROOT ? "root" : ""} ${n.id === active ? "selected" : ""}`}
                  style={{
                    left: p.x,
                    top: p.y,
                    width: nodeWidth,
                    height: nodeHeight,
                  }}
                  data-testid={`node-${n.id}`}
                  data-node-id={n.id}
                  aria-label={`${v.name}，单击查看公式，双击${open ? "收起" : "展开"}依赖`}
                  aria-expanded={count ? open : undefined}
                  aria-keyshortcuts="Shift+Enter"
                  onClick={(e) => select(n.id, e)}
                  onDoubleClick={(e) => expand(n.id, e.currentTarget)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && e.shiftKey) {
                      e.preventDefault();
                      expand(n.id, e.currentTarget);
                    }
                  }}
                >
                  <div className="factor-node-title">
                    <span title={v.name}>{SHORT_NAMES[n.id] || v.name}</span>
                    <i />
                  </div>
                  <div className="factor-node-value">
                    <b>{valueText(current, v.units)}</b>
                    <small>{unit(v.units)}</small>
                  </div>
                  <div
                    className={`factor-node-delta ${delta > 1e-8 ? "up" : delta < -1e-8 ? "down" : ""}`}
                  >
                    较基准 {deltaText(delta, v.units)}
                  </div>
                  <div className="factor-node-hint">
                    <span title={MECHANISMS[n.id] || v.equation}>
                      {MECHANISMS[n.id] ||
                        (v.editable
                          ? "可修改的情景输入"
                          : v.equation.replaceAll('"', ""))}
                    </span>
                    {count > 0 ? (
                      <b
                        title={
                          open
                            ? "双击收起此节点依赖"
                            : `双击展开 ${count} 个直接依赖`
                        }
                      >
                        {open ? "−" : `+${hidden || count}`}
                      </b>
                    ) : (
                      <small>输入</small>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>
      </div>
      <div className="factor-map-foot">
        <span>
          <b>单击</b> 查看公式 · <b>双击</b> 展开 / 收起依赖 ·
          拖动空白区域移动图
        </span>
        <span>
          已显示 {layout.nodes.length} / {Object.keys(index.variables).length}{" "}
          个节点
        </span>
      </div>
    </>
  );
}
