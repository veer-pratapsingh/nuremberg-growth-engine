"""2027 meal subsidy, R 8.1 Abs. 7 Nr. 4 LStR. Twin of web/lib/subsidy.ts; both are tested against config/subsidy_cases.json."""
from .config import cfg

def taxable(price: float, subsidy: float, lunch: float) -> float:
    """Benefit per meal: lunch value minus what the employee pays, never more than the subsidy."""
    return round(min(subsidy, max(0.0, lunch - (price - subsidy))), 4)

def monthly(headcount: int, days: int, share: float, price: float, subsidy: float) -> dict:
    t = cfg("facts")["tax_2027"]; s = min(subsidy, t["max_subsidy"], price)
    meals = round(headcount * min(days, t["max_days"]) * share)
    cost, tax = meals * s, meals * taxable(price, s, t["lunch_value"]) * t["flat_tax"]
    return {"meals": meals, "cost": round(cost, 2), "tax": round(tax, 2), "total": round(cost + tax, 2), "employee": round(price - s, 2)}
