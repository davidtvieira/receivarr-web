# Contributing

Bug reports, ideas and code are welcome.

**How it works inside, and how to change it, is in [`AGENTS.md`](AGENTS.md).** It is written for people and for coding agents.

1. Start a branch from `dev`, and open the pull request against `dev`.
2. Run the tests of what you changed, such as `node --test test/signin.test.mjs`. GitHub runs all of them.
3. Update `AGENTS.md`, `README.md` and everything else the change affects. A change that leaves them out of date isn't finished.
4. Write commit messages as `type: short description`, such as `fix: …` or `feat: …`. The types are in `AGENTS.md`.

For a bug, open an issue with the version, your Dispatcharr version, and what you did, expected and saw. Remove logins and addresses first.
