import React from "react";
import Icon from "./Icon.jsx";
import ParameterInput from "./ParameterInput.jsx";
import LineChart from "./LineChart.jsx";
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
    const name = part.startsWith('"') ? part.slice(1, -1) : null,
      id = name ? index.byName[name] : null;
    return id ? (
      <button
        key={i}
        className="formula-variable"
        onClick={() => onNode(id)}
        title={`查看 ${name}`}
      >
        {name}
      </button>
    ) : (
      <span key={i}>{part}</span>
    );
  });
}

export default function NodeInspector({
  active,
  index,
  result,
  baseline,
  at,
  parameters,
  onNode,
  onParameter,
  onRun,
  onNeighborhood,
  onBack,
  busy,
  dirty,
}) {
  const v = index.variables[active],
    current = nodeValue(active, result, at),
    base = nodeValue(active, baseline, at);
  const trace = calculationTrace(v, result, at, index);
  const source = v.comment
    .split("\n")
    .filter((s) => /^(来源[：:]|《|\d{4}[-年])/.test(s));
  const sourceSummary = v.comment
    .split("\n")
    .find((s) => s.trim() && !s.startsWith("["));
  const relationships = [
    ["直接输入因素", v.dependencies],
    ["该节点传导到", index.dependents[active]],
  ];
  return (
    <section className="panel node-inspector" aria-label="节点计算详情">
      <div className="panel-title">
        <h2>节点计算详情</h2>
        <button className="text-button" onClick={onBack}>
          返回传导图 ↑
        </button>
      </div>
      <div className="inspector-heading">
        <div>
          <span
            className={`node-kind-label ${v.type === "存量" ? "stock" : ""}`}
          >
            {v.type}
          </span>
          <span className="inspector-group">
            {v.group} · {active}
          </span>
          <h3>{v.name}</h3>
          <p>
            {MECHANISMS[active] ||
              (v.editable
                ? "外部输入进入模型，数值可在此修改并重新仿真。"
                : "由下列公式及其输入因素计算。")}
          </p>
        </div>
        <div className="inspector-value">
          <strong data-testid="inspector-current">
            {valueText(current, v.units)}
          </strong>
          <span>{unit(v.units)}</span>
          <small>
            基准 {valueText(base, v.units)} · 变化{" "}
            {deltaText(current - base, v.units)}
          </small>
        </div>
      </div>
      <div className="inspector-grid">
        <div className="inspector-main">
          <div className="formula-section">
            <div className="section-caption">
              原始模型公式<span>点选公式中的变量继续追溯</span>
            </div>
            <div className="live-formula" data-testid="node-formula">
              <Formula variable={v} index={index} onNode={onNode} />
            </div>
          </div>
          <div className="substitution-section">
            <div className="section-caption">
              {trace.title}
              <span>第 {result.rows[at].Time} 月</span>
            </div>
            <div className="substitution" data-testid="substitution">
              {trace.text}
            </div>
            <p>{trace.note}</p>
          </div>
          {v.editable && (
            <div className="inline-parameter">
              <ParameterInput
                label="修改该节点输入"
                value={parameters[active] ?? v.default}
                suffix={unit(v.units)}
                min={v.minimum}
                max={v.maximum}
                disabled={busy}
                onChange={(n) => onParameter(active, n)}
              />
              <button
                className="button primary"
                disabled={busy}
                onClick={onRun}
              >
                {busy ? "计算中…" : "运行并更新传导图"}
              </button>
              <small>
                {dirty
                  ? "输入已修改；图中仍为上次成功运行的数值。"
                  : `模型默认 ${valueText(v.default, v.units)} ${unit(v.units)}`}
              </small>
            </div>
          )}
          <div className="inspector-source">
            <div className="section-caption">
              数据来源与取值依据
              <span className="source-status">{v.status}</span>
            </div>
            {source.length ? (
              source.map((s, i) => <p key={i}>{s}</p>)
            ) : (
              <p>{sourceSummary || "按原模型方程计算。"}</p>
            )}
            <details>
              <summary>查看完整定义与模型注释</summary>
              <div className="source-text">{v.comment}</div>
            </details>
          </div>
        </div>
        <div className="inspector-relations">
          {relationships.map(([title, ids]) => (
            <section key={title}>
              <div className="section-caption">
                {title}
                <span>{ids.length} 个节点</span>
              </div>
              {ids.length ? (
                <div className="relation-list">
                  {ids.map((id) => {
                    const item = index.variables[id];
                    return (
                      <button key={id} onClick={() => onNode(id)}>
                        <span>
                          <b>{item.name}</b>
                          <small>
                            {item.type} · {unit(item.units)}
                          </small>
                        </span>
                        <strong>
                          {valueText(nodeValue(id, result, at), item.units)}
                          <Icon name="chevron" size={12} />
                        </strong>
                      </button>
                    );
                  })}
                </div>
              ) : (
                <p className="relation-empty">
                  {title === "直接输入因素"
                    ? "外生输入或固定常数"
                    : "最终输出 / 独立记录项"}
                </p>
              )}
            </section>
          ))}
          <button className="button full" onClick={onNeighborhood}>
            <Icon name="chart" size={15} />
            展开此节点的全部依赖图
          </button>
        </div>
      </div>
      {!["时间设置"].includes(v.group) && (
        <details className="node-series">
          <summary>查看此节点的时间序列</summary>
          <LineChart
            unit={unit(v.units)}
            height={240}
            label={`${v.name}时间序列`}
            series={[
              {
                name: "基准情景",
                rows: baseline.rows,
                key: active,
                color: "#9caec6",
                dashed: true,
              },
              {
                name: "当前情景",
                rows: result.rows,
                key: active,
                color: "#2166d1",
              },
            ]}
          />
        </details>
      )}
    </section>
  );
}
