# Technical Decision Log - DA03

Record of key architectural, engineering, and analytical decisions made during the implementation of DA03.

| ID | Date | Decision | Rationale | Trade-offs / Limitations |
| --- | --- | --- | --- | --- |
| DEC-001 | 2026-12-25 | Use local-first DuckDB + partitioned Parquet storage | Eliminates cloud infrastructure overhead while providing fast columnar analytical SQL performance on millions of rows. | Single-node local compute; large extractions require careful date partitioning and memory discipline. |
| DEC-002 | 2026-12-25 | Separate API source field names from business naming convention in `config/data_sources.yaml` | NYC Open Data renamed UI columns in Dec 2025 (`Complaint Type` -> `Problem`, `Descriptor` -> `Problem Detail`) while backend API fields kept legacy names. | Requires maintaining an explicit mapping table when source schemas evolve. |
| DEC-003 | 2026-12-25 | Treat open requests as right-censored observations and reconstruct historical backlog from timestamps | Filtering only current `status` distorts historical backlog and dropping open requests biases time-to-close downward. | Relies on accuracy of `created_date` and `closed_date` lifecycle timestamps in the source dataset. |
| DEC-004 | 2026-12-25 | Label unmatched SLA records explicitly as `UNMAPPED` and separate official SLA from analytical targets | Official SLA dataset (`cs9t-e3x8`) was last updated March 2024 and may not cover all active problem/agency combinations. | SLA compliance applies only to the mapped subset; SLA coverage must always be reported alongside compliance. |
| DEC-005 | 2026-12-25 | Maintain dual SQL (`sql/`) + Jupyter Notebook (`notebooks/`) analytical workflow | SQL guarantees reproducible, version-controlled marts while notebooks (Bahasa Indonesia markdown + English technical terms) make analytical reasoning transparent and easy to review. | Requires keeping notebook queries synchronized with canonical SQL marts. |
| DEC-006 | 2026-12-25 | Exclude secrets, local datasets, DuckDB files, AI configs, and internal/audit docs in `.gitignore` | Keeps the public portfolio repository clean, secure, and lightweight. | Contributors must run `scripts/setup.py` and ingestion scripts locally to reproduce data artifacts. |
