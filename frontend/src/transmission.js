import { fmt } from "./lib.js";

export const FACTOR_ROOT = "MODEL";
export const CORE_FACTORS = ["C_MIX", "RE", "RISK", "BEHAV", FACTOR_ROOT];
export const SHORT_NAMES = {
  C_MIX: "综合供电成本",
  RE: "年度电量供需比",
  RISK: "峰时与曲线风险",
  BEHAV: "预期与市场议价",
  MODEL: "潜在议价价格",
  P_COAL: "到厂煤价",
  C_COAL: "煤电供电成本",
  NF_COAL: "煤电非燃料成本",
  B_COAL: "单位净供电煤耗",
  C_GAS: "气电供电成本",
  C_REST: "其余电源成本",
  A_COAL: "煤电成本权重",
  COAL0: "煤价初始值",
  SHOCK: "煤价阶跃变化",
  E_PROV: "省内可供电量",
  E_IMPORT: "省间净受电量",
  E_STORE: "储能放电减充电",
  E_GRID: "网侧年度需求",
  E_END: "终端购电需求",
  MARGIN: "最低峰时供需余度",
  CURVE: "拟签合约曲线偏差",
  F_PEAK: "峰时可兑现供给",
  L_PEAK: "峰时基线负荷",
  DR_POWER: "峰时有效响应",
  MU: "现货价格预期",
  HHI: "卖买方集中度差",
  Q_PENDING: "年度待签电量",
  Q_PRESSURE: "年度待签电量比例",
  GAP1: "1 月待签电量",
  RATE1: "1 月补签速率",
  NEW1: "1 月累计新增合约",
  SIGNED1: "1 月考核已有合约",
};
export const MECHANISMS = {
  P_COAL: "起始煤价 + 指定时点的阶跃变化",
  C_COAL: "煤价 × 煤耗 ÷ 1000 + 非燃料成本",
  C_MIX: "各类电源成本按基期产量权重加权",
  C_GAS: "气价 × 气耗 + 单位非燃料成本",
  C_REST: "风、光、核、水等成本再次加权",
  RE: "可供电量、净受电与储能净量之和 ÷ 网侧需求",
  E_GRID: "终端购电量 ÷（1 − 网损率）",
  RISK: "余度不足风险项 + 合约曲线偏差项",
  BEHAV: "现货预期项 + 待签需求项 + 集中度项",
  MODEL: "截距 + 成本项 + 供需项 + 风险项 + 议价项",
  MARGIN: "（可兑现供给 + 响应 − 负荷）÷ 负荷",
  CURVE: "各曲线块合约偏差绝对值之和 ÷ 预计需求",
  Q_PENDING: "12 个履约月份的待签电量合计",
  Q_PRESSURE: "年度待签电量 ÷ 年度考核需求",
  GAP1: "考核需求减已有合约，最低取 0",
  RATE1: "待签量、额度、剩余计划三者取小 ÷ 调整时间",
  NEW1: "从 0 开始逐步积分本月补签速率",
  SIGNED1: "考核口径原有合约 + 累计新增合约",
  INITIAL_ROOM: "将交易起点的可用额度锁定，后续保持不变",
};

export function modelIndex(model) {
  const variables = Object.fromEntries(model.variables.map((v) => [v.id, v]));
  const dependents = Object.fromEntries(model.variables.map((v) => [v.id, []]));
  model.variables.forEach((v) =>
    v.dependencies.forEach((id) => dependents[id]?.push(v.id)),
  );
  return {
    variables,
    dependents,
    byName: Object.fromEntries(model.variables.map((v) => [v.name, v.id])),
  };
}

// The factor graph contains only the potential price's upstream dependency closure.
// Visiting each ID once also handles the monthly signing feedback cycles.
export function factorIndex(model) {
  const full = modelIndex(model),
    allowed = new Set(),
    pending = [FACTOR_ROOT];
  while (pending.length) {
    const id = pending.pop();
    if (allowed.has(id) || !full.variables[id]) continue;
    allowed.add(id);
    pending.push(...full.variables[id].dependencies);
  }
  return modelIndex({
    variables: model.variables.filter((v) => allowed.has(v.id)),
  });
}

export function visibleFactors(index, expanded) {
  const visible = new Set(CORE_FACTORS.filter((id) => index.variables[id]));
  const queue = [...visible];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    if (!expanded.has(id)) continue;
    for (const dependency of index.variables[id].dependencies) {
      if (!visible.has(dependency)) {
        visible.add(dependency);
        queue.push(dependency);
      }
    }
  }
  return visible;
}

export function findPath(from, to, index) {
  if (!index.variables[from] || !index.variables[to]) return [];
  if (from === to) return [from];
  const queue = [[from]],
    seen = new Set([from]);
  for (let i = 0; i < queue.length; i++) {
    const path = queue[i];
    for (const next of index.dependents[path.at(-1)] || []) {
      if (next === to) return [...path, to];
      if (!seen.has(next)) {
        seen.add(next);
        queue.push([...path, next]);
      }
    }
  }
  return [];
}

export function revealFactor(id, index, expanded) {
  const next = new Set(expanded);
  const visible = visibleFactors(index, expanded);
  if (visible.has(id)) return next;
  for (const parent of findPath(id, FACTOR_ROOT, index).slice(1)) {
    next.add(parent);
    if (visible.has(parent)) break;
  }
  return next;
}

