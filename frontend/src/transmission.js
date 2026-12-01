import { fmt } from "./lib.js";

export const SHORT_NAMES = {
  C_MIX: "综合供电成本",
  RE: "年度电量供需比",
  RISK: "峰时与曲线风险",
  BEHAV: "预期与市场议价",
  MODEL: "潜在议价价格",
  TARGET: "综合成交价格",
  RATEPB: "双边价格调整率",
  RATEPL: "挂牌价格调整率",
  RATEPC: "竞争价格调整率",
  STATEB: "双边议价状态",
  STATEL: "挂牌议价状态",
  STATEC: "竞争议价状态",
  PVB: "双边成交均价",
  PVL: "挂牌成交均价",
  PVC: "竞争成交均价",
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
  WB: "双边有效统计电量",
  WL: "挂牌有效统计电量",
  WC: "竞争有效持仓电量",
  WEIGHT: "有效统计电量合计",
  PK: "双边统计均价",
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
  TARGET: "三类成交均价按有效统计电量加权",
  RATEPB: "（议价目标 + 品种偏移 − 当前状态）÷ 调整时间",
  RATEPL: "（议价目标 + 品种偏移 − 当前状态）÷ 调整时间",
  RATEPC: "（议价目标 + 品种偏移 − 当前状态）÷ 调整时间",
  STATEB: "从初始价格逐步积分双边价格调整率",
  STATEL: "从初始价格逐步积分挂牌价格调整率",
  STATEC: "从初始价格逐步积分竞争价格调整率",
  PVB: "将双边议价状态限制在合同均价上下限内",
  PVL: "将挂牌议价状态限制在合同均价上下限内",
  PVC: "将竞争议价状态限制在合同均价上下限内",
  MARGIN: "（可兑现供给 + 响应 − 负荷）÷ 负荷",
  CURVE: "各曲线块合约偏差绝对值之和 ÷ 预计需求",
  Q_PENDING: "12 个履约月份的待签电量合计",
  Q_PRESSURE: "年度待签电量 ÷ 年度考核需求",
  GAP1: "考核需求减已有合约，最低取 0",
  RATE1: "待签量、额度、剩余计划三者取小 ÷ 调整时间",
  NEW1: "从 0 开始逐步积分本月补签速率",
  SIGNED1: "考核口径原有合约 + 累计新增合约",
  INITIAL_ROOM: "将交易起点的可用额度锁定，后续保持不变",
  WB: "按同集团与非同集团统计系数调整双边计划量",
  WL: "取挂牌计划成交电量",
  WC: "先跨场次净额合计，再取绝对值并除以 2",
};
const points = (rows) => rows.map(([id, col, row]) => ({ id, col, row }));
export const ROUTES = [
  {
    id: "overview",
    title: "价格形成总览",
    description:
      "四类影响先形成议价目标，再经逐步调整、合同限价和电量加权形成价格。",
    headings: [
      "影响因素",
      "议价目标",
      "变化率",
      "价格状态",
      "合同限价",
      "综合成交",
    ],
    nodes: points([
      ["C_MIX", 0, 0],
      ["RE", 0, 1],
      ["RISK", 0, 2],
      ["BEHAV", 0, 3],
      ["MODEL", 1, 1.5],
      ["RATEPB", 2, 0.5],
      ["RATEPL", 2, 1.5],
      ["RATEPC", 2, 2.5],
      ["STATEB", 3, 0.5],
      ["STATEL", 3, 1.5],
      ["STATEC", 3, 2.5],
      ["PVB", 4, 0.5],
      ["PVL", 4, 1.5],
      ["PVC", 4, 2.5],
      ["TARGET", 5, 1.5],
    ]),
    chains: [
      ["C_MIX", "MODEL", "RATEPB", "STATEB", "PVB", "TARGET"],
      ["RE", "MODEL", "RATEPL", "STATEL", "PVL", "TARGET"],
      ["RISK", "MODEL", "RATEPC", "STATEC", "PVC", "TARGET"],
      ["BEHAV", "MODEL"],
    ],
  },
  {
    id: "cost",
    title: "供电成本路径",
    description:
      "煤价先改变煤电成本，再按电源结构加权；成本相对参考值的偏离经传导系数进入议价目标。",
    headings: [
      "燃料与生产投入",
      "电源成本",
      "固定成本权重",
      "议价目标",
      "价格状态",
      "综合成交",
    ],
    nodes: points([
      ["P_COAL", 0, 0],
      ["B_COAL", 0, 1],
      ["NF_COAL", 0, 2],
      ["C_COAL", 1, 0],
      ["C_GAS", 1, 1],
      ["C_REST", 1, 2],
      ["C_MIX", 2, 0.6],
      ["A_COAL", 2, 2],
      ["MODEL", 3, 0.6],
      ["BC", 3, 2],
      ["STATEB", 4, 0.6],
      ["TARGET", 5, 0.6],
    ]),
    chains: [
      ["P_COAL", "C_COAL", "C_MIX", "MODEL", "STATEB", "TARGET"],
      ["B_COAL", "C_COAL"],
      ["NF_COAL", "C_COAL"],
      ["C_GAS", "C_MIX"],
      ["C_REST", "C_MIX"],
      ["A_COAL", "C_MIX"],
      ["BC", "MODEL"],
    ],
  },
  {
    id: "supply",
    title: "年度供需路径",
    description:
      "可供能力、净受电与储能净量形成供给；需求折算到网侧后，供需比以倒数形式进入价格。",
    headings: [
      "年度供需输入",
      "网侧口径",
      "供需程度",
      "价格传导",
      "议价状态",
      "综合成交",
    ],
    nodes: points([
      ["E_PROV", 0, 0],
      ["E_IMPORT", 0, 1],
      ["E_STORE", 0, 2],
      ["E_END", 0, 3],
      ["E_GRID", 1, 3],
      ["RE", 2, 1.2],
      ["BS", 2, 2.7],
      ["MODEL", 3, 1.2],
      ["STATEB", 4, 1.2],
      ["TARGET", 5, 1.2],
    ]),
    chains: [
      ["E_PROV", "RE", "MODEL", "STATEB", "TARGET"],
      ["E_IMPORT", "RE"],
      ["E_STORE", "RE"],
      ["E_END", "E_GRID", "RE"],
      ["BS", "MODEL"],
    ],
  },
  {
    id: "risk",
    title: "峰时与曲线风险",
    description:
      "最低峰时余度和拟签曲线偏差分别乘以风险系数，共同形成风险价格项。",
    headings: [
      "可兑现能力与需求",
      "风险度量",
      "风险价格项",
      "议价目标",
      "价格状态",
      "综合成交",
    ],
    nodes: points([
      ["F_PEAK", 0, 0],
      ["DR_POWER", 0, 1],
      ["L_PEAK", 0, 2],
      ["CONT1", 0, 3],
      ["MARGIN", 1, 0.7],
      ["CURVE", 1, 2.5],
      ["RISK", 2, 1.3],
      ["MODEL", 3, 1.3],
      ["STATEB", 4, 1.3],
      ["TARGET", 5, 1.3],
    ]),
    chains: [
      ["F_PEAK", "MARGIN", "RISK", "MODEL", "STATEB", "TARGET"],
      ["DR_POWER", "MARGIN"],
      ["L_PEAK", "MARGIN"],
      ["CONT1", "CURVE", "RISK"],
    ],
  },
  {
    id: "signing",
    title: "议价与签约反馈",
    description:
      "以 1 月展开补签反馈；12 个月待签量汇总后影响议价，现货预期和集中度共同进入市场价格项。",
    headings: [
      "单月签约反馈",
      "补签过程",
      "年度待签压力",
      "市场议价",
      "议价目标",
      "成交结果",
    ],
    nodes: points([
      ["GAP1", 0, 0],
      ["SIGNED1", 0, 2],
      ["RATE1", 1, 0],
      ["NEW1", 1, 2],
      ["Q_PENDING", 2, 0],
      ["Q_PRESSURE", 2, 1.5],
      ["MU", 2, 3],
      ["BEHAV", 3, 1.5],
      ["HHI", 3, 3],
      ["MODEL", 4, 1.5],
      ["TARGET", 5, 1.5],
    ]),
    chains: [
      ["GAP1", "RATE1", "NEW1", "SIGNED1", "GAP1"],
      ["GAP1", "Q_PENDING", "Q_PRESSURE", "BEHAV", "MODEL", "TARGET"],
      ["MU", "BEHAV"],
      ["HHI", "BEHAV"],
    ],
  },
  {
    id: "settlement",
    title: "限价与成交加权",
    description:
      "三个品种分别限价，再按有效统计电量加权；同集团系数和反向交易会改变统计权重。",
    headings: [
      "议价状态",
      "合同均价边界",
      "限价结果",
      "有效统计电量",
      "加权输入",
      "最终价格",
    ],
    nodes: points([
      ["STATEB", 0, 0],
      ["STATEL", 0, 1.5],
      ["STATEC", 0, 3],
      ["PRICE_HI", 1, 0.5],
      ["PRICE_LO", 1, 2.5],
      ["PVB", 2, 0],
      ["PVL", 2, 1.5],
      ["PVC", 2, 3],
      ["WB", 3, 0],
      ["WL", 3, 1.5],
      ["WC", 3, 3],
      ["WEIGHT", 4, 2.5],
      ["TARGET", 5, 1.5],
    ]),
    chains: [
      ["STATEB", "PVB", "TARGET"],
      ["STATEL", "PVL", "TARGET"],
      ["STATEC", "PVC", "TARGET"],
      ["PRICE_HI", "PVB"],
      ["PRICE_LO", "PVB"],
      ["WB", "WEIGHT", "TARGET"],
      ["WL", "WEIGHT"],
      ["WC", "WEIGHT"],
      ["WB", "TARGET"],
      ["WL", "TARGET"],
      ["WC", "TARGET"],
    ],
  },
];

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
export function findPath(from, to, index) {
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
export function routeEdges(route, index) {
  const pairs = new Map();
  route.chains.forEach((chain) =>
    chain.slice(1).forEach((to, i) => {
      const from = chain[i],
        path = findPath(from, to, index);
      if (path.length) pairs.set(`${from}:${to}`, { from, to, path });
    }),
  );
  return [...pairs.values()];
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
  `${delta > 0 ? "+" : ""}${valueText(Math.abs(delta) < 1e-9 ? 0 : delta, units)}`;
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
      note:
        variable.id === "SAVEPER"
          ? "原 Vensim 保存间隔；网页结果保留每一个计算步。"
          : "采用本次运行的时间配置。",
    };
  if (variable.editable || !variable.dependencies.length)
    return {
      title: "外生输入",
      text: `${variable.name} = ${answer}`,
      note: `模型默认值 ${numberText(variable.default ?? Number(equation))}；本次输入由情景参数决定。`,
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
        : "所有输入来自同一情景、同一计算时点；显示数值经过舍入。",
  };
}
