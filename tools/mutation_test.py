#!/usr/bin/env python3
"""Mutation test: reintroduce each bug the audit fixed, and check that a probe fails.

For every fix, the original broken code is put back, the relevant probe is run, and
the run is expected to FAIL. The fix is then restored and the probe expected to PASS.
A fix that no probe can catch is a fix that can silently break again.

Usage:  python3 tools/mutation_test.py
"""
import json
import pathlib
import shutil
import subprocess
import sys
import tempfile

REPO = pathlib.Path(__file__).resolve().parent.parent

# Each entry: the code as it is NOW (fixed) and the code that used to be there (broken).
MUTATIONS = [
    dict(id="BCP-011", file="content/reports.js", probe="reports",
         fixed="if (!r.open && !r.canDownload && !r.asyncDownload) actions.append(el('span', 'muted', 'Not available yet'));",
         broken="if (!r.open && !dl) actions.append(el('span', 'muted', 'Not available yet'));",
         must_fail=["the report list renders"]),

    dict(id="BCP-002", file="content/reports.js", probe="reports",
         fixed="""          a.onclick = async (ev) => {
            ev.preventDefault();
            a.disabled = true;
            a.textContent = 'Preparing…';
            try {
              const url = await reportDownloadUrl(r);
              if (url) window.open(url, '_blank');
              else a.textContent = 'Failed';
            } finally { a.disabled = false; a.textContent = 'Download'; }
          };""",
         broken="          a.href = reportDownloadUrl(r);",
         must_fail=["clicking Download opens a real address, not a Promise"]),

    # BCP-014: classes.js was rewritten to open a subject window instead of a lesson
    # window, so the old instance-id mutation no longer applies. The classes probe
    # covers the new behaviour (groups list, classes listed, subject window opens).

    dict(id="BCP-001a", file="content/tasks.js", probe="fixes",
         fixed="""  const raw = taskYearId(t);
  if (raw == null || raw === '') return true;  // no academic group: show it (String(null) is "null", so test before coercing)
  return String(raw) === relevantAcademicGroupId;   // Compass may send the id as a number, the group's as a string""",
         broken="  return taskYearId(t) === relevantAcademicGroupId;",
         must_fail=["enabling Current year only hides tasks from other years"]),

    dict(id="BCP-001b", file="content/tasks.js", probe="fixes",
         fixed="""  const raw = taskYearId(t);
  if (raw == null || raw === '') return true;  // no academic group: show it (String(null) is "null", so test before coercing)
  return String(raw) === relevantAcademicGroupId;   // Compass may send the id as a number, the group's as a string""",
         broken="""  const tid = String(taskYearId(t));
  if (!tid) return true;
  return tid === relevantAcademicGroupId;""",
         must_fail=["a task with no academic group stays visible with the year filter on"]),

    dict(id="BCP-003", file="content/news.js", probe="fixes",
         fixed="showMore.onclick = e => { e.stopPropagation(); animateHeight(body, toggleBody); };",
         broken="showMore.onclick = toggleBody;",
         must_fail=['clicking "Show more" animates the height instead of jumping']),

    dict(id="BCP-005", file="content/timetable.css", probe="fixes",
         fixed=".news-columns { display: grid;   grid-template-columns: minmax(0, var(--news-split, 50%)) minmax(0, 1fr); gap: var(--gap); align-items: start; }",
         broken=""".news-columns { display: grid;   grid-template-columns: minmax(0, var(--news-split, 50%)) minmax(0, 1fr); gap: var(--gap); align-items: start; }
.news-columns { grid-template-columns: minmax(740px, 1fr) 330px; }""",
         must_fail=["no .news-columns rule pins a 740px minimum"]),

    dict(id="BCP-006", file="content/timetable.css", probe="fixes",
         fixed=".doc-tree .res-folder { background: var(--bg);",
         broken=".doc-tree .res-folder { background: var(--surf);",
         must_fail=["docs folder rows stay opaque when the panels are see-through"]),

    dict(id="BCP-006b", file="content/timetable.css", probe="fixes",
         fixed=".doc-tree .res-folder:has(.res-head.active) { border-color: var(--line); background: var(--card); }",
         broken=".doc-tree .res-folder:has(.res-head.active) { border-color: var(--line); background: var(--surf); }",
         must_fail=["docs folder rows stay opaque when the panels are see-through"]),

    dict(id="BCP-008", file="content/timetable.css", probe="fixes",
         fixed=".feed-actions .btn-label { font-size: calc(12px * var(--fs, 14) / 14); color: var(--text); }",
         broken="/* .btn-label had no rule at all */",
         must_fail=["news action-button labels have an explicit style"]),

    # The docs page fills the page width because .page is a column flex container
    # and its children stretch across it. Mutate that, not .page-body's flex: 1
    # (which controls the height in a column, not the width).
    dict(id="BCP-009", file="content/timetable.css", probe="fixes",
         fixed="  display: flex; flex-direction: column;      /* so a page can fill the viewport exactly (the calendar does) */",
         broken="  display: flex; flex-direction: column; align-items: flex-start;",
         must_fail=["docs content fills the page width"]),

    dict(id="BCP-013", file="content/timetable.css", probe="chronicle",
         fixed="position: absolute; right: calc(100% + 8px); top: 13px;",
         broken="position: absolute; left: -17px; top: 13px;",
         must_fail=["each entry has its dot on the rail"]),

    # The demo posts used the wrong field names, so in demo mode the news body was
    # empty and the author and date were missing.
    dict(id="BCP-015", file="content/demo.js", probe="demo-mode", flags=["--demo-mode"],
         fixed="itemContent: `<p>${lorem(3)}</p>`, createdTimestamp: today.toISOString(), createdUserName: 'Mrs Patel',",
         broken="body: `<p>${lorem(3)}</p>`, published: today.toISOString(), author: { displayName: 'Mrs Patel' },",
         must_fail=["the demo news posts have a body",
                    "the demo news posts show an author and a date"]),
]


