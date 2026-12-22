# Security policy

## No token is stored or sent

The script uses the session the Discord desktop app already holds. It never reads, stores, logs or sends a user token, and it never asks for a bot token: Discord does not credit Quests from a bot account. The panel log and the journal hold quest names, counters and timestamps only.

## Updates

The launcher and the panel check the latest GitHub release. They download
the release asset and check its SHA-256 digest from the GitHub release API.
A missing digest, a mismatch or a script version that does not match the
release tag stops the update. The panel copies the verified script to the
clipboard and never runs downloaded code. The launcher keeps the old exe and
rolls back when the new exe fails to start. Tampermonkey updates the
userscript from the release asset URL in `@updateURL` and `@downloadURL`.

## Supported versions

Only the latest release gets fixes. Older releases are snapshots with no support.

## Reporting a vulnerability

Use the **Report a vulnerability** button under the repository's Security tab.
That opens a private advisory; do not file a public issue for a security
problem.

Include the version from the panel header, the Discord client version, the
steps that reproduce the problem and the expected result. Remove tokens, quest
payloads and account data before posting.

The paste-in script and the launcher talk only to Discord and GitHub. A report
that shows either one reading a file or reaching a host it was not asked to
touch is the most useful kind.

This project has no bug bounty.
