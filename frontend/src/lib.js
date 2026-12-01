export const PRESETS = [
  {
    id: "base",
    name: "基准",
    fullName: "基准情景",
    parameters: {},
    detail: "使用 v12 默认参数",
  },
  {
    id: "coal",
    name: "煤价上涨",
    fullName: "煤价上涨 20%",
    parameters: { SHOCK: 160 },
    detail: "第 2 月煤价从 800 升至 960 元/吨",
  },
  {
    id: "demand",
    name: "供需趋紧",
    fullName: "购电需求增加 5%",
    parameters: { E_END: 766500000 },
    detail: "终端预计购电量增加 5%",
  },
];
export const COLORS = [
  "#2166d1",
  "#e39235",
  "#24a191",
  "#9273c4",
  "#dc718a",
  "#657a96",
];
export const UNIT = {
  "CNY/MWh": "元/MWh",
  "CNY/ton": "元/吨",
  Month: "月",
  Dmnl: "无量纲",
  CNY: "元",
  "CNY/m3": "元/m³",
  "MWh/Month": "MWh/月",
  "CNY/MWh/Month": "元/MWh/月",
  "kg/MWh": "kg/MWh",
  "m3/MWh": "m³/MWh",
  "kg/ton": "kg/吨",
};
export const fmt = (v, digits = 2) =>
  Number.isFinite(v)
    ? new Intl.NumberFormat("zh-CN", {
        minimumFractionDigits: digits,
        maximumFractionDigits: digits,
      }).format(v)
    : "—";
export const unit = (s) => UNIT[s] || s;
export async function request(path, body) {
  const res = await fetch(
    path,
    body === undefined
      ? undefined
      : {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  if (!res.ok) {
    let detail;
    try {
      detail = (await res.json()).detail;
    } catch {
      detail = null;
    }
    throw new Error(
      typeof detail === "string"
        ? detail
        : Array.isArray(detail)
          ? detail.map((x) => x.msg).join("；")
          : `请求失败（${res.status}），请稍后重试。`,
    );
  }
  return res;
}
export const runModel = async (body) =>
  (await request("/api/simulate", body)).json();
export function download(blob, name) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
export function jsonDownload(value, name) {
  download(
    new Blob([JSON.stringify(value, null, 2)], { type: "application/json" }),
    name,
  );
}
export const STORAGE_KEY = "power-market-scenarios-v1";
export function readSaved() {
  try {
    const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(data)
      ? data
          .filter(
            (x) =>
              typeof x.id === "string" &&
              typeof x.name === "string" &&
              x.parameters &&
              typeof x.parameters === "object",
          )
          .slice(0, 12)
      : [];
  } catch {
    return [];
  }
}
export function normalizeParameters(raw, model) {
  if (!raw || Array.isArray(raw) || typeof raw !== "object")
    throw new Error("参数文件需要包含 parameters 对象。");
  const variables = new Map(model.variables.map((v) => [v.id, v]));
  const result = {};
  for (const [key, value] of Object.entries(raw)) {
    const v = variables.get(key);
    if (!v?.editable) throw new Error(`无法导入参数：${key}`);
    if (!Number.isFinite(value)) throw new Error(`${v.name} 应为有效数值。`);
    if (
      (v.minimum !== null && value < v.minimum) ||
      (v.maximum !== null && value > v.maximum)
    )
      throw new Error(`${v.name} 超出范围 ${v.bounds}。`);
    if (value !== v.default) result[key] = value;
  }
  return result;
}
