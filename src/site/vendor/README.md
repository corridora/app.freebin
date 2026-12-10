# Shared presentation packages

The site installs `@corridora/design-system@1.0.1` from npm for shared system
typography and marketing components. It retains the Waterfall archive below.
The VS Code extension continues to install these reviewed archives directly:

- `corridora-design-system-0.1.1-rc.0.tgz` contains
  `@corridora/design-system@0.1.1-rc.0` under the MIT license. Its component source
  was built from [design-system `b0d4ae7`](https://github.com/corridora/design-system/commit/b0d4ae78710dc98d73d73bc526e991818d644f0f)
  on `changeset-release/main`.
- `corridora-waterfall-0.1.3.tgz` contains `@corridora/waterfall@0.1.3` under
  Apache-2.0, built from [CBT `e9fbbc6`](https://github.com/corridora/app.cross-browser-test/commit/e9fbbc65e17ca3369fba12f6a51fedb120cef7aa).

Both archives include their license and third-party notices. Their SHA-256
checksums are:

- Design system: `e4a642fac3b866370b398af695762de5994ba31eff025068d446bd0665ace6de`
- Waterfall: `4c4e051bd0a054416a47330a24780aa982312e239a009fc5f144b5764f919843`

The extension explicitly pins both archives. The direct Waterfall file dependency
satisfies the design system's versioned dependency before the npm release is
published. A fresh checkout needs neither a sibling repository nor a preloaded
npm cache. Keeping both archives here also includes them in the site's Docker
build context. Other dependencies come from npm.

SHA-512 integrity is recorded in both consumer lockfiles. To update these
packages, build and pack the reviewed source, preserve licenses and notices,
and update both manifests, both lockfiles, this provenance, and the archives
together. Verify both consumers with `npm ci` using an empty cache, then run
their checks and builds. Once the corresponding immutable npm versions are
available, the file dependencies may be replaced with those published versions.