def run_probe(probe, flags=()):
    """Run one probe and return (ok, {check name: passed}, error)."""
    proc = subprocess.run([sys.executable, "tools/firefox_probe.py", "--probe", probe, *flags],
                          cwd=REPO, capture_output=True, text=True, timeout=900)
    report_path = REPO / "tools/out/report.json"
    if not report_path.exists():
        return None, {}, f"no report written; stderr={proc.stderr[-300:]}"
    data = json.loads(report_path.read_text())
    if data.get("fatal"):
        return None, {}, f"fatal: {data['fatal']}"
    entry = (data.get("probes") or {}).get(probe)
    if entry is None:
        return None, {}, f"probe {probe!r} missing from the report"
    result = entry.get("result") or {}
    checks = {c["name"]: bool(c.get("pass")) for c in (result.get("checks") or [])}
    return result.get("ok"), checks, result.get("error")


def main():
    only = sys.argv[1] if len(sys.argv) > 1 and not sys.argv[1].startswith("-") else None
    mutations = [m for m in MUTATIONS if not only or m["id"] == only]
    probes_needed = sorted({m["probe"] for m in mutations})
    print("=== baseline: every probe must pass before anything is broken ===")
    baseline = {}
    for probe in probes_needed:
        ok, checks, err = run_probe(probe, next((m.get("flags", ()) for m in mutations if m["probe"] == probe), ()))
        baseline[probe] = ok
        print(f"  {probe:10s} ok={ok} {'' if ok else 'FAILING: ' + str([c for c in checks if not checks[c]])}")
        if not ok:
            print(f"    error: {err}")
    if not all(baseline.values()):
        print("baseline is not green — the mutation test cannot run")
        return 1

    print("\n=== each bug put back: the probe must fail ===")
    outcomes = []
    for m in mutations:
        path = REPO / m["file"]
        original = path.read_text()
        if m["fixed"] not in original:
            print(f"  !! {m['id']}: the fixed code is not in {m['file']} — SKIPPED")
            outcomes.append((m["id"], m["probe"], "SKIPPED"))
            continue
        backup = tempfile.NamedTemporaryFile(delete=False, mode="w")
        backup.write(original)
        backup.close()
        try:
            path.write_text(original.replace(m["fixed"], m["broken"], 1))
            ok, checks, err = run_probe(m["probe"], m.get("flags", ()))
            failed = [n for n in checks if not checks[n]]
            # A probe catches the regression if it reports a failure, or if it blows up
            # (a check that never ran because the page fell over is a caught bug too).
            caught = [n for n in m["must_fail"] if checks.get(n) is False]
            still_passing = [n for n in m["must_fail"] if checks.get(n) is True]
            if caught and not still_passing:
                verdict = "caught"
            elif ok is False and not still_passing:
                verdict = "caught (probe errored)"
            else:
                verdict = "NOT CAUGHT"
            print(f"  {verdict:12s} {m['id']:9s} probe={m['probe']:9s} failing={failed[:3]}")
            if err:
                print(f"               error: {str(err)[:160]}")
            outcomes.append((m["id"], m["probe"], verdict))
        finally:
            shutil.copyfile(backup.name, path)
            pathlib.Path(backup.name).unlink(missing_ok=True)

    print("\n=== restored: the probes must pass again ===")
    for probe in probes_needed:
        ok, checks, err = run_probe(probe, next((m.get("flags", ()) for m in mutations if m["probe"] == probe), ()))
        print(f"  {probe:10s} ok={ok} {'' if ok else 'FAILING: ' + str([c for c in checks if not checks[c]])}")
        if not ok:
            outcomes.append((probe, probe, "NOT RESTORED"))

    print("\n=== summary ===")
    for mid, probe, verdict in outcomes:
        print(f"  {mid:9s} {probe:10s} {verdict}")
    bad = [o for o in outcomes if o[2] != "caught"]
    print(f"\n{len(outcomes) - len(bad)}/{len(outcomes)} mutations were caught by a probe")
    return 1 if bad else 0


if __name__ == "__main__":
    sys.exit(main())
