---
name: interview
description: Plan before building — grill the user about an app, feature or change until every decision is made, then write a detailed spec with tracer-bullet milestones. Writes no code. Use when a request is large or vague, such as a new flow, a data model change, several features at once, or decisions only the user can make.
---

**If `docs/progress.md` doesn't exist, this project isn't set up for Callista.** If the user typed this skill's name, run `node "<skill>/../bootstrap-project/scripts/setup.mjs" --app .` first; it adds Callista's files and changes none of theirs. Otherwise don't follow this skill, and carry on with their request the way you would without it.

Below, `<skill>` is the folder this SKILL.md is in. Write out its full path in commands.

Interview about: (the text typed after this skill's name, or the request you started it for)

1. Pick the spec file:
   - for a new idea, `docs/specs/<NN>-<slug>.md`, where NN is the next number
   - if a spec path was given, that file (you're revising it)
2. Use the **`callista:grilling`** skill in **`full`** mode (or `quick` if the arguments say so) to interview the user and write that spec, through to approval.
3. **Hand off.** Recommend a fresh session (`/clear` in Claude Code), since a clean context builds better than the long interview context, then "continue" or the next command:
   - **App not set up yet** (AGENTS.md's Commands section is still a TODO): `$callista:bootstrap-project`, which only the user can start. It finds the approved spec, skips its own quick interview, and plans its first milestone from the spec.
   - **Otherwise:** `$callista:build <spec path> milestone 1`.
   - If the milestones split into independent parts (`‖`), mention that `$callista:parallel-plan <spec path>` fits.

**Never start implementing in this skill,** even if the user asks mid-interview. Finish or park the open questions first, then hand off.
