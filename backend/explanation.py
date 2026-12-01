"""Exact accounting of the v12 price equation through its dynamic states.

This is an additive reconstruction of the model, not an estimated causal effect.
The decomposition follows the same explicit Euler steps as the simulation.
"""
import math

TERMS = [
    {"id": "initial", "name": "初始价格留存", "node": "INITB", "formula": "各品种初始价格按相同议价速度衰减后，再按有效统计电量加权"},
    {"id": "intercept", "name": "基准价格截距", "node": "A0", "formula": "基准价格截距"},
    {"id": "cost", "name": "供电成本传导", "node": "C_MIX", "formula": "成本传导系数 ×（省内综合供电参考成本 − 参考综合供电成本）"},
    {"id": "supply", "name": "年度供需传导", "node": "RE", "formula": "供需传导系数 ×（1 / 年度电量供需比 − 1 / 参考年度供需比）"},
    {"id": "peak", "name": "峰时余度风险", "node": "MARGIN", "formula": "余度不足风险系数 × MAX（参考峰时余度 − 最低峰时供需余度，0）"},
    {"id": "curve", "name": "合约曲线偏差", "node": "CURVE", "formula": "曲线偏差风险系数 × 拟签合约需求曲线偏差率"},
    {"id": "expectation", "name": "现货价格预期", "node": "MU", "formula": "现货预期传导系数 ×（现货价格预期 − 现货价格参考值）"},
    {"id": "signing", "name": "待签需求议价", "node": "Q_PRESSURE", "formula": "待签需求价格系数 × 年度待签电量比例"},
    {"id": "concentration", "name": "市场集中度", "node": "HHI", "formula": "集中度差价格系数 ×（卖买方集中度差 − 集中度差参考值）"},
    {"id": "offset", "name": "品种价格偏移", "node": "OFFL", "formula": "双边、挂牌、集中竞争的价格偏移经议价调整后，按有效统计电量加权"},
    {"id": "boundary", "name": "合同限价调整", "node": "PVB", "formula": "限价后的综合成交价格 − 三类议价价格状态的电量加权值"},
]


def instantaneous_terms(row):
    return {
        "intercept": row["A0"],
        "cost": row["BC"] * (row["C_MIX"] - row["CREF"]),
        "supply": row["BS"] * (1 / row["RE"] - 1 / row["RREF"]),
        "peak": row["GZ"] * max(row["MREF"] - row["MARGIN"], 0),
        "curve": row["GD"] * row["CURVE"],
        "expectation": row["TMU"] * (row["MU"] - row["MUREF"]),
        "signing": row["TU"] * row["Q_PRESSURE"],
        "concentration": row["TH"] * (row["HHI"] - row["HREF"]),
    }


def explain_prices(rows, dt):
    carried = {p: rows[0][f"INIT{p}"] for p in "BLC"}
    offsets = {p: 0.0 for p in "BLC"}
    effects = {key: 0.0 for key in instantaneous_terms(rows[0])}
    trace = []
    for index, row in enumerate(rows):
        instant = instantaneous_terms(row)
        weights = {p: row[f"W{p}"] / row["WEIGHT"] for p in "BLC"}
        state_price = sum(weights[p] * row[f"STATE{p}"] for p in "BLC")
        contributions = {
            **effects,
            "initial": sum(weights[p] * carried[p] for p in "BLC"),
            "offset": sum(weights[p] * offsets[p] for p in "BLC"),
            "boundary": row["TARGET"] - state_price,
        }
        total = math.fsum(contributions.values())
        error = total - row["TARGET"]
        if not math.isclose(math.fsum(instant.values()), row["MODEL"], rel_tol=1e-10, abs_tol=1e-8):
            raise ValueError("Potential price accounting no longer matches the model equation.")
        if not math.isclose(total, row["TARGET"], rel_tol=1e-10, abs_tol=1e-8):
            raise ValueError("Dynamic price accounting no longer matches the model states.")
        trace.append({"Time": row["Time"], "instant": instant, "contributions": contributions,
                      "total": total, "error": error, "state_price": state_price})
        if index < len(rows) - 1:
            alpha = dt / row["TAU_PRICE"]
            effects = {key: value + alpha * (instant[key] - value) for key, value in effects.items()}
            carried = {p: value * (1 - alpha) for p, value in carried.items()}
            offsets = {p: value + alpha * (row[f"OFF{p}"] - value) for p, value in offsets.items()}
    return {"terms": TERMS, "rows": trace,
            "method": "将议价目标各分项按原模型相同的时间步长和调整速度积分，再加入初始价格留存、品种偏移与限价调整。分项合计等于综合成交价格。"}
