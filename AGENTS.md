# Working on LiveWeave

Read [llm.md](llm.md) for the source map and [CONTRIBUTING.md](CONTRIBUTING.md) for reproduction steps. Use the repository state at the requested revision.

- Keep changes scoped. Preserve saved node IDs, ports, widget bindings and external plugin compatibility. Add a migration and regression test when a stored shape changes.
- Use synthetic inputs, isolated DATA_DIR and LOG_DIR, and mock outputs. Do not operate real accounts or devices during routine tests. Keep private state out of commits.
- Follow the existing plugin layout. Frontend descriptors must not contain credentials. Preserve cancellation and simulation boundaries.
- Document only reachable behavior. Keep Chinese and English documentation paired. Generated app bundles, documentation output, logs and databases are local artifacts.
- Run the applicable checks in CONTRIBUTING.md and report exactly what was exercised.
