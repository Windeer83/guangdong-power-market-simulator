import React, { useState } from "react";
import Icon from "../components/Icon.jsx";
import LineChart from "../components/LineChart.jsx";
import ParameterInput from "../components/ParameterInput.jsx";
import { COLORS, PRESETS, fmt } from "../lib.js";

const FIELDS = [
  ["COAL0", "煤价起始值", "元/吨"],
  ["SHOCK", "煤价阶跃变化", "元/吨"],
  ["SHOCK_T", "变化发生时点", "月"],
  ["TAU_SIGN", "补签调整时间", "月"],
  ["TAU_PRICE", "议价调整时间", "月"],
];

export default function Workbench({
  model,
  parameters,
  settings,
  result,
  baseline,
  preset,
  busy,
  dirty,
  onParameter,
  onSettings,
  onPreset,
  onRun,
  onSave,
  onParameters,
}) {
  const [chart, setChart] = useState("price"),
    [table, setTable] = useState("products");
  const summary = result.summary;
  const series =
    chart === "products"
      ? ["B", "L", "C"].map((p, i) => ({
          name: ["双边协商", "挂牌交易", "集中竞争"][i],
          rows: result.rows,
          key: `PV${p}`,
          color: COLORS[i],
        }))
      : [
          {
            name: "基准情景",
            rows: baseline.rows,
            key: chart === "pending" ? "Q_PENDING" : "TARGET",
            color: "#a9b6c9",
            dashed: true,
          },
          {
            name: "当前情景",
            rows: result.rows,
            key: chart === "pending" ? "Q_PENDING" : "TARGET",
            color: COLORS[0],
          },
        ];
  return (
    <>
      <div className="info-strip">
        <Icon name="info" size={17} />
        <span>当前使用演示参数，可在参数管理中替换。</span>
        <button onClick={onParameters}>
          管理参数
          <Icon name="arrow" size={15} />
        </button>
      </div>
      <section
        className={`metrics-band ${busy ? "updating" : ""}`}
        aria-label="仿真结果指标"
      >
        <div className="metric">
          <span>期末综合成交价格</span>
          <div>
            <strong className="blue" data-testid="final-price">
              {fmt(summary.final_price)}
            </strong>
            <small>元/MWh</small>
          </div>
          <p>交易推进至第 {result.duration} 月</p>
        </div>
        <div className="metric">
          <span>较初始价格</span>
          <div>
            <strong className={summary.price_change >= 0 ? "warm" : "teal"}>
              {summary.price_change >= 0 ? "+" : ""}
              {fmt(summary.price_change)}
            </strong>
            <small>元/MWh</small>
          </div>
          <p>初始价格 {fmt(summary.initial_price)} 元/MWh</p>
        </div>
        <div className="metric">
          <span>期末待签电量</span>
          <div>
            <strong>{fmt(summary.pending_final)}</strong>
            <small>MWh</small>
          </div>
          <p>初始待签 {fmt(summary.pending_initial, 0)} MWh</p>
        </div>
        <div className="metric">
          <span>年度电量供需比</span>
          <div>
            <strong>{fmt(summary.supply_ratio, 4)}</strong>
          </div>
          <p>预计可供电量 / 网侧需求</p>
        </div>
      </section>
      <div className="workbench-grid">
        <section className="panel scenario-panel">
          <div className="panel-title">
            <h2>情景设置</h2>
            <button
              className="text-button subtle"
              onClick={() => onPreset(PRESETS[0])}
              disabled={busy}
            >
              <Icon name="reset" size={14} />
              重置
            </button>
          </div>
          <div className="scenario-content">
            <div className="preset-tabs" aria-label="预设情景">
              {PRESETS.map((p) => (
                <button
                  key={p.id}
                  className={p.id === preset ? "selected" : ""}
                  onClick={() => onPreset(p)}
                  disabled={busy}
                >
                  {p.name}
                </button>
              ))}
            </div>
            <p className="preset-hint">
              {PRESETS.find((p) => p.id === preset)?.detail ||
                `已调整 ${Object.keys(parameters).length} 项模型参数`}
            </p>
            <div className="parameter-fields">
              {FIELDS.map(([id, label, suffix]) => {
                const v = model.variables.find((v) => v.id === id);
                return (
                  <ParameterInput
                    key={id}
                    label={label}
                    suffix={suffix}
                    value={parameters[id] ?? v.default}
                    min={v.minimum}
                    max={v.maximum}
                    onChange={(n) => onParameter(id, n)}
                    disabled={busy}
                  />
                );
              })}
            </div>
            <details className="advanced">
              <summary>
                仿真时间设置
                <Icon name="chevron" size={13} />
              </summary>
              <div className="advanced-fields">
                <ParameterInput
                  label="仿真时长"
                  suffix="月"
                  value={settings.duration}
                  min={1}
                  max={24}
                  step={1}
                  disabled={busy}
                  onChange={(n) => onSettings({ ...settings, duration: n })}
                />
                <label className="field">
                  <span className="field-label">时间步长</span>
                  <select
                    value={settings.time_step}
                    onChange={(e) =>
                      onSettings({
                        ...settings,
                        time_step: Number(e.target.value),
                      })
                    }
                    disabled={busy}
                  >
                    <option value={0.125}>0.125 月（默认）</option>
                    <option value={0.0625}>0.0625 月</option>
                    <option value={0.25}>0.25 月</option>
                  </select>
                </label>
              </div>
            </details>
            <button
              className="button primary full run-button"
              onClick={onRun}
              disabled={busy}
            >
              {busy ? (
                <span className="spinner" />
              ) : (
                <Icon name="play" size={16} />
              )}{" "}
              {busy ? "计算中…" : "运行仿真"}
            </button>
            <button
              className="button full"
              onClick={onSave}
              disabled={busy || dirty}
            >
              <Icon name="save" size={16} />
              保存情景
            </button>
            <p className={`run-state ${dirty ? "pending" : ""}`} role="status">
              {dirty
                ? "参数已修改，运行后更新右侧结果"
                : `已完成 · ${summary.steps} 个计算时点`}
            </p>
            <button className="text-button all-params" onClick={onParameters}>
              查看全部模型参数
              <Icon name="arrow" size={15} />
            </button>
          </div>
        </section>
        <div className="results-stack">
          <section className={`panel price-panel ${busy ? "updating" : ""}`}>
            <div className="panel-title">
              <h2>{chart === "pending" ? "待签电量演进" : "成交价格演进"}</h2>
              <div className="tabs" aria-label="图表指标">
                {[
                  ["price", "综合价格"],
                  ["products", "分品种价格"],
                  ["pending", "待签电量"],
                ].map(([id, text]) => (
                  <button
                    key={id}
                    className={chart === id ? "selected" : ""}
                    onClick={() => setChart(id)}
                  >
                    {text}
                  </button>
                ))}
              </div>
            </div>
            <div className="chart-context">
              <span>
                <i className="status-dot" />
                {result.name}
              </span>
              <small>
                步长 {result.time_step} 月 · {result.duration} 月模拟期
              </small>
            </div>
            <LineChart
              series={series}
              unit={chart === "pending" ? "MWh" : "元/MWh"}
              label={
                chart === "pending"
                  ? "待签电量随交易推进时间的变化"
                  : "成交价格随交易推进时间的变化"
              }
            />
          </section>
          <section className="panel result-table-panel">
            <div className="panel-title">
              <h2>
                {table === "products" ? "分品种成交结果" : "逐月签约结果"}
              </h2>
              <div className="tabs">
                <button
                  className={table === "products" ? "selected" : ""}
                  onClick={() => setTable("products")}
                >
                  交易品种
                </button>
                <button
                  className={table === "months" ? "selected" : ""}
                  onClick={() => setTable("months")}
                >
                  履约月份
                </button>
              </div>
            </div>
            <div
              className={`table-scroll ${table === "months" ? "month-scroll" : ""}`}
            >
              <table>
                <thead>
                  <tr>
                    {(table === "products"
                      ? [
                          "交易品种",
                          "期末均价（元/MWh）",
                          "有效统计电量（MWh）",
                          "统计权重",
                        ]
                      : [
                          "履约月份",
                          "期初待签（MWh）",
                          "累计新增合约（MWh）",
                          "期末待签（MWh）",
                        ]
                    ).map((h, i) => (
                      <th key={h} className={i ? "numeric" : ""}>
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {table === "products"
                    ? summary.products.map((p, i) => (
                        <tr key={p.name}>
                          <td>
                            <span
                              className="table-dot"
                              style={{ background: COLORS[i] }}
                            />
                            {p.name}
                          </td>
                          <td className="numeric strong">{fmt(p.price)}</td>
                          <td className="numeric">{fmt(p.volume, 0)}</td>
                          <td className="numeric">
                            <span className="weight-bar">
                              <i
                                style={{
                                  width: `${p.weight * 100}%`,
                                  background: COLORS[i],
                                }}
                              />
                            </span>
                            {fmt(p.weight * 100, 2)}%
                          </td>
                        </tr>
                      ))
                    : summary.months.map((m) => (
                        <tr key={m.month}>
                          <td>{m.month} 月</td>
                          <td className="numeric">{fmt(m.initial_gap)}</td>
                          <td className="numeric">{fmt(m.new_contract)}</td>
                          <td className="numeric">{fmt(m.pending)}</td>
                        </tr>
                      ))}
                </tbody>
              </table>
            </div>
            <div className="table-note">
              {table === "products"
                ? "综合成交价格按各品种有效统计电量加权计算。"
                : "12 个履约月分别累积补签量，时间轴表示交易推进过程。"}
            </div>
          </section>
        </div>
      </div>
    </>
  );
}
