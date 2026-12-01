import unittest

from backend.engine import simulate
from backend.explanation import explain_prices


class PriceAccountingTests(unittest.TestCase):
    def test_every_timepoint_reconciles_under_changed_lags_weights_and_limits(self):
        cases = [{}, {"SHOCK": 160}, {"PRICE_HI": 430}, {"PRICE_LO": 470},
                 {"SHOCK": -200, "TAU_PRICE": 1.25, "TAU_SIGN": 2},
                 {"INITB": 410, "INITL": 480, "INITC": 530, "SHAREB": .1,
                  "SHAREL": .7, "GROUP_SHARE": .6, "OFFL": 25, "OFFC": -30},
                 {"MU": 500, "HHI": .3, "E_END": 766500000, "CONT1": 300}]
        for params in cases:
            for dt in (.0625, .125, .25):
                with self.subTest(params=params, dt=dt):
                    rows = simulate(params, dt)
                    explanation = explain_prices(rows, dt)
                    self.assertEqual(len(rows), len(explanation["rows"]))
                    for row, item in zip(rows, explanation["rows"]):
                        self.assertAlmostEqual(sum(item["instant"].values()), row["MODEL"], places=8)
                        self.assertAlmostEqual(sum(item["contributions"].values()), row["TARGET"], places=8)

    def test_step_shock_does_not_instantaneously_change_price_state(self):
        base = explain_prices(simulate(), .125)
        shock = explain_prices(simulate({"SHOCK": 160}), .125)
        at_shock = shock["rows"][16]
        self.assertGreater(at_shock["instant"]["cost"], 0)
        self.assertEqual(at_shock["contributions"]["cost"], 0)
        self.assertGreater(shock["rows"][17]["contributions"]["cost"], 0)
        price_delta = shock["rows"][-1]["total"] - base["rows"][-1]["total"]
        self.assertAlmostEqual(shock["rows"][-1]["contributions"]["cost"], price_delta, places=8)

    def test_initial_price_and_boundary_are_explicit(self):
        first = explain_prices(simulate({"PRICE_HI": 430}), .125)["rows"][0]
        self.assertAlmostEqual(first["contributions"]["initial"], 450)
        self.assertAlmostEqual(first["contributions"]["boundary"], -20)
        self.assertAlmostEqual(first["total"], 430)


if __name__ == "__main__":
    unittest.main()
