import React, { useMemo, useRef, useState } from "react";
import Icon from "../components/Icon.jsx";
import TransmissionGraph from "../components/TransmissionGraph.jsx";
import NodeInspector from "../components/NodeInspector.jsx";
import { PRESETS, fmt, jsonDownload, unit } from "../lib.js";
import {
  ROUTES,
  deltaText,
  modelIndex,
  nodeValue,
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
  onPreset,
  onParameter,
  onRun,
  onParameters,
}) {
  const index = useMemo(() => modelIndex(model), [model]);
  const [active, setActive] = useState("MODEL"),
    [routeId, setRouteId] = useState("overview");
  const [neighborhood, setNeighborhood] = useState(false),
    [timeIndex, setTimeIndex] = useState(null);
  const [path, setPath] = useState(null),
    [query, setQuery] = useState(""),
    [searchOpen, setSearchOpen] = useState(false);
  const [term, setTerm] = useState("cost");
  const graphRef = useRef(null),
    inspectorRef = useRef(null);
  const at = Math.min(
      timeIndex ?? result.rows.length - 1,
      result.rows.length - 1,
    ),
    row = result.rows[at],
    base = baseline.rows[at];
  const account = result.explanation.rows[at],
    baseAccount = baseline.explanation.rows[at];
  const route = ROUTES.find((r) => r.id === routeId);
  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return model.variables.filter(
      (v) => !q || `${v.id} ${v.name} ${v.group}`.toLowerCase().includes(q),
    );
  }, [model, query]);
  const scrollTo = (ref) =>
    requestAnimationFrame(() =>
      ref.current?.scrollIntoView({ behavior: "smooth", block: "start" }),
    );
  function selectNode(id, scroll = true) {
    setActive(id);
    if (!route.nodes.some((n) => n.id === id)) setNeighborhood(true);
    setSearchOpen(false);
    if (scroll) scrollTo(inspectorRef);
  }
  function selectRoute(id) {
    const next = ROUTES.find((r) => r.id === id);
    setRouteId(id);
    setNeighborhood(false);
    setPath(null);
    if (!next.nodes.some((n) => n.id === active))
      setActive(next.nodes.find((n) => n.id === "MODEL") ? "MODEL" : "TARGET");
  }
  function exportTrace() {
    jsonDownload(
      {
        name: result.name,
        time: row.Time,
        time_step: result.time_step,
        duration: result.duration,
        parameters: result.parameters,
        values: row,
        baseline: base,
        price_accounting: account,
        baseline_accounting: baseAccount,
        terms: result.explanation.terms,
        variables: model.variables.map((v) => ({
          id: v.id,
          name: v.name,
          units: v.units,
          type: v.type,
          equation: v.equation,
          dependencies: v.dependencies,
          status: v.status,
          comment: v.comment,
        })),
      },
      `${result.name}_第${row.Time}月_计算依据.json`,
    );
  }
  const pieces = [
    ["A0", "基准截距", account.instant.intercept],
    ["C_MIX", "成本传导", account.instant.cost],
    ["RE", "供需传导", account.instant.supply],
    ["RISK", "峰时 / 曲线风险", row.RISK],
    ["BEHAV", "预期 / 议价", row.BEHAV],
  ];
  const selectedTerm = result.explanation.terms.find((t) => t.id === term);
  const integrationNote =
    term === "initial"
      ? "各品种留存值：本步值 = 上步值 ×（1 − 步长 ÷ 议价调整时间）；初始值取该品种初始议价价格，最后按统计电量加权。"
      : term === "offset"
        ? "各品种偏移分项：本步值 = 上步值 + 步长 ÷ 议价调整时间 ×（品种偏移 − 上步值）；从 0 开始，最后按统计电量加权。"
        : term === "boundary"
          ? "本项 = 各品种权重 ×（限价后均价 − 议价状态）之和；每个时点单独核算限价作用。"
          : "目标价格分项按「本步值 = 上步值 + 步长 ÷ 议价调整时间 ×（上步目标项 − 上步值）」从 0 开始逐步积分。";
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
            当前时点成交价格 <small>元/MWh</small>
          </span>
          <strong data-testid="transmission-price">{fmt(row.TARGET)}</strong>
          <p>
            基准 {fmt(base.TARGET)}
            <b data-testid="transmission-delta">
              {deltaText(row.TARGET - base.TARGET)} <small>较基准</small>
            </b>
          </p>
        </div>
        <div className="context-time">
          <div>
            <label htmlFor="transmission-time">查看交易推进时点</label>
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
            <span>步长 {result.time_step} 月</span>
            <button onClick={() => setTimeIndex(null)}>
              期末 {result.duration} 月
            </button>
          </div>
        </div>
      </section>
      {dirty && (
        <div className="pending-run" role="status">
          <Icon name="info" size={16} />
          <span>
            参数已修改。图中保留上次运行结果，运行后更新全部节点与价格分项。
          </span>
          <button
            className="button primary small"
            onClick={onRun}
            disabled={busy}
          >
            {busy ? "正在计算…" : "运行并更新"}
          </button>
        </div>
      )}
      <section className="price-identity" aria-label="潜在议价价格分项">
        <div className="identity-caption">
          <strong>价格从这里形成</strong>
          <span>点击各项查看计算因素 · 元/MWh</span>
        </div>
        <div className="identity-expression">
          {pieces.map(([id, label, value], i) => (
            <div className="identity-piece" key={id}>
              {i > 0 && <span className="identity-symbol">+</span>}
              <button onClick={() => selectNode(id)}>
                <span>{label}</span>
                <strong>{fmt(value)}</strong>
              </button>
            </div>
          ))}
          <div className="identity-piece">
            <span className="identity-symbol">=</span>
            <button
              className="identity-total"
              onClick={() => selectNode("MODEL")}
            >
              <span>潜在议价价格</span>
              <strong>{fmt(row.MODEL)}</strong>
            </button>
          </div>
        </div>
        <p>
          议价目标经过时间调整、品种偏移与合同限价，再按成交电量加权，得到{" "}
          <b>{fmt(row.TARGET)}</b> 元/MWh。
        </p>
      </section>
      <section
        className="panel transmission-map-panel"
        ref={graphRef}
        aria-label="交互式价格传导"
      >
        <div className="panel-title transmission-map-title">
          <div>
            <h2>价格传导图</h2>
            <span>从影响因素，逐层追溯到成交价格</span>
          </div>
          <div className="node-search">
            <Icon name="search" size={16} />
            <input
              aria-label="搜索全部模型节点"
              placeholder={`搜索全部 ${model.variables.length} 个节点、名称或编号`}
              value={query}
              onFocus={() => setSearchOpen(true)}
              onChange={(e) => {
                setQuery(e.target.value);
                setSearchOpen(true);
              }}
              onKeyDown={(e) => {
                if (e.key === "Escape") setSearchOpen(false);
                if (e.key === "Enter" && filtered.length)
                  selectNode(filtered[0].id);
              }}
            />
            {searchOpen && (
              <div className="node-search-results">
                <div className="search-results-heading">
                  <span>{filtered.length} 个节点</span>
                  <button
                    aria-label="关闭节点搜索"
                    onClick={() => setSearchOpen(false)}
                  >
                    <Icon name="close" size={14} />
                  </button>
                </div>
                <div>
                  {filtered.map((v) => (
                    <button key={v.id} onClick={() => selectNode(v.id)}>
                      <span>
                        <b>{v.name}</b>
                        <small>
                          {v.group} · {v.id} · {v.type}
                        </small>
                      </span>
                      <strong>
                        {valueText(nodeValue(v.id, result, at), v.units)}
                        <small>{unit(v.units)}</small>
                      </strong>
                    </button>
                  ))}
                  {!filtered.length && (
                    <p>没有匹配节点，请尝试名称或模型编号。</p>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
        <div className="route-tabs" role="tablist" aria-label="价格传导路径">
          {ROUTES.map((r) => (
            <button
              key={r.id}
              role="tab"
              aria-selected={!neighborhood && routeId === r.id}
              className={!neighborhood && routeId === r.id ? "active" : ""}
              onClick={() => selectRoute(r.id)}
            >
              {r.title}
            </button>
          ))}
        </div>
        <div className="route-description">
          {neighborhood ? (
            <>
              <b>{index.variables[active].name}</b>
              <span>
                直接输入 {index.variables[active].dependencies.length} 个 ·
                直接下游 {index.dependents[active].length} 个
              </span>
              <button
                className="text-button"
                onClick={() => setNeighborhood(false)}
              >
                返回业务路径
              </button>
            </>
          ) : (
            <span>{route.description}</span>
          )}
        </div>
        <TransmissionGraph
          {...{ route, index, active, neighborhood, result, baseline, at }}
          onNode={selectNode}
          onEdge={setPath}
        />
        {path && (
          <div className="expanded-path">
            <div>
              <strong>完整计算路径</strong>
              <span>{path.length - 1} 次公式依赖</span>
              <button
                className="icon-button"
                aria-label="收起计算路径"
                onClick={() => setPath(null)}
              >
                <Icon name="close" size={15} />
              </button>
            </div>
            <ol>
              {path.map((id, i) => (
                <li key={`${id}:${i}`}>
                  <button onClick={() => selectNode(id)}>
                    <small>{i + 1}</small>
                    <span>
                      {index.variables[id].name}
                      <b>
                        {valueText(
                          nodeValue(id, result, at),
                          index.variables[id].units,
                        )}{" "}
                        {unit(index.variables[id].units)}
                      </b>
                    </span>
                  </button>
                  {i < path.length - 1 && <Icon name="arrow" size={17} />}
                </li>
              ))}
            </ol>
          </div>
        )}
      </section>
      <div ref={inspectorRef} className="inspector-anchor">
        <NodeInspector
          {...{
            active,
            index,
            result,
            baseline,
            at,
            parameters,
            busy,
            dirty,
            onParameter,
            onRun,
          }}
          onNode={(id) => selectNode(id, false)}
          onBack={() => scrollTo(graphRef)}
          onNeighborhood={() => {
            setNeighborhood(true);
            scrollTo(graphRef);
          }}
        />
      </div>
      <section className="panel price-accounting" aria-label="价格分项核算">
        <div className="panel-title">
          <div>
            <h2>这 {fmt(row.TARGET)} 元/MWh 是怎样组成的？</h2>
            <span>按原方程逐步积分，逐项核对成交价格</span>
          </div>
          <button className="button small" onClick={exportTrace}>
            <Icon name="down" size={15} />
            导出计算依据
          </button>
        </div>
        <div className="accounting-method">
          <span className="reconciled">
            <Icon name="check" size={14} />
            分项已核对
          </span>
          <p>{result.explanation.method}</p>
        </div>
        <div className="accounting-scroll">
          <table className="accounting-table">
            <thead>
              <tr>
                <th>
                  价格分项 <small>点击查看依据</small>
                </th>
                <th>本时点议价目标项</th>
                <th>已传入当前成交价</th>
                <th>基准情景同项</th>
                <th>较基准变化</th>
              </tr>
            </thead>
            <tbody>
              {result.explanation.terms.map((t) => {
                const value = account.contributions[t.id],
                  before = baseAccount.contributions[t.id],
                  delta = value - before;
                return (
                  <tr key={t.id} className={term === t.id ? "selected" : ""}>
                    <th>
                      <button onClick={() => setTerm(t.id)}>
                        {t.name}
                        <Icon name="chevron" size={12} />
                      </button>
                    </th>
                    <td>
                      {t.id in account.instant
                        ? fmt(account.instant[t.id])
                        : "—"}
                    </td>
                    <td>{fmt(value)}</td>
                    <td>{fmt(before)}</td>
                    <td
                      className={
                        delta > 1e-8
                          ? "amount-up"
                          : delta < -1e-8
                            ? "amount-down"
                            : ""
                      }
                    >
                      {deltaText(delta)}
                    </td>
                  </tr>
                );
              })}
            </tbody>
            <tfoot>
              <tr>
                <th>合计 / 元/MWh</th>
                <td>{fmt(row.MODEL)}</td>
                <td data-testid="accounting-total">{fmt(account.total)}</td>
                <td>{fmt(baseAccount.total)}</td>
                <td>{deltaText(account.total - baseAccount.total)}</td>
              </tr>
            </tfoot>
          </table>
        </div>
        <div className="accounting-detail">
          <div>
            <span className="section-eyebrow">
              {selectedTerm.name} · 计算依据
            </span>
            <p>{selectedTerm.formula}</p>
            <small>{integrationNote}</small>
          </div>
          <button
            className="button small"
            onClick={() => selectNode(selectedTerm.node)}
          >
            追溯相关节点
            <Icon name="arrow" size={14} />
          </button>
        </div>
        <div className="accounting-note">
          分项表示原模型的加法核算，差值与同一时点基准比较；相互联动的因素仍按原方程共同计算。表格显示到小数点后
          2 位，合计按未舍入值计算。核对误差：
          {Math.abs(account.error) < 1e-8
            ? "小于 0.00000001"
            : fmt(Math.abs(account.error), 8)}{" "}
          元/MWh。
        </div>
      </section>
    </div>
  );
}
