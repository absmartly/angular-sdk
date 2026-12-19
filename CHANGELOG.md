# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [1.0.1] - 2026-12-19

This is the first published release of `@absmartly/angular-sdk`.

### Fixed

- `getUnit()` is typed `string | number | undefined`, so the package compiles
  against `@absmartly/javascript-sdk` >= 1.14. Callers using strict TypeScript
  must check the result for `undefined` before using it.

### Added

- CI: the tests run against both the locked and the latest
  `@absmartly/javascript-sdk`.

[1.0.1]: https://github.com/absmartly/angular-sdk/releases/tag/v1.0.1
