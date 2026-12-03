# Architecture

Notes on how the library is built today. Each page covers one subsystem. The rules these pages apply are in [standards.md](../../standards.md).

- [Dependency rings](rings.md): the layers of `src/lib`, which folder sits in which ring, and how the architecture test enforces the inward-only import rule.
- [Test layout](test-layout.md): where the unit, fuzz, architecture and mutation tests live, and how they are run.
- [Stryker](stryker.md): mutation testing config, what is mutated, and why the mutation run has its own Vitest config.
