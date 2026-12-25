"""Generate the 10-slide Civic Watch (DA03) Executive Presentation Deck (.pptx) from live data."""

from __future__ import annotations

import json
import logging
from pathlib import Path
from typing import Any

import matplotlib
import matplotlib.pyplot as plt
import numpy as np
from pptx import Presentation
from pptx.dml.color import RGBColor
from pptx.enum.shapes import MSO_SHAPE
from pptx.enum.text import PP_ALIGN
from pptx.util import Inches, Pt

from da03.config.logging_config import configure_logging
from da03.config.settings import ProjectSettings

matplotlib.use("Agg")
logger = logging.getLogger(__name__)

NAVY = RGBColor(0x0F, 0x25, 0x37)
BG_LIGHT = RGBColor(0xF6, 0xF8, 0xFA)
WHITE = RGBColor(0xFF, 0xFF, 0xFF)
INK_DARK = RGBColor(0x0F, 0x17, 0x2A)
INK_MUTED = RGBColor(0x47, 0x55, 0x69)
COBALT = RGBColor(0x1D, 0x4E, 0xD8)
CRIMSON = RGBColor(0xB9, 0x1C, 0x1C)
FOREST = RGBColor(0x04, 0x78, 0x57)
AMBER = RGBColor(0xB4, 0x53, 0x09)
BORDER_GRAY = RGBColor(0xDD, 0xE3, 0xEA)


def _style_ax(ax: Any) -> None:
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.spines["left"].set_color("#CBD5E1")
    ax.spines["bottom"].set_color("#CBD5E1")
    ax.tick_params(colors="#475569", labelsize=9)
    ax.grid(axis="y", color="#E2E8F0", linestyle="-", linewidth=0.7)
    ax.set_axisbelow(True)


