# Callista for Antigravity

A five-command workflow for building apps: interview, set up, build test-first with an independent review, polish and deploy.

## Install

```sh
agy plugin install https://github.com/Jay-Ahuja/callista/plugins/antigravity
```

## Start an app

Open Antigravity in a new, empty folder and type:

```
/bootstrap-project a reading list where I add books and mark them read
```

It first adds the files Callista keeps in each app: AGENTS.md, the testing, frontend and backend rules, and the project docs. It never changes a file that's already there. In a project without them, the other skills stand down.

## Good to know

**Not tested in Antigravity yet:** this plugin follows its documentation. git-guard runs in every project while the plugin is on. It blocks force-pushes and commands that print `.env` files, and asks before a push, a merge or a production deploy.

Updating the plugin updates the skills. It doesn't update the files in your apps.

An app made from the Callista template already has its own copy of the skills. Don't use the plugin there.

The full guide: https://github.com/Jay-Ahuja/callista/blob/main/docs/GUIDE.md. This folder is built from the files in https://github.com/Jay-Ahuja/callista, so send changes there.
