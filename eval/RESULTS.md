# Skill evaluation results

## 2026-12-13

Command: `bun run eval:skill`. Pro did not run: flash matched every case.
The runner caches this result by the skill and case checksums in `last-run.json`.

An earlier run against the same files had flash read `SKILL.md` for `unrelated`;
pro corrected it. The no-trigger case is therefore not a stable margin on flash
alone, and the table records the latest run.

| Case              | Expect     | Flash      | Pro | Verdict |
| ----------------- | ---------- | ---------- | --- | ------- |
| service-and-layer | trigger    | trigger    | -   | pass    |
| oxlint-finding    | trigger    | trigger    | -   | pass    |
| wiring            | trigger    | trigger    | -   | pass    |
| unrelated         | no-trigger | no-trigger | -   | pass    |

A "trigger" means the session read `SKILL.md`; "no-trigger" means it did not.
One run per case, so this shows the skill is discoverable from its description;
it does not measure a trigger rate.
