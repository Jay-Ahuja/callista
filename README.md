<h1 align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/banner-dark.svg">
    <img alt="Callista" src=".github/assets/banner-light.svg">
  </picture>
</h1>

<p align="center">A workflow for building apps with Claude Code, Codex and Antigravity.</p>

<p align="center">
  <a href="https://github.com/Jay-Ahuja/callista/actions/workflows/template-ci.yml"><img alt="Template CI" src="https://github.com/Jay-Ahuja/callista/actions/workflows/template-ci.yml/badge.svg"></a>
  <a href="https://github.com/Jay-Ahuja/callista/actions/workflows/harness-smoke.yml"><img alt="Harness smoke (latest Next.js)" src="https://github.com/Jay-Ahuja/callista/actions/workflows/harness-smoke.yml/badge.svg"></a>
  <a href="https://github.com/Jay-Ahuja/callista/releases"><img alt="Release" src="https://img.shields.io/github/v/release/Jay-Ahuja/callista"></a>
  <a href="LICENSE"><img alt="License: MIT" src="https://img.shields.io/badge/license-MIT-blue.svg"></a>
</p>

<p align="center">
  <a href="#quickstart">Quickstart</a> ·
  <a href="#how-it-works">How it works</a> ·
  <a href="#every-command">Commands</a> ·
  <a href="docs/GUIDE.md">Full guide</a> ·
  <a href="https://github.com/Jay-Ahuja/hanzi-writer">Example app</a>
</p>

## Quickstart

