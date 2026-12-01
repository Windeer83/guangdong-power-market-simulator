from __future__ import annotations

import csv
import io
from pathlib import Path

from fastapi import FastAPI, HTTPException
from fastapi.responses import FileResponse, Response
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, ConfigDict, Field, field_validator

from .engine import ModelError, VARIABLES, catalog, result_summary, simulate
from .explanation import explain_prices

app = FastAPI(title="广东电力交易研究平台", version="1.0.0")


class SimulationRequest(BaseModel):
    model_config = ConfigDict(extra="forbid", allow_inf_nan=False)
    name: str = Field(default="自定义情景", max_length=80)
    parameters: dict[str, float] = Field(default_factory=dict, max_length=416)
    time_step: float = 0.125
    duration: float = Field(default=6, ge=1, le=24)

    @field_validator("parameters", mode="before")
    @classmethod
    def numbers_only(cls, value):
        if not isinstance(value, dict) or any(isinstance(v, bool) or not isinstance(v, (int, float)) for v in value.values()):
            raise ValueError("参数只接受数值。")
        return value


def run(request):
    try:
        return simulate(request.parameters, request.time_step, request.duration)
    except ModelError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc


@app.get("/healthz")
def health():
    return {"status": "ok", "model": "v12"}


@app.get("/api/model")
def model():
    return catalog()


@app.post("/api/simulate")
def simulation(request: SimulationRequest):
    rows = run(request)
    return {"name": request.name, "parameters": request.parameters,
            "time_step": request.time_step, "duration": request.duration,
            "summary": result_summary(rows), "rows": rows,
            "explanation": explain_prices(rows, request.time_step)}


@app.post("/api/export")
def export(request: SimulationRequest):
    rows = run(request)
    keys = ["Time"] + [key for key in VARIABLES if VARIABLES[key]["group"] != "时间设置"]
    stream = io.StringIO(newline="")
    writer = csv.writer(stream)
    writer.writerow(["交易推进时间（月）"] + [f"{VARIABLES[k]['name']} [{VARIABLES[k]['units']}]" for k in keys[1:]])
    writer.writerows([[row[key] for key in keys] for row in rows])
    return Response(content=stream.getvalue().encode("utf-8-sig"), media_type="text/csv; charset=utf-8",
                    headers={"Content-Disposition": 'attachment; filename="simulation-results.csv"'})


DIST = Path(__file__).resolve().parents[1] / "frontend/dist"
if (DIST / "assets").is_dir():
    app.mount("/assets", StaticFiles(directory=DIST / "assets"), name="assets")


@app.get("/favicon.svg", include_in_schema=False)
def favicon():
    return FileResponse(DIST / "favicon.svg")


@app.get("/", include_in_schema=False)
def home():
    if not (DIST / "index.html").exists():
        raise HTTPException(503, "请先在 frontend 目录执行 npm ci 和 npm run build。")
    return FileResponse(DIST / "index.html", headers={"Cache-Control": "no-cache"})