export const GRAPH_SIZE = {
  nodeWidth: 208,
  nodeHeight: 124,
  column: 290,
  row: 146,
  padding: 26,
};
export function layoutFactors(index, expanded) {
  const visible = visibleFactors(index, expanded),
    depth = new Map([[FACTOR_ROOT, 0]]),
    queue = [FACTOR_ROOT];
  for (let i = 0; i < queue.length; i++) {
    const id = queue[i];
    for (const dep of index.variables[id].dependencies) {
      if (visible.has(dep) && !depth.has(dep)) {
        depth.set(dep, depth.get(id) + 1);
        queue.push(dep);
      }
    }
  }
  const groups = [];
  for (const id of visible) (groups[depth.get(id)] ??= []).push(id);
  const maxDepth = groups.length - 1,
    maxRows = Math.max(...groups.map((g) => g.length));
  const { nodeWidth, nodeHeight, column, row, padding } = GRAPH_SIZE;
  const height = Math.max(550, padding * 2 + nodeHeight + (maxRows - 1) * row);
  const positions = new Map(),
    order = new Map([...visible].map((id, i) => [id, i]));
  groups.forEach((ids, level) => {
    const center = (id) => {
      const parents = index.dependents[id].filter((p) => positions.has(p));
      return parents.length
        ? parents.reduce((sum, p) => sum + positions.get(p).y, 0) /
            parents.length
        : height / 2;
    };
    ids.sort((a, b) => center(a) - center(b) || order.get(a) - order.get(b));
    const start = (height - (ids.length - 1) * row - nodeHeight) / 2;
    ids.forEach((id, i) =>
      positions.set(id, {
        id,
        depth: level,
        x: padding + (maxDepth - level) * column,
        y: start + i * row,
      }),
    );
  });
  const edges = [];
  for (const target of visible)
    for (const source of index.variables[target].dependencies) {
      if (visible.has(source)) edges.push({ source, target });
    }
  return {
    nodes: [...positions.values()],
    edges,
    width: padding * 2 + nodeWidth + maxDepth * column,
    height,
  };
}

export function nodeValue(id, result, at) {
  if (id === "INITIAL TIME") return 0;
  if (id === "FINAL TIME") return result.duration;
  if (id === "TIME STEP") return result.time_step;
  if (id === "SAVEPER") return 0.25;
  return result.rows[at]?.[id];
}
export function valueText(value, units = "") {
  if (!Number.isFinite(value)) return "—";
  return fmt(value, units === "Dmnl" ? 4 : Math.abs(value) >= 1000000 ? 0 : 2);
}
export const deltaText = (delta, units = "") =>
  `${delta > 1e-9 ? "+" : ""}${valueText(Math.abs(delta) < 1e-9 ? 0 : delta, units)}`;
const numberText = (v) =>
  Number.isFinite(v)
    ? fmt(v, Math.abs(v) < 1 ? 6 : 4)
        .replace(/(\.\d*?)0+$/, "$1")
        .replace(/\.$/, "")
    : "—";
export function calculationTrace(variable, result, at, index) {
  const equation = variable.equation;
  const substitute = (text, step) =>
    text.replace(
      /"([^"]+)"/g,
      (_, name) =>
        `(${numberText(nodeValue(index.byName[name], result, step))})`,
    );
  const answer = numberText(nodeValue(variable.id, result, at));
  if (variable.type === "存量") {
    const match = equation.match(/^INTEG\((.*),(.*)\)$/);
    if (at === 0)
      return {
        title: "初始化",
        text: `${substitute(match[2], 0)} = ${answer}`,
        note: "初始时点采用存量初值，尚未执行积分。",
      };
    return {
      title: "本步积分代入",
      text: `${numberText(nodeValue(variable.id, result, at - 1))} + ${result.time_step} × ${substitute(match[1], at - 1)} = ${answer}`,
      note: `变化率取上一步（第 ${result.rows[at - 1].Time} 月），所有存量同时更新。`,
    };
  }
  if (variable.group === "时间设置")
    return {
      title: "仿真时间设置",
      text: `${variable.name} = ${answer}`,
      note: "采用本次运行的时间配置。",
    };
  if (variable.editable || !variable.dependencies.length)
    return {
      title: "输入取值",
      text: `${variable.name} = ${answer}`,
      note: `模型默认值 ${numberText(variable.default ?? Number(equation))}；以当前运行的情景输入为准。`,
    };
  const frozen = equation.replace(/INITIAL\(("[^"]+")\)/g, (_, name) =>
    substitute(name, 0),
  );
  return {
    title: "本时点数值代入",
    text: `${substitute(frozen, at)} = ${answer}`,
    note: equation.includes("INITIAL(")
      ? "INITIAL 读取交易起点的值，后续时点保持锁定。"
      : equation.includes("STEP(")
        ? `当前交易推进时间为 ${result.rows[at].Time} 月；STEP 在设定时点及之后生效。`
        : "输入来自同一情景和时点；显示数值经过舍入。",
  };
}

export function factorSnapshot(index, result, baseline, at, expanded) {
  const ids = Object.keys(index.variables);
  return {
    version: 1,
    scope: "potential-price-factors",
    root: FACTOR_ROOT,
    name: result.name,
    time: result.rows[at].Time,
    time_step: result.time_step,
    duration: result.duration,
    parameters: Object.fromEntries(
      Object.entries(result.parameters).filter(([id]) => index.variables[id]),
    ),
    values: Object.fromEntries(
      ids.map((id) => [id, nodeValue(id, result, at)]),
    ),
    baseline: Object.fromEntries(
      ids.map((id) => [id, nodeValue(id, baseline, at)]),
    ),
    visible_nodes: [...visibleFactors(index, expanded)],
    variables: ids.map((id) => index.variables[id]),
  };
}
