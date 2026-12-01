import React, { useEffect, useRef, useState } from "react";
import Icon from "./components/Icon.jsx";
import Workbench from "./pages/Workbench.jsx";
import Transmission from "./pages/Transmission.jsx";
import Comparison from "./pages/Comparison.jsx";
import Parameters from "./pages/Parameters.jsx";
import ModelGuide from "./pages/ModelGuide.jsx";
import {
  PRESETS,
  STORAGE_KEY,
  download,
  jsonDownload,
  normalizeParameters,
  readSaved,
  request,
  runModel,
} from "./lib.js";

const NAV = [
  {
    id: "transmission",
    label: "价格传导分析",
    icon: "chart",
    title: "价格传导分析",
    description: "在一张图中逐层查看价格影响因素，单击查看公式，双击展开依赖",
  },
  {
    id: "workbench",
    label: "仿真工作台",
    icon: "grid",
    title: "年度价格仿真",
    description: "调整市场假设，观察价格与签约过程",
  },
  {
    id: "comparison",
    label: "情景对比",
    icon: "chart",
    title: "多情景对比",
    description: "在同一视图中比较不同市场假设的影响",
  },
  {
    id: "parameters",
    label: "参数管理",
    icon: "sliders",
    title: "模型参数管理",
    description: "按业务模块维护输入，保留变量单位与数据来源",
  },
  {
    id: "model",
    label: "模型说明",
    icon: "book",
    title: "模型结构与公式",
    description: "从价格形成逻辑追溯到每一个变量与计算关系",
  },
];
function initialPage() {
  const hash = location.hash.slice(1);
  return NAV.some((n) => n.id === hash) ? hash : "transmission";
}