def generate_deck_charts(bundle: dict[str, Any], fig_dir: Path) -> dict[str, Path]:
    """Render 6 clean, high-DPI matplotlib charts directly from dashboard_data.json."""
    fig_dir.mkdir(parents=True, exist_ok=True)
    paths: dict[str, Path] = {}

    # 1. Pareto Top 8 Problems
    pareto = bundle["problem_pareto"][:8]
    fig, ax = plt.subplots(figsize=(7.2, 4.2), dpi=220)
    labels = [p["problem"] for p in pareto][::-1]
    vals = [p["total_requests"] for p in pareto][::-1]
    cums = [p["cumulative_share_pct"] for p in pareto][::-1]
    bars = ax.barh(labels, vals, color="#1D4ED8", height=0.62)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.grid(axis="x", color="#E2E8F0", linewidth=0.7)
    ax.set_axisbelow(True)
    ax.set_xlabel("Requests (observed window)", fontsize=9, color="#475569")
    for bar, v, c in zip(bars, vals, cums, strict=True):
        ax.text(v + max(vals) * 0.015, bar.get_y() + bar.get_height() / 2, f"{v:,} ({c:.0f}% cum)", va="center", fontsize=8, color="#0F172A")
    ax.set_xlim(0, max(vals) * 1.28)
    plt.tight_layout()
    p1 = fig_dir / "deck_pareto.png"
    fig.savefig(p1, facecolor="white")
    plt.close(fig)
    paths["pareto"] = p1

    # 2. Kaplan-Meier Survival Curves
    fig, ax = plt.subplots(figsize=(7.2, 4.2), dpi=220)
    colors = ["#0F2537", "#B91C1C", "#B45309", "#1D4ED8", "#64748B"]
    for idx, ag in enumerate(bundle["survival_top_agencies"]):
        pts = bundle["survival_curves"].get(ag, [])
        xs = [pt["hour"] for pt in pts]
        ys = [pt["survival_prob"] * 100.0 for pt in pts]
        ax.step(xs, ys, where="post", label=ag, color=colors[idx % len(colors)], linewidth=2.4 if ag == "HPD" else 1.7)
    ax.axhline(50, color="#94A3B8", linestyle="--", linewidth=1)
    ax.axvline(72, color="#CBD5E1", linestyle=":", linewidth=1)
    _style_ax(ax)
    ax.set_ylim(0, 102)
    ax.set_xlabel("Elapsed Hours Since Creation", fontsize=9, color="#475569")
    ax.set_ylabel("Still Open S(t) %", fontsize=9, color="#475569")
    ax.legend(frameon=False, fontsize=8.5, loc="upper right")
    plt.tight_layout()
    p2 = fig_dir / "deck_survival.png"
    fig.savefig(p2, facecolor="white")
    plt.close(fig)
    paths["survival"] = p2

    # 3. Case-Mix O/E Ratio
    cm = [a for a in bundle["agency_performance"] if a.get("oe_ratio") is not None]
    cm = sorted(cm, key=lambda x: x["oe_ratio"])
    fig, ax = plt.subplots(figsize=(7.2, 4.2), dpi=220)
    ag_labels = [a["agency_code"] for a in cm]
    oe_vals = [a["oe_ratio"] for a in cm]
    bar_cols = ["#047857" if v <= 1.0 else "#B91C1C" for v in oe_vals]
    ax.barh(ag_labels, oe_vals, color=bar_cols, height=0.62)
    ax.axvline(1.0, color="#0F172A", linestyle="--", linewidth=1.2)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.grid(axis="x", color="#E2E8F0", linewidth=0.7)
    ax.set_axisbelow(True)
    ax.set_xlabel("Observed-to-Expected (O/E) Ratio (< 1.0 Faster Than Mix)", fontsize=9, color="#475569")
    plt.tight_layout()
    p3 = fig_dir / "deck_casemix.png"
    fig.savefig(p3, facecolor="white")
    plt.close(fig)
    paths["casemix"] = p3

    # 4. Reconstructed Historical Backlog & Inflow/Outflow
    bl = bundle["backlog_city_daily"]
    fig, ax = plt.subplots(figsize=(7.2, 4.2), dpi=220)
    dates = [d["snapshot_date"][5:] for d in bl]
    x = np.arange(len(dates))
    ax.bar(x - 0.18, [d["inflow_new"] for d in bl], width=0.35, color="#CBD5E1", label="Daily inflow")
    ax.bar(x + 0.18, [d["outflow_closed"] for d in bl], width=0.35, color="#94A3B8", label="Daily outflow")
    ax.plot(x, [d["open_backlog"] for d in bl], color="#B91C1C", marker="o", linewidth=2.3, label="Open backlog (EOD)")
    ax.set_xticks(x)
    ax.set_xticklabels(dates, fontsize=8.5)
    _style_ax(ax)
    ax.set_ylabel("Requests", fontsize=9, color="#475569")
    ax.legend(frameon=False, fontsize=8.5, loc="upper left")
    plt.tight_layout()
    p4 = fig_dir / "deck_backlog.png"
    fig.savefig(p4, facecolor="white")
    plt.close(fig)
    paths["backlog"] = p4

    # 5. Borough Median Resolution (Single-Axis)
    boros = [b for b in bundle["borough_performance"] if b["borough"] != "UNSPECIFIED"]
    boros = sorted(boros, key=lambda x: x["median_resolution_hours"] or 0)
    city_med = float(bundle["executive_kpis"]["median_resolution_hours"])
    fig, ax = plt.subplots(figsize=(7.2, 4.2), dpi=220)
    b_labels = [b["borough"] for b in boros]
    b_vals = [b["median_resolution_hours"] or 0 for b in boros]
    b_cols = ["#B91C1C" if v > city_med else "#94A3B8" for v in b_vals]
    bars = ax.barh(b_labels, b_vals, color=b_cols, height=0.58)
    ax.axvline(city_med, color="#0F172A", linestyle="--", linewidth=1.2)
    ax.spines["top"].set_visible(False)
    ax.spines["right"].set_visible(False)
    ax.grid(axis="x", color="#E2E8F0", linewidth=0.7)
    ax.set_axisbelow(True)
    ax.set_xlabel(f"Median Resolution Hours (Dashed = {city_med:.1f}h Citywide Median)", fontsize=9, color="#475569")
    for bar, v in zip(bars, b_vals, strict=True):
        ax.text(v + 0.5, bar.get_y() + bar.get_height() / 2, f"{v:.1f}h", va="center", fontsize=8.5, color="#0F172A")
    ax.set_xlim(0, max(b_vals) * 1.18)
    plt.tight_layout()
    p5 = fig_dir / "deck_borough.png"
    fig.savefig(p5, facecolor="white")
    plt.close(fig)
    paths["borough"] = p5

    # 6. 90-Day Forecast Fan Chart
    hist = bundle["forecast_history"][-60:]
    fc = bundle["forecast_90d"]
    fig, ax = plt.subplots(figsize=(7.8, 4.1), dpi=220)
    xh = np.arange(len(hist))
    xf = np.arange(len(hist), len(hist) + len(fc))
    ax.plot(xh, [h["total_requests"] for h in hist], color="#0F2537", linewidth=1.6, label="Historical (last 60d)")
    ax.plot(xf, [f["point_forecast"] for f in fc], color="#1D4ED8", linewidth=2.2, label="Holt-Winters forecast (90d)")
    ax.fill_between(xf, [f["pi95_lower"] for f in fc], [f["pi95_upper"] for f in fc], color="#1D4ED8", alpha=0.14, label="95% prediction interval")
    ax.axvline(len(hist) - 1, color="#64748B", linestyle="--", linewidth=1)
    _style_ax(ax)
    ax.set_ylabel("Daily Requests", fontsize=9, color="#475569")
    ax.set_xlabel("Days (60d Historical -> 90d Forecast Horizon)", fontsize=9, color="#475569")
    ax.legend(frameon=False, fontsize=8.5, loc="upper left")
    plt.tight_layout()
    p6 = fig_dir / "deck_forecast.png"
    fig.savefig(p6, facecolor="white")
    plt.close(fig)
    paths["forecast"] = p6

    return paths


