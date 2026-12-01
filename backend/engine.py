"""Deterministic, request-local Euler simulation of the checked-in v12 equations."""
from __future__ import annotations

import ast
import json
import math
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
MODEL = json.loads((ROOT / "models/model.json").read_text(encoding="utf-8"))
VARIABLES = MODEL["variables"]
NAMES = {v["name"]: key for key, v in VARIABLES.items()}
CONSTANTS = {key: float(v["equation"]) for key, v in VARIABLES.items()
             if re.fullmatch(r"[-+]?\d*\.?\d+(?:[eE][-+]?\d+)?", v["equation"])
             and v["group"] != "时间设置"}
for _key, _variable in VARIABLES.items():
    if _variable["type"] == "参数" and _key not in CONSTANTS and _variable["group"] != "时间设置":
        _variable["type"] = "辅助变量"
EDITABLE = set(CONSTANTS) - {"KG_TON"}


class ModelError(ValueError):
    """A parameter combination that cannot produce a valid simulation."""


class LazyBranches(ast.NodeTransformer):
    def visit_Call(self, node):
        self.generic_visit(node)
        if isinstance(node.func, ast.Name) and node.func.id == "choose":
            return ast.copy_location(ast.IfExp(*node.args), node)
        return node


def compile_equation(expression: str):
    """Compile only packaged model expressions; API clients send numbers, never code."""
    expression = re.sub(r'"([^\"]+)"', lambda m: f"get({NAMES[m[1]]!r})", expression)
    expression = re.sub(r"INITIAL\(get\(([^)]+)\)\)", r"initial(\1)", expression)
    expression = (expression.replace("IF THEN ELSE", "choose").replace(":NA:", "nan")
                  .replace(" :AND: ", " and ").replace("^", "**"))
    tree = LazyBranches().visit(ast.parse(expression, mode="eval"))
    allowed = (ast.Expression, ast.Constant, ast.Name, ast.Load, ast.Call, ast.IfExp,
               ast.BinOp, ast.UnaryOp, ast.Compare, ast.BoolOp, ast.Add, ast.Sub,
               ast.Mult, ast.Div, ast.Pow, ast.USub, ast.UAdd, ast.Lt, ast.LtE,
               ast.Gt, ast.GtE, ast.Eq, ast.NotEq, ast.And, ast.Or)
    names = {"get", "initial", "MIN", "MAX", "ABS", "STEP", "nan"}
    for node in ast.walk(tree):
        if not isinstance(node, allowed):
            raise ValueError(f"Unsupported expression node: {type(node).__name__}")
        if isinstance(node, ast.Name) and node.id not in names:
            raise ValueError(f"Unsupported expression name: {node.id}")
        if isinstance(node, ast.Call) and (not isinstance(node.func, ast.Name) or node.keywords):
            raise ValueError("Unsupported function call")
    return compile(ast.fix_missing_locations(tree), "<v12-equation>", "eval")


STOCKS = {}
EQUATIONS = {}
for _key, _variable in VARIABLES.items():
    if _variable["type"] == "存量":
        _rate, _initial = re.fullmatch(r"INTEG\((.*),(.*)\)", _variable["equation"]).groups()
        STOCKS[_key] = (compile_equation(_rate), compile_equation(_initial))
    elif _variable["group"] != "时间设置":
        EQUATIONS[_key] = compile_equation(_variable["equation"])


def numeric_bounds(key):
    raw = VARIABLES[key].get("bounds", "").strip("[]")
    parts = raw.split(",")
    if len(parts) != 2:
        return None, None
    return tuple(None if s == "?" else float(s) for s in parts)


