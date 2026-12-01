import hashlib
import json
import math
import re
import unittest
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

from fastapi.testclient import TestClient
from backend.engine import MODEL, ROOT, VARIABLES, ModelError, simulate
from backend.main import app


class ModelTests(unittest.TestCase):
    def test_source_equations_match(self):
        source = (ROOT / "models/v12.mdl").read_text(encoding="utf-8")
        equations = dict(re.findall(r'^"([^"]+)"\s*=\s*([^\r\n]+)', source, flags=re.M))
        self.assertEqual(len(equations), 416)
        self.assertEqual(equations, {v["name"]: v["equation"] for v in VARIABLES.values()})
        self.assertEqual(hashlib.sha256((ROOT / "models/v12.mdl").read_bytes()).hexdigest(), MODEL["source_sha256"])

    def test_native_vensim_reference(self):
        references = json.loads((Path(__file__).parent / "native_reference.json").read_text(encoding="utf-8"))
        cases = [("v12_base", {}, .125, "TARGET"), ("v12_coal_up", {"SHOCK": 160}, .125, "TARGET"),
                 ("v12_upper_cap", {"PRICE_HI": 430}, .125, "TARGET"),
                 ("v12_half_step", {}, .0625, "TARGET"), ("v12_gap", {}, .125, "Q_PENDING")]
        for name, params, dt, key in cases:
            with self.subTest(name=name):
                rows = simulate(params, dt)
                values = [r[key] for r in rows if abs(r["Time"] / .25 - round(r["Time"] / .25)) < 1e-8]
                ref = references[name]
                self.assertEqual(len(values), len(ref["native_table_values"]))
                self.assertLess(max(abs(a-b) for a, b in zip(values, ref["native_table_values"])), ref["absolute_tolerance"])

    def test_feedback_and_shock_timing(self):
        base, shock = simulate(), simulate({"SHOCK": 160})
        for before, after in zip(base, shock):
            if before["Time"] < 2:
                self.assertEqual(before["TARGET"], after["TARGET"])
            for m in range(1, 13):
                self.assertGreaterEqual(after[f"NEW{m}"], 0)
                self.assertLessEqual(after[f"NET{m}"], after[f"NCAP{m}"])
        self.assertGreater(shock[-1]["TARGET"], base[-1]["TARGET"])
        self.assertLess(base[-1]["Q_PENDING"], base[0]["Q_PENDING"])
        self.assertEqual(len({r["Q_SCENARIO"] for r in base}), 1)

    def test_signed_contracts_and_assessment_are_distinct(self):
        row = simulate({"QA1": 100, "QMULTI1": 0, "QMONTH1": 50, "QWEEK1": 40, "QDAY1": 0, "NCAP1": 180})[0]
        self.assertEqual((row["ROOM1"], row["SIGNED1"], row["NET1"]), (0, 150, 190))
        self.assertEqual(simulate({"CONT1": 300, "CONT2": 300})[0]["CURVE"], 2)

    def test_invalid_inputs_have_domain_errors(self):
        for params in [{"TAU_SIGN": 0}, {"PRICE_HI": 300}, {"LOSS": 1}, {"COAL0": math.nan},
                       {"TARGET": 1}, {"SEC_FLOW": 100000}, {"SHAREB": 0, "SHAREL": 0, "SHAREC": 0},
                       {"Q_BASE_PLAN": 0}, {"NEED1": 0, "NEED2": 0}]:
            with self.subTest(params=params), self.assertRaises(ModelError):
                simulate(params)

    def test_concurrent_runs_are_isolated(self):
        with ThreadPoolExecutor(max_workers=4) as pool:
            results = list(pool.map(lambda shock: simulate({"SHOCK": shock})[-1]["TARGET"], [0, 160, 0, 160]))
        self.assertEqual(results[0], results[2])
        self.assertEqual(results[1], results[3])
        self.assertNotEqual(results[0], results[1])


class ApiTests(unittest.TestCase):
    def setUp(self):
        self.client = TestClient(app)

    def test_catalog_and_run(self):
        self.assertEqual(self.client.get("/healthz").json()["status"], "ok")
        self.assertEqual(self.client.get("/api/model").json()["stock_count"], 15)
        response = self.client.post("/api/simulate", json={"parameters": {"SHOCK": 160}})
        self.assertEqual(response.status_code, 200)
        self.assertAlmostEqual(response.json()["summary"]["final_price"], 507.859860248, places=7)
        for point in response.json()["rows"]:
            potential = (point["A0"] + point["BC"] * (point["C_MIX"] - point["CREF"])
                         + point["BS"] * (1 / point["RE"] - 1 / point["RREF"])
                         + point["RISK"] + point["BEHAV"])
            self.assertAlmostEqual(point["MODEL"], potential, places=8)

    def test_invalid_parameter_and_export(self):
        for params in [{"COAL0": "800"}, {"COAL0": True}, {"COAL0": -1}, {"LOSS": 1}, {"TARGET": 0}]:
            self.assertEqual(self.client.post("/api/simulate", json={"parameters": params}).status_code, 422)
        response = self.client.post("/api/export", json={})
        self.assertEqual(response.status_code, 200)
        self.assertTrue(response.content.startswith(b"\xef\xbb\xbf"))
        self.assertIn("广东年度综合成交预测价格", response.content.decode("utf-8-sig"))


if __name__ == "__main__":
    unittest.main()
