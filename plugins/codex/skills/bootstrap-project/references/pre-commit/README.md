# Reference: formatter + pre-commit check

Verified in a bootstrapped project. `$callista:bootstrap-project` copies these:

| File                                  | Goes to                             |
| ------------------------------------- | ----------------------------------- |
| `pre-commit`                          | `.githooks/pre-commit` (executable) |
| `.prettierrc.json`, `.prettierignore` | repo root                           |

package.json additions (Prettier is the only new dependency; no Husky needed):

```json
"scripts": {
  "prepare": "git config core.hooksPath .githooks || true",
  "format": "prettier --write .",
  "format:check": "prettier --check .",
  "check": "npm run format:check && npm run lint && npm run typecheck && npm test"
}
```

Then run `npm install -D prettier` and `npm run format` once, and commit.

The hook checks the formatting of staged content (not the working copy, which can differ), then lint and types: a few seconds per commit. Tests stay in `$callista:build` and CI. The git-guard hook stops the agent from using `--no-verify`.
