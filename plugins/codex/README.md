# Callista for Codex

A five-command workflow for building apps: interview, set up, build test-first with an independent review, polish and deploy.

## Install

```sh
codex plugin marketplace add Jay-Ahuja/callista
codex plugin add callista@callista
```

## Start an app

Open Codex in a new, empty folder and type:

```
$callista:bootstrap-project a reading list where I add books and mark them read
```

It first adds the files Callista keeps in each app: AGENTS.md, the testing, frontend and backend rules, and the project docs. It never changes a file that's already there. In a project without them, the other skills stand down.

## Good to know

**This plugin has only the skills, so installing it protects nothing.** Setup adds git-guard, its approval rules and the reviewer to each app. They work once you trust the folder and approve the hook with `/hooks`.

Updating the plugin updates the skills. It doesn't update the files in your apps.

An app made from the Callista template already has its own copy of the skills. Don't use the plugin there.

The full guide: https://github.com/Jay-Ahuja/callista/blob/main/docs/GUIDE.md. This folder is built from the files in https://github.com/Jay-Ahuja/callista, so send changes there.
