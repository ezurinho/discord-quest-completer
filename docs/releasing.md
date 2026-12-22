# How to publish a release

A GitHub release shows one author. The author is the account that creates the
release. A workflow uses the repository token, so its release says
`github-actions[bot]`. A release made with Edward's token says `ezurinho`.

The workflows in this repo do not create the release. They attach the script,
the launcher and `SHA256SUMS.txt` to an existing release. They use
`${{ github.token }}`, so they cannot change the author.

## Publish as ezurinho

1. Log in the GitHub CLI as Edward. Use a token with the `repo` scope and
   permission to write repository contents. Do not put the token in a file in
   this repo.
2. Check the account and the scope.

```sh
gh auth status
```

3. Push the release commit and the tag.

```sh
git push origin master
git tag vX.Y.Z
git push origin vX.Y.Z
```

4. Create the release with the user token. Run this command while
   `GH_TOKEN` is unset, or set it to Edward's token. The CLI then sends the
   request as that account.

```sh
gh release create vX.Y.Z \
  --title "Discord Quest Completer X.Y.Z" \
  --notes-file CHANGELOG.md \
  --target "$(git rev-parse HEAD)"
```

5. Check the author.

```sh
gh release view vX.Y.Z --json author --jq .author.login
```

The result must be `ezurinho`.

6. Attach the launcher with the workflow, or upload it by hand.

```sh
gh workflow run launcher.yml
```

That workflow uses `github.token`. It adds assets only. The release author
stays `ezurinho`.

## Auto-update checks

The release workflow checks that the tag matches `package.json`, runs
`npm run check` and `go test ./...`, builds the launcher, and uploads the
script, the userscript, the launcher and `SHA256SUMS.txt`. After the upload
it checks that all four assets are on the release.

The launcher and the panel read the `digest` field of the release asset from
the GitHub release API. That digest is the SHA-256 of the uploaded asset.
A release without the digest cannot be applied by the launcher or the panel.
The userscript metadata points `@updateURL` and `@downloadURL` at
`releases/latest/download/discord-quest-completer.user.js`, so Tampermonkey
updates the script from the latest release asset.

## Why other repos show a bot

A workflow with `permissions: contents: write` creates a release with
`GITHUB_TOKEN`. GitHub records that token as `github-actions[bot]`. This is not
a different GitHub account, and it has no separate login. To show `ezurinho`,
the release must be created by the CLI with Edward's token. Do not put that
token in a workflow, a repository secret, or a commit.

## Release ownership

Only `ezurinho` creates a release. Run this step from a local shell with the
owner token. A workflow may build files and attach them to a release that
already exists. A workflow must not create a release with `GITHUB_TOKEN`,
because that author is `github-actions[bot]`.

```bash
gh release create vX.Y.Z --verify-tag --title "PRODUCT X.Y.Z" \
  --notes-file RELEASE_NOTES.txt
```

Then upload the checked assets with `gh release upload`. Verify the author and
every file before you announce the release.
