---
name: template-sync
description: Pull the latest template improvements (skills, rules, hooks, guide, reference harness) into this app, keeping the app's own customisations. Shows what changed and why, applies safe updates, and merges the rest with you.
---

<!-- Generated from .claude/skills/template-sync/SKILL.md by scripts/agent-files.mjs. Edit that file, not this one. -->

**Only the user starts this skill.** If they didn't type its name, stop here and reply with the command to type.

Sync to: (the text typed after this skill's name, or the request you started it for)

This app was created from the template at some version. "Use this template" copies files once and keeps no link, so improvements made later never reach older apps unless they're pulled in. This skill does that pulling, safely.

## 1. Find the versions

- Read the `Template: <repo URL> vX.Y.Z` line at the top of AGENTS.md (CLAUDE.md in apps from before v4).
  - If it's missing, ask the user for the template's URL and which version the app started from.
  - If they don't know, run the dry run below with `--from v0.0.0`: it stops and names the release closest to this app's files. Offer that one.
- Clone the template at full depth (sync needs its history) into a new temp folder: run `mktemp -d`, then `git clone <url> <that folder>/template`. Below, `<clone>` is that path; write it out in full each time, since shell variables don't carry over between commands.
- The target version is the argument, or the newest `v*` tag.
- Read the CHANGELOG entries between the two versions (in the template clone; apps don't carry it). They explain **why** each change exists.

## 2. Dry run

```sh
node <clone>/scripts/template-sync.mjs --app . --template <clone> --from <app version> --to <target>
```

Always run the clone's script, not this app's copy: the app's is as old as the app, bugs included.

If the app's version was never tagged ("Use this template" copies main, which can be between releases), the script compares with the template commit the app most likely came from, and says which. Pass that on to the user.

The report sorts every template-managed file (listed in the template's `template.json`) into four groups:

- **safe:** you never changed it, so it can be updated, added or deleted as-is
- **need a decision:** both you and the template changed it
- **merge into your copy:** files that are always partly yours (AGENTS.md, CLAUDE.md, settings.json, frontend and backend rules, guardrails, .gitignore)
- **already up to date**

## 3. Show the plan, then ask

Before changing anything, give the user one summary:

- the CHANGELOG highlights between the two versions, in plain words
- the counts per group
- for each file that needs a decision: what the user changed, what the template changed, and your recommendation

Ask before applying.

## 4. Apply

1. Run the script again with `--apply`. It writes only the safe changes, and puts review material in `.template-sync/`.
2. **Files that need a decision:**
   - Start from the 3-way draft in `.template-sync/<file>.merged`.
   - Resolve each conflict marker, keeping the user's intent and the template's fix.
   - When the two genuinely can't both be kept, ask.
3. **Files to merge into your copy:**
   - If the report says "move your CLAUDE.md here first" (upgrades from before v4): `git mv CLAUDE.md AGENTS.md`, then make CLAUDE.md the template's one-line import. Keep any line that only concerns Claude Code in CLAUDE.md, below the import.
   - Read `.template-sync/<file>.upstream.diff` and apply its _intent_ to the app's own version.
   - Never paste the template's file over the app's. AGENTS.md keeps its Commands. `settings.json` keeps the app's `allow` entries, and gains the template's new `ask`, `deny` and `hooks` entries. The rules files keep the app's path globs.
4. Follow any upgrade steps the CHANGELOG calls out, for example "copy `tsconfig.build.json` from the reference harness".
5. Run `node scripts/agent-files.mjs`: it rewrites the copies of the skills and subagents that Codex and Antigravity read. If it reports a file in the way, that one is the user's; ask.
6. Update the AGENTS.md line to `Template: <url> <target>`, then delete `.template-sync/` and the temp folder.

## 5. Verify and commit

- Run every check, the build and the e2e tests (`--repeat-each=2`). A sync that breaks the app gets fixed or reverted before committing.
- Commit with the message `chore: sync template <from> → <to>`, and list in it what was merged by hand.
- Report:
  - what changed for the user (new commands, new rules)
  - anything left to do by hand
  - the check results

Never push.
