import React, { useDeferredValue, useState } from "react";
import ParameterInput from "../components/ParameterInput.jsx";
import Icon from "../components/Icon.jsx";
import { fmt, unit } from "../lib.js";

export default function Parameters({
  model,
  parameters,
  onChange,
  onReset,
  onRun,
}) {
  const [query, setQuery] = useState(""),
    [group, setGroup] = useState("全部模块"),
    [changedOnly, setChangedOnly] = useState(false),
    [page, setPage] = useState(0);
  const [source, setSource] = useState(null);
  const search = useDeferredValue(query.toLowerCase());
  const editable = model.variables.filter((v) => v.editable);
  const groups = ["全部模块", ...new Set(editable.map((v) => v.group))];
  const filtered = editable.filter(
    (v) =>
      (group === "全部模块" || v.group === group) &&
      (!changedOnly || parameters[v.id] !== undefined) &&
      `${v.name} ${v.id}`.toLowerCase().includes(search),
  );
  const count = Math.max(1, Math.ceil(filtered.length / 20)),
    currentPage = Math.min(page, count - 1);
  return (
    <>
      <div className="info-strip">
        <Icon name="info" />
        <span>
          所有输入均保留原模型单位。数据替换后，点击“运行仿真”查看影响。
        </span>
      </div>
      <section className="panel">
        <div className="parameter-toolbar">
          <div className="search-input">
            <Icon name="search" />
            <input
              aria-label="搜索参数"
              placeholder="搜索参数名称或编号"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setPage(0);
              }}
            />
          </div>
          <select
            aria-label="筛选参数模块"
            value={group}
            onChange={(e) => {
              setGroup(e.target.value);
              setPage(0);
            }}
          >
            {groups.map((g) => (
              <option key={g}>{g}</option>
            ))}
          </select>
          <label className="checkbox-label">
            <input
              type="checkbox"
              checked={changedOnly}
              onChange={(e) => {
                setChangedOnly(e.target.checked);
                setPage(0);
              }}
            />
            仅看已调整{" "}
            <span className="count">{Object.keys(parameters).length}</span>
          </label>
          <button
            className="text-button subtle toolbar-reset"
            onClick={onReset}
          >
            <Icon name="reset" size={15} />
            恢复默认
          </button>
        </div>
        <div className="table-scroll">
          <table className="parameter-table">
            <thead>
              <tr>
                <th>参数名称</th>
                <th>业务模块</th>
                <th>当前输入</th>
                <th className="numeric">默认值</th>
                <th>单位</th>
                <th>来源与说明</th>
              </tr>
            </thead>
            <tbody>
              {filtered
                .slice(currentPage * 20, currentPage * 20 + 20)
                .map((v) => (
                  <tr
                    key={v.id}
                    className={
                      parameters[v.id] !== undefined ? "modified-row" : ""
                    }
                  >
                    <td>
                      <strong>{v.name}</strong>
                      <small className="variable-id">{v.id}</small>
                    </td>
                    <td>
                      <span className="module-label">{v.group}</span>
                    </td>
                    <td className="parameter-cell">
                      <ParameterInput
                        label={v.name}
                        value={parameters[v.id] ?? v.default}
                        min={v.minimum}
                        max={v.maximum}
                        onChange={(n) => onChange(v.id, n)}
                      />
                    </td>
                    <td className="numeric">
                      {fmt(v.default, Number.isInteger(v.default) ? 0 : 4)}
                    </td>
                    <td className="nowrap muted">{unit(v.units)}</td>
                    <td>
                      <button
                        className="text-button"
                        onClick={() => setSource(v)}
                      >
                        查看说明
                        <Icon name="chevron" size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
            </tbody>
          </table>
          {!filtered.length && (
            <div className="empty">没有找到符合条件的参数</div>
          )}
        </div>
        <div className="pagination">
          <span>
            共 {filtered.length} 项参数
            {Object.keys(parameters).length > 0 &&
              ` · 已调整 ${Object.keys(parameters).length} 项`}
          </span>
          <div>
            <button
              className="button small"
              disabled={currentPage === 0}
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
      <div className="parameter-actionbar">
        <span>参数修改保留在当前工作区，可导出 JSON 保存。</span>
        <button className="button primary" onClick={onRun}>
          <Icon name="play" size={16} />
          运行仿真
        </button>
      </div>
      {source && (
        <div className="modal-backdrop" onClick={() => setSource(null)}>
          <section
            className="modal source-modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="source-title"
            tabIndex={-1}
            onKeyDown={(e) => e.key === "Escape" && setSource(null)}
            onClick={(e) => e.stopPropagation()}
          >
            <button
              autoFocus
              className="icon-button modal-close"
              aria-label="关闭参数说明"
              onClick={() => setSource(null)}
            >
              <Icon name="close" />
            </button>
            <span className="module-label">{source.group}</span>
            <h2 id="source-title">{source.name}</h2>
            <p>
              {source.id} · {unit(source.units)} · {source.status}
            </p>
            <div className="source-text">{source.comment}</div>
            {source.bounds && (
              <div className="table-note">取值范围：{source.bounds}</div>
            )}
          </section>
        </div>
      )}
    </>
  );
}
