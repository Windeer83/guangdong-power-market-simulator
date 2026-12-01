import React, { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import Icon from "./Icon.jsx";
import ParameterInput from "./ParameterInput.jsx";
import { unit } from "../lib.js";
import {
  calculationTrace,
  deltaText,
  MECHANISMS,
  nodeValue,
  valueText,
} from "../transmission.js";

function Formula({ variable, index, onNode }) {
  return variable.equation.split(/("[^"]+")/g).map((part, i) => {
    const id = part.startsWith('"') ? index.byName[part.slice(1, -1)] : null;
    return id ? (
      <button key={i} className="formula-variable" onClick={() => onNode(id)}>
        {part.slice(1, -1)}
      </button>
    ) : (
      <span key={i}>{part}</span>
    );
  });
}

export default function NodeInspector({
  selection,
  index,
  result,
  baseline,
  at,
  parameters,
  onNode,
  onParameter,
  onRun,
  onExpand,
  onClose,
  busy,
  dirty,
  expanded,
  error,
}) {
  const panel = useRef(null),
    [position, setPosition] = useState({
      left: 16,
      top: 88,
      visibility: "hidden",
    });
  const id = selection.id,
    v = index.variables[id],
    current = nodeValue(id, result, at),
    base = nodeValue(id, baseline, at),
    trace = calculationTrace(v, result, at, index);
  const source = v.comment
    .split("\n")
    .filter((s) => /^(来源[：:]|《|\d{4}[-年])/.test(s));
  const summary = v.comment
    .split("\n")
    .find((s) => s.trim() && !s.startsWith("["));
  useLayoutEffect(() => {
    function place() {
      const margin = 16,
        width = Math.min(460, window.innerWidth - 2 * margin),
        rect = selection.anchor;
      const actualHeight = panel.current.getBoundingClientRect().height;
      let left = rect.right + 12;
      if (left + width > window.innerWidth - margin)
        left = rect.left - width - 12;
      if (left < margin)
        left = Math.max(margin, (window.innerWidth - width) / 2);
      const top = Math.max(
        84,
        Math.min(rect.top, window.innerHeight - actualHeight - margin),
      );
      setPosition((previous) =>
        previous.left === left &&
        previous.top === top &&
        previous.width === width &&
        previous.visibility === "visible"
          ? previous
          : { left, top, width, visibility: "visible" },
      );
    }
    place();
    const observer = new ResizeObserver(place);
    observer.observe(panel.current);
    window.addEventListener("resize", place);
    return () => {
      observer.disconnect();
      window.removeEventListener("resize", place);
    };
  }, [selection.anchor, id]);
  useEffect(() => {
    function closeKey(e) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        selection.origin?.focus({ preventScroll: true });
      }
    }
    function outside(e) {
      if (
        !panel.current?.contains(e.target) &&
        !e.target.closest(".factor-node, .node-search, .potential-value-button")
      )
        onClose();
    }
    document.addEventListener("keydown", closeKey);
    document.addEventListener("pointerdown", outside);
    window.addEventListener("scroll", onClose);
    return () => {
      document.removeEventListener("keydown", closeKey);
      document.removeEventListener("pointerdown", outside);
      window.removeEventListener("scroll", onClose);
    };
  }, [onClose, selection.origin]);
  return createPortal(
    <section
      ref={panel}
      className="node-popover"
      style={position}
      role="dialog"
      aria-modal="false"
      aria-label={`${v.name}的公式`}
    >
      <header className="node-popover-heading">
        <div>
          <span>
            {v.group} · {id}
          </span>
          <h2>{v.name}</h2>
        </div>
        <button
          className="icon-button"
          onClick={onClose}
          aria-label="关闭节点公式"
        >
          <Icon name="close" size={17} />
        </button>
      </header>
      <div className="node-popover-scroll">
        <div className="popover-metric">
          <div>
            <strong data-testid="inspector-current">
              {valueText(current, v.units)}
            </strong>
            <small>{unit(v.units)}</small>
          </div>
          <span>
            {v.type} · 第 {result.rows[at].Time} 月
          </span>
          <p>
            基准 {valueText(base, v.units)} · 变化{" "}
            {deltaText(current - base, v.units)}
          </p>
        </div>
        <p className="node-mechanism">
          {MECHANISMS[id] ||
            (v.editable
              ? "情景输入，可修改后重新计算。"
              : "由以下公式及输入因素计算。")}
        </p>
        <div className="popover-section">
          <div className="section-caption">
            计算公式<span>点击变量继续查看</span>
          </div>
          <div className="live-formula" data-testid="node-formula">
            <Formula variable={v} index={index} onNode={onNode} />
          </div>
        </div>
        <div className="popover-section">
          <div className="section-caption">{trace.title}</div>
          <div className="substitution" data-testid="substitution">
            {trace.text}
          </div>
          <p className="trace-note">{trace.note}</p>
        </div>
        {error && (
          <p className="popover-error" role="alert">
            {error}
          </p>
        )}
        {v.editable && (
          <div className="inline-parameter">
            <ParameterInput
              label="修改该节点输入"
              value={parameters[id] ?? v.default}
              suffix={unit(v.units)}
              min={v.minimum}
              max={v.maximum}
              disabled={busy}
              onChange={(n) => onParameter(id, n)}
            />
            <button className="button primary" onClick={onRun} disabled={busy}>
              {busy ? "计算中…" : "运行并更新"}
            </button>
            <small>
              {dirty
                ? "输入已修改；显示值为上次成功运行结果。"
                : `模型默认值：${valueText(v.default, v.units)} ${unit(v.units)}`}
            </small>
          </div>
        )}
        {!!v.dependencies.length && (
          <div className="popover-section">
            <div className="section-caption">
              直接依赖<span>{v.dependencies.length} 个</span>
            </div>
            <div className="popover-dependencies">
              {v.dependencies.map((dep) => (
                <button key={dep} onClick={() => onNode(dep)}>
                  <span>{index.variables[dep].name}</span>
                  <b>
                    {valueText(
                      nodeValue(dep, result, at),
                      index.variables[dep].units,
                    )}
                  </b>
                </button>
              ))}
            </div>
          </div>
        )}
        <details className="popover-source">
          <summary>
            来源与取值依据 <span>{v.status}</span>
          </summary>
          {source.length ? (
            source.map((s, i) => <p key={i}>{s}</p>)
          ) : (
            <p>{summary || "按原模型方程计算。"}</p>
          )}
          <details>
            <summary>完整定义与注释</summary>
            <p>{v.comment}</p>
          </details>
        </details>
      </div>
      <footer className="node-popover-footer">
        {v.dependencies.length ? (
          <button className="button primary" onClick={() => onExpand(id)}>
            <Icon name="chart" size={14} />
            {expanded.has(id) ? "收起此节点依赖" : "在图中展开依赖"}
          </button>
        ) : (
          <span>此节点为输入参数，无上游依赖。</span>
        )}
        <small>Esc 关闭</small>
      </footer>
    </section>,
    document.body,
  );
}