You need Git, Node.js 22 or newer, the [GitHub CLI](https://cli.github.com), and one of the three agents.

> [!IMPORTANT]
> **Using Codex?** When you first open the folder, trust it, then type `/hooks` and approve the git-guard hook. Until you do both, none of the protections are on. [How to check it worked](docs/GUIDE.md#codex-do-this-once-per-project).

1. Click **Use this template** at the top of this page, name your repository and clone it.
2. Open the folder in your agent and describe your app in a sentence:

   | Agent       | Start it     | Then type                                                                |
   | ----------- | ------------ | ------------------------------------------------------------------------ |
   | Claude Code | run `claude` | `/bootstrap-project a reading list where I add books and mark them read` |
   | Codex       | run `codex`  | `$bootstrap-project a reading list where I add books and mark them read` |
   | Antigravity | run `agy`    | `/bootstrap-project a reading list where I add books and mark them read` |

3. Answer a few questions and approve the plan. You get a running app with tests, sample data and CI.
4. Build the first piece: `/build docs/specs/01-my-app-v1.md milestone 1`

The rest of this page writes commands with a `/`. In Codex, type `$` instead.

Planning more than one app? Fork this repository instead of using the template button, because a fork keeps the version tags that upgrades use. The guide covers [setting up your own copy](docs/GUIDE.md#one-time-setup).

## See it work

This happened while building [Hanzi Writer](https://github.com/Jay-Ahuja/hanzi-writer), an app for practising Chinese characters. It's condensed from the commit history.

```text
You       /build docs/specs/01-handwriting-srs.md milestone 5

Agent     Custom decks: paste your words, look them up, save the deck.
          ✓ Committed b7a6c57

Reviewer  If you change the words after looking them up, Save still works.
          It saves words that are no longer on screen.

Agent     ✓ Save now waits until the new words are looked up
          ✓ A browser test covers it
          ✓ Committed 9cf5ac9
```

You can read both commits: [the feature](https://github.com/Jay-Ahuja/hanzi-writer/commit/b7a6c57) and [the fixes](https://github.com/Jay-Ahuja/hanzi-writer/commit/9cf5ac9). The mistake is now [a rule here](.claude/rules/frontend.md), so new apps start with it.

## Where to start

| You want to               | Type                 | You end up with                                |
| ------------------------- | -------------------- | ---------------------------------------------- |
| Start a small app         | `/bootstrap-project` | A running app with tests and sample data       |
| Start an app that matters | `/interview`         | An approved spec to set the app up from        |
| Add a feature             | `/build`             | The feature, tested, reviewed and committed    |
| Fix a bug                 | `/debug`             | The cause, a test that catches it, and the fix |
| Show it to someone        | `/polish`            | Every screen checked, with rough edges fixed   |
| Go live                   | `/deploy`            | A live URL that has passed its own tests       |

## How it works

Each step is one command, and each has to pass something before the next one starts.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/steps-dark.svg">
    <img alt="The five steps: interview, bootstrap, build, polish and deploy, with what each gives you and what must be true before moving on" src=".github/assets/steps-light.svg">
  </picture>
</p>

<details>
<summary><b>What does a spec look like?</b></summary>

It's a Markdown file in your repository. These lines are from [Hanzi Writer's spec](https://github.com/Jay-Ahuja/hanzi-writer/blob/main/docs/specs/01-handwriting-srs.md):

```markdown
## Non-goals / later

- Accounts, cloud sync, merging progress between devices.
- Audio pronunciation.

## Acceptance criteria

- [x] AC15: A word already in another deck is linked, not duplicated, and keeps its progress. [unit]
- [x] AC16: Deleting a custom deck removes only cards not in any other deck, with their logs; HSK decks cannot be deleted. [unit]

## Decision log

| #   | Question             | Decision                                                           |
| --- | -------------------- | ------------------------------------------------------------------ |
| 1   | Who is it for in v1? | Just me (single learner, no accounts)                              |
| 7   | Grade for scheduler  | Auto-graded from mistakes/hints, learner can override with one tap |
```

</details>

### Inside one `/build`

The test comes first and has to fail. When the code is done, a second agent that didn't write it reviews the change and runs the browser tests itself.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/build-dark.svg">
    <img alt="Inside one build: plan, then red, green and tidy up for each behaviour, then test the guards, browser tests, second agent, fix and commit" src=".github/assets/build-light.svg">
  </picture>
</p>

### What stops a dangerous command

A hook reads each command the way a shell would, so a force-push hidden inside another command is still blocked.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/guard-dark.svg">
    <img alt="git-guard lets a commit run, asks before a push, and blocks a hidden force-push" src=".github/assets/guard-light.svg">
  </picture>
</p>

It's a guardrail, not a sandbox: it can't see inside scripts or variables. In Codex it's off until you [approve it](docs/GUIDE.md#codex-do-this-once-per-project). [What is enforced](docs/guardrails.md) lists what it blocks, what it asks about and what it misses.

### Why it gets better with each app

`/retro` turns a mistake in one app into a rule in the template. `/template-sync` brings that rule to your other apps. This is the mistake from the example above:

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset=".github/assets/learn-dark.svg">
    <img alt="A mistake in one app becomes a rule in the template through retro, then reaches your other apps through template-sync" src=".github/assets/learn-light.svg">
  </picture>
</p>

Your own changes are kept. Files you never touched update by themselves, and when you and the template both changed a file, you get a draft to merge.

## Every command

|                     | Command                | What it does                                                                  |
| ------------------- | ---------------------- | ----------------------------------------------------------------------------- |
| **Plan**            | `/interview`           | Asks questions until every decision is made, then writes a spec. No code      |
|                     | `/bootstrap-project`   | Sets up a new app, then checks that every command works from a fresh clone    |
| **Build**           | `/build`               | Builds one feature or milestone test-first, has it reviewed and commits it    |
|                     | `/debug`               | Reproduces a bug, finds the cause and fixes it                                |
|                     | `/polish`              | Checks every screen on phone and desktop, in light and dark                   |
|                     | `/deploy`              | Prepares the app, walks you through the account setup and tests the live site |
| **Keep it healthy** | `/handoff`             | Saves where things stand and the next step, for your next session             |
|                     | `/retro`               | Turns what went wrong into fixes to the rules, skills and tests               |
|                     | `/architecture-review` | Finds the 3 to 5 structural changes most worth making                         |
|                     | `/template-sync`       | Brings template updates into an app                                           |
|                     | `/explain-code`        | Walks you through how a piece of code works                                   |
| **Split the work**  | `/parallel-plan`       | Splits a big feature into 2 or 3 separate tasks                               |
|                     | `/implement-task`      | Builds one of those tasks in its own copy of the repository                   |
|                     | `/review-integrate`    | Reviews each finished task and merges them one at a time                      |

The [full guide](docs/GUIDE.md) covers each one, plus one-time setup and troubleshooting.

## Is it right for you?

It's made for one developer starting a new app. Two setups are tested every week, both with TypeScript, Vitest and Playwright: Next.js with SQLite, and Vite with the data in the browser. Other stacks get the same commands and rules, but nobody tests their setup here.

How far each agent has been tested:

| Agent       | Tested                                                                                                                      |
| ----------- | --------------------------------------------------------------------------------------------------------------------------- |
| Claude Code | Used to build real apps, including Hanzi Writer. Passed all six [behaviour tests](docs/GUIDE.md#what-each-agent-really-did) |
| Codex       | Passed all six [behaviour tests](docs/GUIDE.md#what-each-agent-really-did). No app has been built start to finish           |
| Antigravity | Not tested. It's set up from Antigravity's documentation                                                                    |

The guide compares [what each one enforces](docs/GUIDE.md#choosing-your-agent-claude-code-codex-or-antigravity).

| If you                                     | Look at                                                                                              |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------- |
| Already have a codebase to work in         | [OpenSpec](https://github.com/Fission-AI/OpenSpec), which is built for existing projects             |
| Use a different agent                      | [Superpowers](https://github.com/obra/superpowers) or [Spec Kit](https://github.com/github/spec-kit) |
| Want a few skills to add to your own setup | [Matt Pocock's skills](https://github.com/mattpocock/skills), which shaped this one                  |

## How it's tested

- Rules come from problems found while building real apps. The [changelog](CHANGELOG.md) says which problem led to each one.
- Every change to this repository runs tests on the command hook, the sync script, the skills and the files made for each agent.
- Once a week, the test setup runs against a new app on the latest Next.js, so a breaking release shows up here first.

## Contributing

Issues and pull requests are welcome, especially ones that come from a real `/retro`. Start with [CONTRIBUTING.md](CONTRIBUTING.md). For a security problem in the guardrails, see [SECURITY.md](SECURITY.md). Releases are covered in [MAINTAINING.md](MAINTAINING.md).

## Credits

The planning and feedback ideas draw on [Matt Pocock's skills](https://github.com/mattpocock/skills) (MIT) and on Thariq Shihipar's interview-then-spec workflow for Claude Code. Everything here was written from scratch, and changed by what broke in real use.

## License

[MIT](LICENSE)