def _add_content_slide(
    prs: Presentation,
    chapter: str,
    action_title: str,
    slide_num: int,
    total_slides: int = 10,
) -> Any:
    slide = prs.slides.add_slide(prs.slide_layouts[6])
    bg = slide.background.fill
    bg.solid()
    bg.fore_color.rgb = BG_LIGHT

    # Top thin navy accent bar
    bar = slide.shapes.add_shape(MSO_SHAPE.RECTANGLE, Inches(0), Inches(0), Inches(13.333), Inches(0.12))
    bar.fill.solid()
    bar.fill.fore_color.rgb = NAVY
    bar.line.fill.background()

    # Chapter label
    tb_ch = slide.shapes.add_textbox(Inches(0.6), Inches(0.28), Inches(12.0), Inches(0.3))
    p_ch = tb_ch.text_frame.paragraphs[0]
    p_ch.text = chapter
    p_ch.font.name = "Calibri"
    p_ch.font.size = Pt(11)
    p_ch.font.bold = True
    p_ch.font.color.rgb = COBALT

    # Action title
    tb_t = slide.shapes.add_textbox(Inches(0.6), Inches(0.55), Inches(12.1), Inches(0.8))
    tf_t = tb_t.text_frame
    tf_t.word_wrap = True
    p_t = tf_t.paragraphs[0]
    p_t.text = action_title
    p_t.font.name = "Calibri"
    p_t.font.size = Pt(22)
    p_t.font.bold = True
    p_t.font.color.rgb = INK_DARK

    # Footer
    tb_f = slide.shapes.add_textbox(Inches(0.6), Inches(7.05), Inches(12.1), Inches(0.3))
    p_f = tb_f.text_frame.paragraphs[0]
    p_f.text = f"Civic Watch (DA03) | NYC Open Data Simulation (erm2-nwe9 & cs9t-e3x8) | Slide {slide_num} / {total_slides}"
    p_f.font.name = "Calibri"
    p_f.font.size = Pt(9.5)
    p_f.font.color.rgb = INK_MUTED

    return slide


