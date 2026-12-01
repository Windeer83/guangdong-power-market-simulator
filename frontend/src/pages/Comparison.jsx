import React, { useEffect, useState } from "react";
import LineChart from "../components/LineChart.jsx";
import Icon from "../components/Icon.jsx";
import { COLORS, PRESETS, download, fmt, runModel } from "../lib.js";

export default function Comparison({ saved, onDelete, onLoad, onError }) {
  const [selected, setSelected] = useState(["base", "coal", "demand"]);
  const [results, setResults] = useState([]),
    [busy, setBusy] = useState(true),
    [metric, setMetric] = useState("TARGET");
  const choices = [
    ...PRESETS.map((p) => ({
      ...p,
      name: p.fullName,
      time_step: 0.125,
      duration: 6,
    })),
    ...saved,
  ];
  useEffect(() => {
    let active = true;
    setBusy(true);
    const selectedChoices = choices.filter((s) => selected.includes(s.id));
    Promise.all(
      selectedChoices.map((s) =>
        runModel({
          name: s.name,
          parameters: s.parameters,
          time_step: s.time_step,
          duration: s.duration,
        }),
      ),
    )
      .then((data) => active && setResults(data))
      .catch((e) => {
        if (active) {
          setResults([]);
          onError(e.message);
        }
      })
      .finally(() => active && setBusy(false));
    return () => {
      active = false;
    };
  }, [selected.join("|"), JSON.stringify(saved)]);
  function toggle(id) {
    setSelected((old) =>
      old.includes(id)
        ? old.filter((k) => k !== id)
        : old.length < 6
          ? [...old, id]
          : old,
    );
  }
  function exportComparison() {
    const rows = [
      "情景,交易推进时间（月）,综合成交价格（元/MWh）,待签电量（MWh）,双边均价,挂牌均价,集中竞争均价",
    ];
    results.forEach((result) =>
      result.rows.forEach((r) => {
        // Prefix spreadsheet formulas in user-controlled scenario names.
        const safeName = /^[=+\-@\t\r]/.test(result.name)
          ? `'${result.name}`
          : result.name;
        rows.push(
          [
            `"${safeName.replaceAll('"', '""')}"`,
            r.Time,
            r.TARGET,
            r.Q_PENDING,
            r.PVB,
            r.PVL,
            r.PVC,
          ].join(","),
        );
      }),
    );
    download(
      new Blob(["\ufeff" + rows.join("\r\n")], {
        type: "text/csv;charset=utf-8",
      }),
      "情景对比.csv",
    );
  }
  return (
    <>
      <section className="panel compare-picker">
        <div className="panel-title">
          <h2>选择对比情景</h2>
          <small>最多 6 个 · 保存情景仅保留在当前浏览器</small>
        </div>
        <div className="scenario-choices">
          {choices.map((c) => (
            <label
              className={`scenario-choice ${selected.includes(c.id) ? "checked" : ""}`}
              key={c.id}
            >
              <input
                type="checkbox"
                checked={selected.includes(c.id)}
                onChange={() => toggle(c.id)}
                disabled={!selected.includes(c.id) && selected.length >= 6}
              />
              <span>
                <strong>{c.name}</strong>
                <small>
                  {c.detail ||
                    `${c.duration || 6} 月模拟期 · ${Object.keys(c.parameters).length} 项调整`}
                </small>
              </span>
              {saved.some((s) => s.id === c.id) && (
                <button
                  className="icon-button"
                  title={`删除 ${c.name}`}
                  aria-label={`删除 ${c.name}`}
                  onClick={(e) => {
                    e.preventDefault();
                    onDelete(c.id);
                    setSelected((old) => old.filter((id) => id !== c.id));
                  }}
                >
                  <Icon name="trash" size={15} />
                </button>
              )}
            </label>
          ))}
        </div>
        {!saved.length && (
          <p className="picker-note">
            在仿真工作台运行并保存情景后，可在此加入对比。
          </p>
        )}
      </section>
      <section className={`panel comparison-chart ${busy ? "updating" : ""}`}>
        <div className="panel-title">
          <h2>
            情景演进对比{busy && <span className="small-loading">计算中…</span>}
          </h2>
          <div className="tabs">
            <button
              className={metric === "TARGET" ? "selected" : ""}
              onClick={() => setMetric("TARGET")}
            >
              综合价格
            </button>
            <button
              className={metric === "Q_PENDING" ? "selected" : ""}
              onClick={() => setMetric("Q_PENDING")}
            >
              待签电量
            </button>
          </div>
        </div>
        {results.length ? (
          <LineChart
            series={results.map((r, i) => ({
              name: r.name,
              rows: r.rows,
              color: COLORS[i],
              key: metric,
            }))}
            height={330}
            unit={metric === "TARGET" ? "元/MWh" : "MWh"}
          />
        ) : (
          <div className="empty">
            {busy ? "正在计算情景…" : "请选择至少一个情景"}
          </div>
        )}
      </section>
      <section className="panel">
        <div className="panel-title">
          <h2>期末结果对照</h2>
          <button
            className="text-button"
            disabled={busy || !results.length}
            onClick={exportComparison}
          >
            <Icon name="down" size={16} />
            导出对比数据
          </button>
        </div>
        <div className="table-scroll">
          <table>
            <thead>
              <tr>
                <th>情景名称</th>
                <th className="numeric">模拟期（月）</th>
                <th className="numeric">成交价格（元/MWh）</th>
                <th className="numeric">价格变动（元/MWh）</th>
                <th className="numeric">待签电量（MWh）</th>
                <th>操作</th>
              </tr>
            </thead>
            <tbody>
              {results.map((r, i) => (
                <tr key={i}>
                  <td>
                    <span
                      className="table-dot"
                      style={{ background: COLORS[i] }}
                    />
                    {r.name}
                  </td>
                  <td className="numeric">{r.duration}</td>
                  <td className="numeric strong">
                    {fmt(r.summary.final_price)}
                  </td>
                  <td className="numeric">
                    {r.summary.price_change >= 0 ? "+" : ""}
                    {fmt(r.summary.price_change)}
                  </td>
                  <td className="numeric">{fmt(r.summary.pending_final)}</td>
                  <td>
                    <button className="text-button" onClick={() => onLoad(r)}>
                      载入工作台
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <div className="table-note">
          价格变动 = 期末价格 −
          该情景初始价格。不同模拟期的结果以各自期末时点计。
        </div>
      </section>
    </>
  );
}
