from typing import Literal
from pydantic import BaseModel, Field, model_validator


class GenerateRequest(BaseModel):
    name: str = Field(
        default="Retail universe · Synthetic", min_length=1, max_length=200
    )
    transactions: int = Field(default=10000, ge=100, le=100000)
    seed: int = Field(default=42, ge=0, le=2**31 - 1)


class ETLRequest(BaseModel):
    dataset_id: str
    mapping: dict[str, str] = Field(default_factory=dict)
    day_first: bool = False


class MiningParameters(BaseModel):
    min_support: float = Field(default=0.05, gt=0, le=1)
    min_confidence: float = Field(default=0.70, ge=0, le=1)
    min_lift: float = Field(default=1.0, ge=0, le=10000)
    max_rules: int = Field(default=100, ge=1, le=5000)
    max_antecedent: int = Field(default=3, ge=1, le=5)
    max_consequent: int = Field(default=2, ge=1, le=5)
    delta: float = Field(default=0.05, gt=0, le=1)
    ranking_metric: Literal["confidence", "lift", "support", "leverage"] = "lift"
    max_products: int = Field(default=100, ge=2, le=500)


class MiningRequest(MiningParameters):
    dataset_id: str
    algorithm: Literal["apriori", "fpgrowth", "both"] = "apriori"


class ComparisonRequest(MiningParameters):
    dataset_id: str
    sizes: list[int] = Field(
        default=[1000, 2500, 5000, 10000], min_length=1, max_length=8
    )
    repeats: int = Field(default=3, ge=1, le=5)

    @model_validator(mode="after")
    def validate_sizes(self):
        if any(size < 10 or size > 100000 for size in self.sizes):
            raise ValueError("Benchmark sizes must be between 10 and 100,000")
        self.sizes = sorted(set(self.sizes))
        return self


class CartRequest(BaseModel):
    dataset_id: str
    run_id: str | None = None
    products: list[str] = Field(default_factory=list, max_length=100)
    limit: int = Field(default=8, ge=1, le=50)


class SimulationRequest(BaseModel):
    price: float = Field(gt=0, le=10000000)
    gross_margin: float = Field(default=0.30, ge=0, le=1)
    acceptance_rate: float = Field(default=0.10, ge=0, le=1)
    eligible_transactions: int = Field(default=1000, ge=0, le=100000000)
    discount: float = Field(default=0.05, ge=0, le=1)


class OLAPRequest(BaseModel):
    dataset_id: str
    operation: Literal["roll-up", "drill-down", "slice", "dice", "pivot"] = "roll-up"
    dimensions: list[str] = Field(default=["category"], min_length=1, max_length=3)
    measure: Literal["sales_amount", "quantity", "transactions"] = "sales_amount"
    aggregation: Literal["sum", "avg", "count"] = "sum"
    filters: dict[str, list[str]] = Field(default_factory=dict)
    limit: int = Field(default=100, ge=1, le=1000)