def validate_parameters(overrides, dt, duration):
    if dt not in (0.0625, 0.125, 0.25):
        raise ModelError("时间步长应为 0.0625、0.125 或 0.25 月。")
    if not math.isfinite(duration) or not 1 <= duration <= 24 or abs(duration/dt-round(duration/dt)) > 1e-8:
        raise ModelError("仿真时长应为 1–24 月，且为时间步长的整数倍。")
    if len(overrides) > len(EDITABLE):
        raise ModelError("参数数量超过模型范围。")
    params = dict(CONSTANTS)
    for key, value in overrides.items():
        if key not in EDITABLE:
            raise ModelError(f"不可编辑的参数：{key}")
        if isinstance(value, bool) or not isinstance(value, (int, float)) or not math.isfinite(value) or abs(value) > 1e15:
            raise ModelError(f"{VARIABLES[key]['name']} 必须为有限数值，绝对值不超过 10¹⁵。")
        low, high = numeric_bounds(key)
        if (low is not None and value < low) or (high is not None and value > high):
            raise ModelError(f"{VARIABLES[key]['name']} 超出取值范围 {VARIABLES[key]['bounds']}。")
        params[key] = float(value)
    if params["PRICE_HI"] < params["PRICE_LO"]:
        raise ModelError("合同均价上限不能低于下限。")
    if abs(params["SEC_FLOW"]) > params["T_SEC"]:
        raise ModelError("代表断面计划潮流超过可用限额，请调整年度供需参数。")
    if params["IC_FLOW"] > params["T_IC"]:
        raise ModelError("代表关口计划受入功率超过送入通道限额。")
    if params["E_END"] <= 0 or sum(params[f"USE{m}"] for m in range(1, 13)) <= 0:
        raise ModelError("年度购电需求与月度考核需求合计必须大于零。")
    if sum(params[k] for k in ("NEED1", "NEED2")) <= 0:
        raise ModelError("曲线块预计需求电量合计必须大于零。")
    if sum(params[f"BASEQ_{t}"] for t in ("NUC", "HYDRO", "OTHER")) <= 0:
        raise ModelError("核、水、其他电源的成本基期净供电产量合计必须大于零。")
    if sum(params[f"SHARE{t}"] for t in "BLC") <= 0:
        raise ModelError("三个交易品种的计划电量份额合计必须大于零。")
    if not params["YEAR"].is_integer() or not 2000 <= params["YEAR"] <= 2100:
        raise ModelError("履约年度应为 2000–2100 的整数。")
    return params


def simulate(overrides=None, dt=0.125, duration=6.0):
    params = validate_parameters(overrides or {}, dt, duration)
    state, initial_cache, cache = {}, {}, {}
    current_time = 0.0

    def evaluate(code):
        return eval(code, {"__builtins__": {}}, scope)

    def get(key):
        if key in state:
            return state[key]
        if key in params:
            return params[key]
        if key not in cache:
            try:
                value = float(evaluate(EQUATIONS[key]))
            except (ZeroDivisionError, OverflowError) as exc:
                raise ModelError(f"{VARIABLES[key]['name']} 无法计算，请检查分母与相关参数。") from exc
            if not math.isfinite(value):
                raise ModelError(f"{VARIABLES[key]['name']} 无有效结果，请检查交易量、供需与限额。")
            cache[key] = value
        return cache[key]

    def initial(key):
        if key not in initial_cache:
            initial_cache[key] = get(key)
        return initial_cache[key]

    scope = {"get": get, "initial": initial, "MIN": min, "MAX": max, "ABS": abs,
             "STEP": lambda height, when: height if current_time >= when else 0.0,
             "nan": math.nan}
    for key, (_, init) in STOCKS.items():
        state[key] = float(evaluate(init))
    rows = []
    total_steps = round(duration / dt)
    for step in range(total_steps + 1):
        current_time = step * dt
        cache.clear()
        row = {key: get(key) for key, v in VARIABLES.items() if v["group"] != "时间设置"}
        row["Time"] = current_time
        rows.append(row)
        if step < total_steps:
            # All derivatives use the same old state (simultaneous explicit Euler).
            derivatives = {key: evaluate(rate) for key, (rate, _) in STOCKS.items()}
            state = {key: state[key] + dt * derivatives[key] for key in state}
    return rows


def result_summary(rows):
    first, last = rows[0], rows[-1]
    return {
        "initial_price": first["TARGET"], "final_price": last["TARGET"],
        "price_change": last["TARGET"] - first["TARGET"],
        "pending_initial": first["Q_PENDING"], "pending_final": last["Q_PENDING"],
        "supply_ratio": last["RE"], "reference_cost": last["C_MIX"],
        "peak_margin": last["MARGIN"], "steps": len(rows),
        "products": [{"name": name, "price": last[f"PV{key}"], "volume": last[f"W{key}"],
                      "weight": last[f"W{key}"] / last["WEIGHT"]}
                     for key, name in [("B", "双边协商"), ("L", "挂牌交易"), ("C", "集中竞争")]],
        "months": [{"month": m, "initial_gap": first[f"GAP{m}"], "pending": last[f"GAP{m}"],
                    "new_contract": last[f"NEW{m}"], "room": last[f"ROOM{m}"]}
                   for m in range(1, 13)],
    }


def catalog():
    return {
        "version": MODEL["version"], "title": MODEL["title"], "description": MODEL["description"],
        "stock_count": len(STOCKS), "variable_count": len(VARIABLES),
        "source_sha256": MODEL["source_sha256"],
        "variables": [{"id": key, **v, "editable": key in EDITABLE,
                       "default": CONSTANTS.get(key),
                       "minimum": numeric_bounds(key)[0], "maximum": numeric_bounds(key)[1]}
                      for key, v in VARIABLES.items()],
    }