export default function App() {
  const [page, setPage] = useState(initialPage),
    [mobileMenu, setMobileMenu] = useState(false);
  const [model, setModel] = useState(null),
    [result, setResult] = useState(null),
    [baseline, setBaseline] = useState(null);
  const [parameters, setParameters] = useState({}),
    [settings, setSettings] = useState({ time_step: 0.125, duration: 6 });
  const [name, setName] = useState("基准情景"),
    [preset, setPreset] = useState("base");
  const [saved, setSaved] = useState(readSaved),
    [busy, setBusy] = useState(true),
    [error, setError] = useState("");
  const [toast, setToast] = useState(""),
    [saveDialog, setSaveDialog] = useState(false),
    [saveName, setSaveName] = useState("");
  const fileRef = useRef(null),
    toastTimer = useRef(null);
  const runSequence = useRef(0);
  const currentNav = NAV.find((n) => n.id === page);
  const dirty =
    !!result &&
    (JSON.stringify(result.parameters) !== JSON.stringify(parameters) ||
      result.time_step !== settings.time_step ||
      result.duration !== settings.duration);
  useEffect(() => {
    let active = true;
    Promise.all([
      request("/api/model").then((r) => r.json()),
      runModel({ name: "基准情景" }),
    ])
      .then(([catalog, simulation]) => {
        if (active) {
          setModel(catalog);
          setResult(simulation);
          setBaseline(simulation);
        }
      })
      .catch((e) => active && setError(e.message))
      .finally(() => active && setBusy(false));
    const onHash = () => setPage(initialPage());
    window.addEventListener("hashchange", onHash);
    return () => {
      active = false;
      window.removeEventListener("hashchange", onHash);
      clearTimeout(toastTimer.current);
    };
  }, []);
  function notify(message) {
    setToast(message);
    clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(""), 4000);
  }
  function navigate(id) {
    location.hash = id;
    setPage(id);
    setMobileMenu(false);
    window.scrollTo({ top: 0 });
  }
  function updateParameter(key, value) {
    setParameters((old) => {
      const next = { ...old },
        variable = model.variables.find((v) => v.id === key);
      if (value === variable.default) delete next[key];
      else next[key] = value;
      return next;
    });
    setPreset("custom");
    setName("自定义情景");
    setError("");
  }
  function applyPreset(item) {
    setParameters({ ...item.parameters });
    setName(item.fullName || item.name);
    setPreset(item.id);
    setError("");
  }
  function run() {
    return executeRun({ name, parameters: { ...parameters }, ...settings });
  }
  function runPreset(item) {
    applyPreset(item);
    return executeRun({
      name: item.fullName || item.name,
      parameters: { ...item.parameters },
      ...settings,
    });
  }
  async function executeRun(body) {
    const sequence = ++runSequence.current;
    setBusy(true);
    setError("");
    try {
      const sameGrid =
        baseline?.time_step === body.time_step &&
        baseline?.duration === body.duration;
      const [next, base] = await Promise.all([
        runModel(body),
        sameGrid
          ? Promise.resolve(baseline)
          : runModel({
              name: "基准情景",
              time_step: body.time_step,
              duration: body.duration,
            }),
      ]);
      if (sequence === runSequence.current) {
        setResult(next);
        setBaseline(base);
        notify("仿真完成，结果已更新");
      }
    } catch (e) {
      if (sequence === runSequence.current) setError(e.message);
    } finally {
      if (sequence === runSequence.current) setBusy(false);
    }
  }
  async function exportResults() {
    if (!result) return;
    try {
      const res = await request("/api/export", {
        name: result.name,
        parameters: result.parameters,
        time_step: result.time_step,
        duration: result.duration,
      });
      download(await res.blob(), `${result.name}_仿真结果.csv`);
      notify("已导出本次运行的全部变量");
    } catch (e) {
      setError(e.message);
    }
  }
  function persist(next) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(next));
      setSaved(next);
      return true;
    } catch {
      setError("浏览器存储不可用，请使用导出参数保存情景。");
      return false;
    }
  }
  function saveScenario(e) {
    e.preventDefault();
    if (!result || !saveName.trim()) return;
    if (saved.length >= 12) {
      setError("最多保存 12 个情景，请在情景对比页删除不再使用的情景。");
      setSaveDialog(false);
      return;
    }
    const scenario = {
      id: crypto.randomUUID(),
      name: saveName.trim(),
      parameters: result.parameters,
      time_step: result.time_step,
      duration: result.duration,
      created_at: new Date().toISOString(),
    };
    if (persist([...saved, scenario])) {
      setSaveDialog(false);
      notify("情景已保存在当前浏览器");
    }
  }
  async function importFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      if (file.size > 100000) throw new Error("参数文件不能超过 100 KB。");
      const data = JSON.parse(await file.text());
      const next = normalizeParameters(data.parameters, model);
      const dt = data.time_step ?? 0.125,
        duration = data.duration ?? 6;
      if (
        ![0.0625, 0.125, 0.25].includes(dt) ||
        !Number.isFinite(duration) ||
        duration < 1 ||
        duration > 24 ||
        Math.abs(duration / dt - Math.round(duration / dt)) > 1e-8
      )
        throw new Error("参数文件中的仿真时长或步长无效。");
      setParameters(next);
      setSettings({ time_step: dt, duration });
      setName(
        typeof data.name === "string" ? data.name.slice(0, 80) : "导入情景",
      );
      setPreset("custom");
      setError("");
      notify("参数已导入，运行仿真后更新结果");
    } catch (err) {
      setError(
        err instanceof SyntaxError ? "文件不是有效的 JSON 格式。" : err.message,
      );
    }
  }
  return (
    <div className="app-shell">
      <header className="masthead">
        <button
          className="menu-toggle"
          aria-label="展开导航"
          onClick={() => setMobileMenu(!mobileMenu)}
        >
          <Icon name="menu" />
        </button>
        <a
          className="brand"
          href="#transmission"
          onClick={() => navigate("transmission")}
        >
          <span className="brand-symbol">
            <Icon name="bolt" size={29} />
          </span>
          <span>
            <strong>电力交易研究平台</strong>
            <small>广东中长期市场仿真</small>
          </span>
        </a>
        <div className="header-context">
          <span>广东市场</span>
          <i />
          <span>{parameters.YEAR ?? 2026} 履约年度</span>
          <span className="research-label">研究演示</span>
        </div>
      </header>
      <aside className={`sidebar ${mobileMenu ? "open" : ""}`}>
        <div className="sidebar-caption">市场研究</div>
        <nav>
          {NAV.map((n) => (
            <button
              key={n.id}
              className={`nav-link ${page === n.id ? "active" : ""}`}
              aria-current={page === n.id ? "page" : undefined}
              onClick={() => navigate(n.id)}
            >
              <Icon name={n.icon} />
              <span>{n.label}</span>
              {page === n.id && <Icon name="chevron" size={14} />}
            </button>
          ))}
        </nav>
        <div className="sidebar-model">
          <div className="model-monogram">
            SD<span>v12</span>
          </div>
          <strong>系统动力学模型</strong>
          <p>
            416 变量 <b>·</b> 15 存量
          </p>
          <div className="sidebar-divider" />
          <span>
            广东年度中长期
            <br />
            综合成交价格研究
          </span>
        </div>
        <div className="sidebar-bottom">
          <span className="status-dot" />
          本地情景 · 独立计算
        </div>
      </aside>
      {mobileMenu && (
        <button
          className="nav-backdrop"
          aria-label="关闭导航"
          onClick={() => setMobileMenu(false)}
        />
      )}
      <main className="workspace">
        <div className="breadcrumbs">
          <span>研究平台</span>
          <Icon name="chevron" size={12} />
          {currentNav.label}
        </div>
        <div className="page-heading">
          <div>
            <h1>{currentNav.title}</h1>
            <p>{currentNav.description}</p>
          </div>
          <div className="heading-actions">
            {page === "workbench" && (
              <button
                className="button"
                onClick={exportResults}
                disabled={!result || busy}
              >
                <Icon name="down" />
                导出结果
              </button>
            )}
            {page === "parameters" && (
              <>
                <button
                  className="button"
                  onClick={() => fileRef.current.click()}
                  disabled={!model}
                >
                  <Icon name="up" />
                  导入参数
                </button>
                <button
                  className="button"
                  onClick={() =>
                    jsonDownload(
                      {
                        version: 1,
                        model: "v12",
                        name,
                        parameters,
                        ...settings,
                      },
                      "情景参数.json",
                    )
                  }
                >
                  <Icon name="down" />
                  导出参数
                </button>
              </>
            )}
          </div>
        </div>
        {error && (
          <div role="alert" className="error-banner">
            <Icon name="info" />
            <span>{error}</span>
            <button
              className="icon-button"
              aria-label="关闭错误提示"
              onClick={() => setError("")}
            >
              <Icon name="close" />
            </button>
          </div>
        )}
        {!model || !result ? (
          <div className="initial-state">
            {busy ? (
              <>
                <span className="spinner" />
                正在载入模型与基准结果…
              </>
            ) : (
              <>
                <Icon name="info" size={28} />
                <p>模型载入失败</p>
                <button
                  className="button primary"
                  onClick={() => location.reload()}
                >
                  重新加载
                </button>
              </>
            )}
          </div>
        ) : (
          <>
            {page === "transmission" && (
              <Transmission
                error={error}
                {...{
                  model,
                  result,
                  baseline,
                  parameters,
                  preset,
                  busy,
                  dirty,
                }}
                onPreset={runPreset}
                onParameter={updateParameter}
                onRun={run}
                onParameters={() => navigate("parameters")}
              />
            )}
            {page === "workbench" && (
              <Workbench
                {...{
                  model,
                  parameters,
                  settings,
                  result,
                  baseline,
                  preset,
                  busy,
                  dirty,
                }}
                onParameter={updateParameter}
                onSettings={setSettings}
                onPreset={applyPreset}
                onRun={run}
                onSave={() => {
                  setSaveName(name);
                  setSaveDialog(true);
                }}
                onParameters={() => navigate("parameters")}
              />
            )}
            {page === "comparison" && (
              <Comparison
                saved={saved}
                onDelete={(id) => persist(saved.filter((s) => s.id !== id))}
                onLoad={(s) => {
                  setParameters(s.parameters);
                  setSettings({
                    time_step: s.time_step || 0.125,
                    duration: s.duration || 6,
                  });
                  setName(s.name);
                  setPreset("custom");
                  navigate("transmission");
                }}
                onError={setError}
              />
            )}
            {page === "parameters" && (
              <Parameters
                {...{ model, parameters }}
                onChange={updateParameter}
                onReset={() => {
                  setParameters({});
                  setPreset("base");
                  setName("基准情景");
                  notify("已恢复模型默认参数");
                }}
                onRun={() => {
                  navigate("transmission");
                  run();
                }}
              />
            )}
            {page === "model" && <ModelGuide model={model} />}
          </>
        )}
        <footer className="workspace-footer">
          <span>广东电力市场研究 · v12 系统动力学模型</span>
          <span>交易推进时间与履约月份分别建模</span>
        </footer>
      </main>
      {toast && (
        <div className="toast" role="status">
          <Icon name="check" />
          {toast}
        </div>
      )}
      <input
        ref={fileRef}
        type="file"
        accept=".json,application/json"
        className="visually-hidden"
        aria-label="导入情景参数文件"
        onChange={importFile}
      />
      {saveDialog && (
        <div className="modal-backdrop" onClick={() => setSaveDialog(false)}>
          <form
            className="modal"
            role="dialog"
            aria-modal="true"
            aria-labelledby="save-title"
            onClick={(e) => e.stopPropagation()}
            onSubmit={saveScenario}
            onKeyDown={(e) => e.key === "Escape" && setSaveDialog(false)}
          >
            <button
              type="button"
              className="modal-close icon-button"
              aria-label="关闭保存窗口"
              onClick={() => setSaveDialog(false)}
            >
              <Icon name="close" />
            </button>
            <h2 id="save-title">保存当前情景</h2>
            <p>保存本次运行的参数，可在情景对比中再次使用。</p>
            <label className="field">
              <span className="field-label">情景名称</span>
              <input
                autoFocus
                required
                maxLength={80}
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
              />
            </label>
            <div className="modal-actions">
              <button
                type="button"
                className="button"
                onClick={() => setSaveDialog(false)}
              >
                取消
              </button>
              <button type="submit" className="button primary">
                保存情景
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
