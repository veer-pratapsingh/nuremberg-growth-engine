import sys
from pathlib import Path
sys.path.insert(0, str(Path(__file__).parents[1] / "scripts"))

def test_plan_reaches_the_goal_and_adds_up():
    from engine.common.config import cfg
    from onepager import model
    p = cfg("plan"); m = model(p); low, high = (model(p, **p["scenarios"][k]) for k in ("low", "high"))
    assert m["leads"] >= 20 and abs(m["cpl"] * m["leads"] - m["total"]) < .01 and abs(m["spend"]["letters"] - 750) < 5
    assert low["leads"] < m["leads"] < high["leads"] and low["cpl"] > 2 * m["cpl"]