def _add_card(
    slide: Any,
    left: float,
    top: float,
    width: float,
    height: float,
    title: str,
    body_lines: list[str],
    accent: RGBColor = COBALT,
) -> None:
    card = slide.shapes.add_shape(MSO_SHAPE.ROUNDED_RECTANGLE, Inches(left), Inches(top), Inches(width), Inches(height))
    card.fill.solid()
    card.fill.fore_color.rgb = WHITE
    card.line.color.rgb = BORDER_GRAY
    card.line.width = Pt(1)

    tb = slide.shapes.add_textbox(Inches(left + 0.2), Inches(top + 0.16), Inches(width - 0.4), Inches(height - 0.3))
    tf = tb.text_frame
    tf.word_wrap = True
    p0 = tf.paragraphs[0]
    p0.text = title
    p0.font.name = "Calibri"
    p0.font.size = Pt(13)
    p0.font.bold = True
    p0.font.color.rgb = accent

    for line in body_lines:
        p = tf.add_paragraph()
        p.text = line
        p.space_before = Pt(6)
        p.font.name = "Calibri"
        p.font.size = Pt(11.5)
        p.font.color.rgb = INK_DARK


def build_executive_deck(bundle: dict[str, Any], fig_dir: Path, output_pptx: Path) -> Path:
    """Build the 10-slide Civic Watch executive presentation deck."""
    charts = generate_deck_charts(bundle, fig_dir)
    kpi = bundle["executive_kpis"]
    prs = Presentation()
    prs.slide_width = Inches(13.333)
    prs.slide_height = Inches(7.5)

    # Slide 1: Cover
    s1 = prs.slides.add_slide(prs.slide_layouts[6])
    s1.background.fill.solid()
    s1.background.fill.fore_color.rgb = NAVY

    tb1 = s1.shapes.add_textbox(Inches(0.9), Inches(2.0), Inches(11.5), Inches(2.6))
    tf1 = tb1.text_frame
    tf1.word_wrap = True
    p = tf1.paragraphs[0]
    p.text = "Civic Watch (DA03)"
    p.font.name = "Calibri"
    p.font.size = Pt(18)
    p.font.bold = True
    p.font.color.rgb = RGBColor(0x93, 0xC5, 0xFD)

    p2 = tf1.add_paragraph()
    p2.text = "NYC 311 Public Service Operations Intelligence"
    p2.space_before = Pt(8)
    p2.font.name = "Calibri"
    p2.font.size = Pt(38)
    p2.font.bold = True
    p2.font.color.rgb = WHITE

    p3 = tf1.add_paragraph()
    p3.text = "From 23.5M+ public service logs to reproducible backlog diagnostics, right-censored survival analysis, spatial hotspots, and 90-day workload forecasting."
    p3.space_before = Pt(14)
    p3.font.name = "Calibri"
    p3.font.size = Pt(16)
    p3.font.color.rgb = RGBColor(0xCB, 0xD5, 0xE1)

    tb_meta = s1.shapes.add_textbox(Inches(0.9), Inches(5.8), Inches(11.5), Inches(1.0))
    pm = tb_meta.text_frame.paragraphs[0]
    pm.text = (
        f"Snapshot window: {kpi['window_start']} to {kpi['window_end']} ({kpi['total_requests']:,} canonical requests) | "
        "Stack: DuckDB + Parquet + SQL + Python + React\n"
        "Disclaimer: Independent analytical simulation using public NYC Open Data (erm2-nwe9 & cs9t-e3x8)."
    )
    pm.font.name = "Calibri"
    pm.font.size = Pt(11)
    pm.font.color.rgb = RGBColor(0x94, 0xA3, 0xB8)

    # Slide 2: Executive Summary
    s2 = _add_content_slide(
        prs,
        "Executive summary",
        "HPD drives most overdue backlog at 108.5h true median resolution while Bronx faces 4.5x slower closure than Brooklyn",
        2,
    )
    cards_s2 = [
        ("Demand concentration", ["Top 5 problem categories generate 45.1% of all requests.", "NYPD (38.9%) and HPD (31.8%) absorb 70.7% of total citywide volume."], COBALT),
        ("Censoring bias exposed", ["Naive closed-only medians understate DOT by +96% (27.8h vs 54.4h KM).", "HPD true KM median is 108.5h vs 89.7h naive (+21% bias)."], CRIMSON),
        ("Geographic strain", ["Brooklyn leads volume (30.6%, 5.0h median).", "Bronx has longest median (22.6h), lowest closed SLA (73.6%), highest overdue (30.7%)."], AMBER),
        ("90-day demand outlook", ["Holt-Winters achieves 6.18% WAPE on 720 historical days.", "Projects ~300k requests per 30-day block (95% upper surge bound 362k-396k)."], FOREST),
    ]
    for i, (ctitle, clines, ccol) in enumerate(cards_s2):
        col = i % 2
        row = i // 2
        _add_card(s2, 0.6 + col * 6.15, 1.55 + row * 2.6, 5.9, 2.35, ctitle, clines, ccol)

    # Slide 3: Architecture & Differentiators
    s3 = _add_content_slide(
        prs,
        "Architecture & methodology",
        "Reproducible local-first pipeline eliminates four classic NYC 311 analytical pitfalls",
        3,
    )
    _add_card(
        s3, 0.6, 1.55, 12.1, 1.45, "End-to-end local-first stack",
        ["NYC 311 & SLA SODA APIs -> Keyset Pagination (created_date, unique_key) -> Immutable Parquet Snapshots + SHA-256 -> DuckDB Star Schema (5 Dims + 5 Facts) -> 7 Reconciled SQL Marts + 9 Jupyter Notebooks -> 5-Page React Web Dashboard."],
        NAVY,
    )
    diffs = [
        ("1. Historical backlog reconstruction", ["Reconstructs open backlog at every snapshot date t via created <= t and (closed IS NULL or closed > t).", "Never relies on mutable current status."], COBALT),
        ("2. Right-censored survival analysis", ["Kaplan-Meier estimator with 95% Greenwood CIs keeps unresolved open requests in time-to-close math.", "Bonferroni Log-Rank tests confirm significance."], CRIMSON),
        ("3. Case-mix & SLA governance", ["Indirect O/E ratio + HC3 log-OLS control for problem mix.", "Resolved API drift (descriptor_2, agency_name); explicit UNMAPPED label (22.5%)."], FOREST),
    ]
    for i, (dt, dl, dc) in enumerate(diffs):
        _add_card(s3, 0.6 + i * 4.1, 3.3, 3.9, 3.35, dt, dl, dc)

    # Slide 4: Situation - Demand & Pareto
    s4 = _add_content_slide(
        prs,
        "Situation: demand intelligence",
        "Five problem categories generate 45.1% of incoming 311 service workload",
        4,
    )
    s4.shapes.add_picture(str(charts["pareto"]), Inches(0.6), Inches(1.55), width=Inches(7.6))
    _add_card(
        s4, 8.45, 1.55, 4.25, 4.9, "Operational takeaways",
        [
            "Illegal Parking (16.1%), Heat/Hot Water (11.7%), and Noise - Residential (9.2%) dominate volume.",
            "Volume alone does not equal backlog risk: Illegal Parking closes in 1.4h median, while Heat/Hot Water takes 83.0h and Unsanitary Condition takes 210.9h.",
            "Targeted workflow improvements in just 5 categories yield disproportionate operational leverage.",
        ],
        COBALT,
    )

    # Slide 5: Complication 1 - Survival Analysis
    s5 = _add_content_slide(
        prs,
        "Complication 1: right-censored resolution",
        "71.7% of HPD requests remain open after 72 hours; closed-only medians severely understate true duration",
        5,
    )
    s5.shapes.add_picture(str(charts["survival"]), Inches(0.6), Inches(1.55), width=Inches(7.6))
    _add_card(
        s5, 8.45, 1.55, 4.25, 4.9, "Censoring bias quantified",
        [
            "HPD: 89.7h naive closed median -> 108.5h Kaplan-Meier median (+21% bias; 28.1% censored).",
            "DOT: 27.8h naive closed median -> 54.4h Kaplan-Meier median (+96% bias; 17.0% censored).",
            "NYPD: 1.3h median (0% censored; 0% open at 72h).",
            "Implication: Executive reporting must pair closed medians with right-censored survival curves.",
        ],
        CRIMSON,
    )

    # Slide 6: Complication 2 - Case-Mix Benchmarking
    s6 = _add_content_slide(
        prs,
        "Complication 2: case-mix-adjusted benchmarking",
        "Even after adjusting for problem mix, HPD (1.70x O/E) and DOT (1.40x O/E) resolve slower than expected",
        6,
    )
    s6.shapes.add_picture(str(charts["casemix"]), Inches(0.6), Inches(1.55), width=Inches(7.6))
    _add_card(
        s6, 8.45, 1.55, 4.25, 4.9, "Case-mix & workload pressure",
        [
            "O/E Ratio compares observed agency median against expected duration given its exact problem_group mix.",
            "HPD holds the highest descriptive Workload Pressure Index (80.5 / 100, High tier) with 2,191 overdue open requests.",
            "Caveat: Observational model only; reflects workflow complexity, NOT employee productivity or staffing capacity.",
        ],
        AMBER,
    )

    # Slide 7: Complication 3 - Backlog & SLA Governance
    s7 = _add_content_slide(
        prs,
        "Complication 3: backlog & SLA governance",
        "22.5% of requests lack an official SLA while 25.8% of mapped open backlog is already overdue",
        7,
    )
    s7.shapes.add_picture(str(charts["backlog"]), Inches(0.6), Inches(1.55), width=Inches(7.6))
    _add_card(
        s7, 8.45, 1.55, 4.25, 4.9, "SLA governance breakdown",
        [
            "Mapped 1:1 to official SLA: 76.9% (75,556 requests).",
            "Unmapped taxonomy gap: 22.5% (22,123 requests; official SLA table last updated Mar 2024).",
            "Closed SLA compliance (80.9%) and open overdue rate (25.8%) are strictly separated.",
            "Lowest agency coverage: DOT (36.5%) and HPD (64.6%, 36.6% closed SLA compliance).",
        ],
        NAVY,
    )

    # Slide 8: Complication 4 - Geographic Hotspots & Recurrence
    s8 = _add_content_slide(
        prs,
        "Complication 4: geographic & recurrence intelligence",
        "Bronx median resolution (22.6h) is 4.5x slower than Brooklyn (5.0h), led by recurring Heat/Hot Water ZIPs",
        8,
    )
    s8.shapes.add_picture(str(charts["borough"]), Inches(0.6), Inches(1.55), width=Inches(7.6))
    _add_card(
        s8, 8.45, 1.55, 4.25, 4.9, "Top recurring ZIP clusters",
        [
            "Manhattan 10002 (Traffic): 487 req (54.1/day, 0.02h inter-arrival).",
            "Queens 11101 (Illegal Parking): 453 req (50.3/day).",
            "Brooklyn 11226 & Bronx 10458 / 10468 (Heat/Hot Water): 356-399 req (~40-44/day).",
            "Caveat: Raw counts are not population-normalized; recurring ZIP requests do not prove identical physical incidents.",
        ],
        CRIMSON,
    )

    # Slide 9: Workload Forecasting
    s9 = _add_content_slide(
        prs,
        "Forward outlook: 30/60/90-day workload forecasting",
        "Holt-Winters beats baselines at 6.18% WAPE and projects ~300k requests per 30-day block",
        9,
    )
    s9.shapes.add_picture(str(charts["forecast"]), Inches(0.6), Inches(1.55), width=Inches(7.9))
    _add_card(
        s9, 8.7, 1.55, 4.0, 4.9, "Backtest & 90-day outlook",
        [
            "4-fold rolling-origin backtest (720 days): Holt-Winters 6.18% WAPE vs Seasonal Naive 6.77% vs Moving Avg 7.46%.",
            "Days 1-30: 301,642 (95% PI: 241k-362k).",
            "Days 31-60: 299,653 (95% PI: 221k-379k).",
            "Days 61-90: 302,817 (95% PI: 209k-396k).",
            "Caveat: Volume forecast != staffing headcount.",
        ],
        FOREST,
    )

    # Slide 10: Resolution - Recommendations Table
    s10 = _add_content_slide(
        prs,
        "Resolution: prioritized recommendations",
        "Five evidence-based operational interventions with clear owners and measurable KPIs",
        10,
    )
    rows_data = [
        ("Priority", "Owner", "Recommended Intervention", "Target KPI / Measurement"),
        ("High", "HPD Operations", "Winter triage workflow for Heat/Hot Water & Unsanitary queues in ZIPs 11226, 10458, 10468", "Overdue open < 1,500 (from 2,191); S(72h) < 60%"),
        ("High", "City Operations", "Institutionalize Kaplan-Meier right-censored medians & timestamp backlog in executive reviews", "100% dual closed + open reporting adoption"),
        ("Medium", "311 Governance", "Refresh official SLA taxonomy (cs9t-e3x8) for high-volume UNMAPPED DOT & HPD queues", "Citywide SLA coverage > 85% (from 76.9%)"),
        ("Medium", "Geo Planning", "Pilot proactive corridor inspections in recurring ZIPs 10002, 11101, 11222, 11214", "Lower requests/active day vs control ZIPs"),
        ("Medium", "Resource Planning", "Monthly Holt-Winters forecast refresh using 95% upper PI as cold-snap surge stress test", "Out-of-sample rolling WAPE < 7.0%"),
    ]
    tbl_shape = s10.shapes.add_table(len(rows_data), 4, Inches(0.6), Inches(1.55), Inches(12.1), Inches(4.8))
    tbl = tbl_shape.table
    col_widths = [Inches(1.1), Inches(2.0), Inches(5.7), Inches(3.3)]
    for idx, w in enumerate(col_widths):
        tbl.columns[idx].width = w

    for r_idx, row in enumerate(rows_data):
        for c_idx, val in enumerate(row):
            cell = tbl.cell(r_idx, c_idx)
            cell.text = val
            p = cell.text_frame.paragraphs[0]
            p.font.name = "Calibri"
            p.font.size = Pt(11 if r_idx > 0 else 11.5)
            p.alignment = PP_ALIGN.LEFT
            if r_idx == 0:
                cell.fill.solid()
                cell.fill.fore_color.rgb = NAVY
                p.font.bold = True
                p.font.color.rgb = WHITE
            else:
                cell.fill.solid()
                cell.fill.fore_color.rgb = WHITE if r_idx % 2 == 1 else BG_LIGHT
                p.font.bold = c_idx == 0
                p.font.color.rgb = CRIMSON if (c_idx == 0 and val == "High") else (AMBER if c_idx == 0 else INK_DARK)

    output_pptx.parent.mkdir(parents=True, exist_ok=True)
    prs.save(str(output_pptx))
    logger.info("Saved 10-slide executive deck to %s", output_pptx)
    return output_pptx


def main() -> None:
    settings = ProjectSettings.from_files()
    configure_logging(settings.log_level)
    json_path = settings.project_root / "dashboards" / "web" / "public" / "data" / "dashboard_data.json"
    bundle = json.loads(json_path.read_text(encoding="utf-8"))
    fig_dir = settings.resolve_path(settings.paths.outputs_dir) / "figures"
    out_pptx = settings.project_root / "reports" / "civic_watch_executive_deck.pptx"
    build_executive_deck(bundle=bundle, fig_dir=fig_dir, output_pptx=out_pptx)


if __name__ == "__main__":
    main()
