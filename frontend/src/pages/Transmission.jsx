import React, { useCallback, useMemo, useRef, useState } from "react";
import Icon from "../components/Icon.jsx";
import TransmissionGraph from "../components/TransmissionGraph.jsx";
import NodeInspector from "../components/NodeInspector.jsx";
import { PRESETS, fmt, jsonDownload, unit } from "../lib.js";
import {
  FACTOR_ROOT,
  deltaText,
  factorIndex,
  factorSnapshot,
  nodeValue,
  revealFactor,
  valueText,
} from "../transmission.js";
import "../transmission.css";

export default function Transmission({
  model,
  result,
  baseline,
  parameters,
  preset,
  busy,
  dirty,
  error,
  onPreset,
  onParameter,
  onRun,
  onParameters,
}) {
  const index = useMemo(() => factorIndex(model), [model]);
  const [active, setActive] = useState(FACTOR_ROOT),
    [expanded, setExpanded] = useState(() => new Set());
  const [selection, setSelection] = useState(null),
    [timeIndex, setTimeIndex] = useState(null),
    [resetVersion, setResetVersion] = useState(0);
  const [query, setQuery] = useState(""),
    [searchOpen, setSearchOpen] = useState(false);
  const searchInput = useRef(null);
  const at = Math.min(
      timeIndex ?? result.rows.length - 1,
      result.rows.length - 1,
    ),
    row = result.rows[at],
    base = baseline.rows[at];
  const variables = useMemo(() => Object.values(index.variables), [index]);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return variables.filter(
      (v) => !q || `${v.id} ${v.name} ${v.group}`.toLowerCase().includes(q),
    );
  }, [variables, query]);
  const dismiss = useCallback(() => setSelection(null), []);
  function selectNode(id, anchor, origin) {
    if (!index.variables[id]) return;
    setActive(id);
    setSearchOpen(false);
    setSelection((previous) => ({
      id,
      anchor:
        anchor ||
        previous?.anchor ||
        searchInput.current.getBoundingClientRect().toJSON(),
      origin: origin || previous?.origin,
    }));
  }
  function expandNode(id) {
    setActive(id);
    setSelection(null);
    setSearchOpen(false);
    if (!index.variables[id].dependencies.length) return;
    setExpanded((previous) => {
      const next = revealFactor(id, index, previous);
      if (previous.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }
  function resetGraph() {
    setExpanded(new Set());
    setActive(FACTOR_ROOT);
    setSelection(null);
    setResetVersion((v) => v + 1);
  }
  function selectSearch(id) {
    selectNode(
      id,
      searchInput.current.getBoundingClientRect().toJSON(),
      searchInput.current,
    );
  }
  function exportFactors() {
    jsonDownload(
      factorSnapshot(index, result, baseline, at, expanded),
      `${result.name}_第${row.Time}月_价格影响因素.json`,
    );
  }
  return (
    <div className="transmission-page">
      <section
        className="panel transmission-context"
        aria-label="情景与查看时点"
      >
        <div className="context-scenario">
          <div>
            <span className="section-eyebrow">运行情景</span>
            <strong>{result.name}</strong>
            <span className="demo-tag">演示参数</span>
          </div>
          <div className="quick-scenarios">
            {PRESETS.map((p) => (
              <button
                key={p.id}
                title={p.detail}
                disabled={busy}
                aria-pressed={preset === p.id && !dirty}
                className={preset === p.id && !dirty ? "selected" : ""}
                onClick={() => onPreset(p)}
              >
                {p.name}
              </button>
            ))}
            <button onClick={onParameters}>
              <Icon name="sliders" size={13} />
              自定义参数
            </button>
          </div>
        </div>
        <div className="context-price">
          <span>
            当前时点潜在议价价格 <small>元/MWh</small>
          </span>
          <button
            className="potential-value-button"
            title="查看潜在议价价格公式"
            onClick={(e) =>
              selectNode(
                FACTOR_ROOT,
                e.currentTarget.getBoundingClientRect().toJSON(),
                e.currentTarget,
              )
            }
          >
            <strong data-testid="transmission-price">{fmt(row.MODEL)}</strong>
            <Icon name="info" size={14} />
          </button>
          <p>
            基准 {fmt(base.MODEL)}
            <b data-testid="transmission-delta">
              {deltaText(row.MODEL - base.MODEL)} <small>较基准</small>
            </b>
          </p>
        </div>
        <div className="context-time">
          <div>
            <label htmlFor="transmission-time">查看情景时点</label>
            <strong>第 {row.Time} 月</strong>
          </div>
          <input
            id="transmission-time"
            aria-label="查看交易推进时点"
            type="range"
            min="0"
            max={result.rows.length - 1}
            step="1"
            value={at}
            onChange={(e) => setTimeIndex(Number(e.target.value))}
          />
          <div className="time-endpoints">
            <button onClick={() => setTimeIndex(0)}>起点 0 月</button>
            <span>交易推进 · 步长 {result.time_step} 月</span>
            <button onClick={() => setTimeIndex(null)}>
              期末 {result.duration} 月
            </button>
          </div>
        </div>
      </section>
      {dirty && (
        <div className="pending-run" role="status">
          <Icon name="info" size={16} />
          <span>参数已修改。运行后更新因素图和潜在议价价格。</span>
          <button
            className="button primary small"
            onClick={onRun}
            disabled={busy}
          >
            {busy ? "计算中…" : "运行并更新"}
          </button>
        </div>
      )}
      <section
        className="panel factor-map-panel"
        aria-label="统一价格影响因素图"
      >
        <div className="factor-map-heading">
          <div>
            <h2>价格影响因素图</h2>
            <p>成本、供需、风险与市场预期共同形成潜在议价价格</p>
          </div>
          <div className="factor-map-actions">
            <div className="node-search">
              <Icon name="search" size={16} />
              <input
                ref={searchInput}
                aria-label="搜索价格影响因素"
                placeholder={`搜索 ${variables.length} 个上游因素与参数`}
                value={query}
                onFocus={() => setSearchOpen(true)}
                onChange={(e) => {
                  setQuery(e.target.value);
                  setSearchOpen(true);
                }}
                onKeyDown={(e) => {
                  if (e.key === "Escape") setSearchOpen(false);
                  if (e.key === "Enter" && filtered.length)
                    selectSearch(filtered[0].id);
                }}
              />
              {searchOpen && (
                <div className="node-search-results">
                  <div className="search-results-heading">
                    <span>{filtered.length} 个匹配节点</span>
                    <button
                      aria-label="关闭节点搜索"
                      onClick={() => setSearchOpen(false)}
                    >
                      <Icon name="close" size={14} />
                    </button>
                  </div>
                  <div>
                    {filtered.map((v) => (
                      <button
                        key={v.id}
                        data-search-id={v.id}
                        onClick={() => selectSearch(v.id)}
                      >
                        <span>
                          <b>{v.name}</b>
                          <small>
                            {v.group} · {v.id}
                          </small>
                        </span>
                        <strong>
                          {valueText(nodeValue(v.id, result, at), v.units)}
                          <small>{unit(v.units)}</small>
                        </strong>
                      </button>
                    ))}
                    {!filtered.length && (
                      <p>没有匹配的上游因素，请尝试其他名称或编号。</p>
                    )}
                  </div>
                </div>
              )}
            </div>
            <button className="button small" onClick={exportFactors}>
              <Icon name="down" size={14} />
              导出因素
            </button>
          </div>
        </div>
        <TransmissionGraph
          {...{ index, expanded, active, result, baseline, at, resetVersion }}
          onNode={selectNode}
          onExpand={expandNode}
          onReset={resetGraph}
          onDismiss={dismiss}
        />
      </section>
      <p className="factor-page-note">
        节点值来自当前情景；输入参数可设定，计算因素按公式推导。单击查看公式与来源，双击继续展开上游。
      </p>
      {selection && (
        <NodeInspector
          {...{
            selection,
            index,
            result,
            baseline,
            at,
            parameters,
            busy,
            dirty,
            expanded,
            onParameter,
            onRun,
            error,
          }}
          onNode={(id) => selectNode(id)}
          onExpand={expandNode}
          onClose={dismiss}
        />
      )}
    </div>
  );
}
