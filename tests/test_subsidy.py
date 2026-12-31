import json, pytest
from engine.common.config import ROOT
from engine.common.subsidy import monthly, taxable
C = json.loads((ROOT / "config/subsidy_cases.json").read_text(encoding="utf-8"))
@pytest.mark.parametrize("c", C["official"], ids=lambda c: c["why"])
def test_official_examples(c): assert taxable(c["price"], c["subsidy"], c["lunch"]) == c["taxable"]
@pytest.mark.parametrize("c", C["monthly"])
def test_monthly(c):
    r = monthly(c["headcount"], c["days"], c["share"], c["price"], c["subsidy"])
    assert r == {k: c[k] for k in r}
