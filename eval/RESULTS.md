# Skill evaluation results

## 2026-12-15

Command: `bun run eval:skill`. Pro did not run: flash matched every case.
The runner caches this result by the skill and case checksums in `last-run.json`.

An earlier run with the previous skill description triggered the `unrelated`
case on both flash and pro. The description now explicitly excludes unrelated
CSS or styling-only edits. The no-trigger case remains the least stable margin,
and the table records the latest run.

| Case              | Expect     | Flash      | Pro | Verdict |
| ----------------- | ---------- | ---------- | --- | ------- |
| service-and-layer | trigger    | trigger    | -   | pass    |
| oxlint-finding    | trigger    | trigger    | -   | pass    |
| wiring            | trigger    | trigger    | -   | pass    |
| unrelated         | no-trigger | no-trigger | -   | pass    |

A "trigger" means the session read `SKILL.md`; "no-trigger" means it did not.
One run per case, so this shows the skill is discoverable from its description;
it does not measure a trigger rate.
