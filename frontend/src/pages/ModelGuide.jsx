import React, { useDeferredValue, useState } from "react";
import Icon from "../components/Icon.jsx";
import { unit } from "../lib.js";

export default function ModelGuide({ model }) {
  const [query, setQuery] = useState(""),
    [type, setType] = useState("全部类型"),
    [page, setPage] = useState(0),
    [active, setActive] = useState(null);
  const search = useDeferredValue(query.toLowerCase());
  const filtered = model.variables.filter(
    (v) =>
      (type === "全部类型" || v.type === type) &&
      `${v.name} ${v.id}`.toLowerCase().includes(search),
  );
  const count = Math.max(1, Math.ceil(filtered.length / 15)),
    currentPage = Math.min(page, count - 1);
  return (
    <>
      <section className="panel model-overview">
        <div className="panel-title">
          <h2>价格形成与动态反馈</h2>
          <span className="model-version">
            v12 · {model.variable_count} 变量 · {model.stock_count} 存量
          </span>
        </div>
        <div className="model-flow">
          <div className="drivers">
            <div>
              <b>供电成本</b>
              <span>燃料价格 · 电源结构</span>
            </div>
            <div>
              <b>年度供需</b>
              <span>可供能力 · 购电需求</span>
            </div>
            <div>
              <b>峰时与曲线风险</b>
              <span>供需余度 · 合约偏差</span>
            </div>
            <div>
              <b>市场议价</b>
              <span>现货预期 · 待签需求</span>
            </div>
          </div>
          <Icon name="arrow" size={24} />
          <div className="flow-core">
            <span>潜在议价价格</span>
            <b>3 类价格状态</b>
            <small>双边 / 挂牌 / 集中竞争</small>
            <i>价格差额 → 渐进调整</i>
          </div>
          <Icon name="arrow" size={24} />
          <div className="flow-output">
            <Icon name="chart" size={27} />
            <b>年度综合成交价格</b>
            <small>品种限价 · 有效电量加权</small>
          </div>
        </div>
        <div className="feedback-strip">
          <span className="feedback-symbol">↻</span>
          <strong>签约反馈</strong>
          <span>待签需求 → 补签速率 → 累计新增合约 → 待签需求减少</span>
          <b>12 个独立履约月</b>
        </div>
      </section>
      <div className="model-notes">
        <section>
          <h3>时间口径</h3>
          <p>
            时间轴表示固定履约年度下的交易推进过程。默认模拟 0–6 月，步长 0.125
            月；12 个履约月份分别记录合约与补签量。
          </p>
        </section>
        <section>
          <h3>数据与行为假设</h3>
          <p>
            当前为演示输入。补签与议价调整时间、价格传导系数需通过真实数据校准。历史观测价独立记录，未用于标定。
          </p>
        </section>
        <section>
          <h3>计算范围</h3>
          <p>
            模型包含七类电源、两组压力时段和三类代表交易单元。分时出清、完整潮流与真实多合同统计可在后续扩展。
          </p>
        </section>
      </div>
      <section className="panel">
        <div className="panel-title">
          <h2>变量与公式目录</h2>
          <small>可搜索并查看计算依赖与来源</small>
        </div>
        <div className="parameter-toolbar">
          <div className="search-input">
            <Icon name="search" />
            <input
              aria-label="搜索模型变量"
              placeholder="搜索变量名称或编号"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <select
            aria-label="筛选变量类型"
            value={type}
            onChange={(e) => {
              setType(e.target.value);
              setPage(0);
            }}
          >
            {["全部类型", "参数", "存量", "变化率", "辅助变量"].map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
          <span className="muted">{filtered.length} 个变量</span>
        </div>
        <div className="table-scroll">
          <table className="formula-table">
            <thead>
              <tr>
                <th>变量名称</th>
                <th>类型 / 模块</th>
                <th>公式</th>
                <th>单位</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {filtered
                .slice(currentPage * 15, currentPage * 15 + 15)
                .map((v) => (
                  <tr key={v.id}>
                    <td>
                      <strong>{v.name}</strong>
                      <small className="variable-id">{v.id}</small>
                    </td>
                    <td>
                      <span
                        className={`type-tag ${v.type === "存量" ? "stock" : ""}`}
                      >
                        {v.type}
                      </span>
                      <small className="variable-id">{v.group}</small>
                    </td>
                    <td>
                      <code title={v.equation}>{v.equation}</code>
                    </td>
                    <td className="nowrap muted">{unit(v.units)}</td>
                    <td>
                      <button
                        className="text-button"
                        onClick={() => setActive(v)}
                      >
                        详情
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {!filtered.length && (
            <div className="empty">没有找到符合条件的变量</div>
          )}
        </div>
        <div className="pagination">
          <span>模型公式与 Vensim v12 同源</span>
          <div>
            <button
              className="button small"
              disabled={!currentPage}
              onClick={() => setPage(currentPage - 1)}
            >
              上一页
            </button>
            <span>
              {currentPage + 1} / {count}
            </span>
            <button
              className="button small"
              disabled={currentPage + 1 >= count}
              onClick={() => setPage(currentPage + 1)}
            >
              下一页
            </button>
          </div>
        </div>
      </section>
      {active && (
        <div className="modal-backdrop" onClick={() => setActive(null)}>
          <section
            className="modal source-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="formula-title"
            onClick={(e) => e.stopPropagation()}
            onKeyDown={(e) => e.key === "Escape" && setActive(null)}
          >
            <button
              autoFocus
              className="icon-button modal-close"
              aria-label="关闭变量详情"
              onClick={() => setActive(null)}
            >
              <Icon name="close" />
            </button>
            <span className="module-label">
              {active.group} · {active.type}
            </span>
            <h2 id="formula-title">{active.name}</h2>
            <p>
              {active.id} · {unit(active.units)}
            </p>
            <div className="formula-block">{active.equation}</div>
            <h3>计算依赖</h3>
            <div className="dependency-list">
              {active.dependencies.length ? (
                active.dependencies.map((id) => (
                  <button
                    key={id}
                    onClick={() =>
                      setActive(model.variables.find((v) => v.id === id))
                    }
                  >
                    {model.variables.find((v) => v.id === id)?.name}
                  </button>
                ))
              ) : (
                <span className="muted">外生输入或固定常数</span>
              )}
            </div>
            <h3>来源与说明</h3>
            <div className="source-text">{active.comment}</div>
          </section>
        </div>
      )}
    </>
  );
}
