# Third-party notices

Cletus Orchestration is an independent project. The following documents come from [Herdr](https://herdr.dev/) under the [Apache License 2.0](LICENSE). The upstream authors retain their rights. The names identify compatible software and imply no endorsement.

| Upstream source | Bundled copy under .agents/skills | Source details |
| --- | --- | --- |
| [Herdr TUI 0.9.5](https://github.com/herdrdev/herdr/blob/v0.9.5/skills/herdr/SKILL.md) | [herdr/SKILL.md](.agents/skills/herdr/SKILL.md) | [Attribution](.agents/skills/herdr/ATTRIBUTION.md) |
| [Herdr Core 0.1.23](https://github.com/herdrdev/herdr-core/blob/v0.1.23/crates/herdr-core/src/SKILL.md) | [herdr-core/references/manual.md](.agents/skills/herdr-core/references/manual.md) | [Attribution](.agents/skills/herdr-core/ATTRIBUTION.md) |
| [Herdr desktop 0.1.21](https://github.com/herdrdev/herdr-app/blob/v0.1.21/src/SKILL.md) | [herdr-app/references/manual.md](.agents/skills/herdr-app/references/manual.md) | [Attribution](.agents/skills/herdr-app/ATTRIBUTION.md) |

The TUI skill matches the tagged source exactly. The Core and desktop manuals use Windows line endings and otherwise match their tagged sources. The Core and desktop SKILL.md files provide this project's own instructions around those manuals. This package does not distribute Herdr executables or their bundled software dependencies.

## Redistributing and updating

Keep the full license, attribution and applicable upstream notices when redistributing these documents. Mark any substantive changes prominently in the affected files. Each Herdr skill directory carries a copy of the license and its own attribution for separate installation.

When updating a document, compare it with its tagged source, check the corresponding release for licensing or notice changes and update both the table and the installed attribution. Keep workflow preferences separate from upstream text.
