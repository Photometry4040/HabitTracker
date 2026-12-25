# Repository agent guidance

For existing HabitTracker work, inspect the repository's current source, root CLAUDE.md and existing tests before changing code. Preserve unrelated changes.

When working on the approved Family Value refactor, start at [docs/family-value/README.md](docs/family-value/README.md). The [approval record](docs/family-value/APPROVAL_RECORD.md) establishes the v0.13 design baseline and the [development handoff](docs/family-value/development/DEVELOPMENT_HANDOFF.md) defines the staged PR schedule. Codex and Claude Code role-specific start prompts are in that development directory. Preserve existing app behavior and use synthetic data in public development artifacts. Validate production-facing changes separately.
