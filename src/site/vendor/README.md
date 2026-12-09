# Shared design-system package

`corridora-design-system-0.1.0.tgz` is the existing MIT-licensed
`@corridora/design-system` build from
[`corridora/design-system` at `66b4076`](https://github.com/corridora/design-system/commit/66b40769cc27fd8fa63d97c952b09c1b8704f345).
It includes the package's license and third-party notices. The archive is
unchanged from the candidate previously pinned by Freebin's lockfiles.

The package has not been published to public npm. Both the site and extension
install this archive directly so a fresh checkout needs neither a sibling
repository nor a preloaded npm cache. It lives here so the site's Docker build
context also includes it. Waterfall and the remaining dependencies come from npm.

The package's SHA-512 integrity is recorded in both consumer lockfiles. When
updating it, build and pack the reviewed design-system source, preserve its
license and notices, and update both manifests and lockfiles together. Verify
both consumers with `npm ci` using an empty cache, then run their checks and
builds. Once a public design-system release is available, replace both file
dependencies with its published version and regenerate both lockfiles.
