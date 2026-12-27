# Git email and public readiness

Use the trusted installed agent-release helper from the target repository. Substitute its absolute path for SCRIPT. The helper reads local Git data. It never commits, changes configuration, contacts GitHub, pushes or changes visibility. Exit 0 means no findings in the checked scope, 1 needs review and 2 is incomplete. Keep values, raw Git output and matching lines private. Report only the category, abbreviated object ID and corrective action.

## Before committing

Run `node SCRIPT commit` in the exact environment that will commit. The helper checks effective Git author and committer identities against the configured email. Account for explicit author overrides, amended commits, cherry-picks, rebases, merge authors and co-author trailers separately. Inspect the resulting commit before pushing. The helper is a workflow check, not a Git hook.

1. Read the selected policy. An existing profile without a preference defaults to ask. When no decision exists for this repository, ask once whether to use GitHub noreply or keep the current address visible. Explain that private repositories can later be made public. If requested, save that choice only in this checkout with `git config --local herdr.emailPolicy noreply` or `git config --local herdr.emailPolicy existing`. A profile-wide noreply policy cannot be weakened by this local choice.
2. With noreply, confirm the correct GitHub account and its exact [GitHub-provided address](https://docs.github.com/en/account-and-profile/how-tos/email-preferences/setting-your-commit-email-address) privately. A pattern match cannot verify account ownership. For an approved change apply `git config --local user.email "VERIFIED_NOREPLY_ADDRESS"` in the intended repository only, substituting the verified value. Never guess, alter global settings, configure an unrelated repository or override a conflicting work identity without confirmation.
3. With existing, keep the configured address. Resolve missing or conflicting identities with the user. Never echo addresses or store them in a shared profile, issue or project ledger. Recheck before proceeding. Changing Git configuration does not sanitize earlier commits.

## Before pushing

Verify the exact destination, visibility and current remote object ID privately. Resolve the exact local tip. Use full hexadecimal IDs. For each branch or tag run `node SCRIPT push BASE TIP`. For a confirmed new ref use `node SCRIPT push new TIP` to inspect all reachable commits. A missing or stale local tracking ref cannot establish that a remote branch is new. Use the actual annotated tag object as TIP. Verify the remote base is available locally. If the destination changed, stop and recompute. Avoid implicit extra tags or refs. Check repository permissions and all normal release gates separately.

The push check covers outgoing commit and annotated tag identities and likely emails in messages, including trailers. It does not scan file content. Reconcile other contributors' identities without rewriting them. Investigate findings or incomplete results before sending anything. Never push a policy violation, silently drop attribution or rewrite history without explicit authorization.

## Public readiness

For “Is this safe to make public?” stay read-only. Run `node SCRIPT public`. This checks local reachable refs and HEAD, including deleted historical text, metadata, filenames, potential credentials, machine paths and license filenames. It uses raw Git data without mailmap substitutions. Report gaps and false positives. Do not paste matching content.

- Verify remote visibility and reconcile all branch and tag IDs with the local snapshot. Treat inaccessible or missing refs as unverified. Check outstanding local edits, uploads, archives, release assets, pull requests, issues, discussions, CI logs and artifacts separately. Flag residual exposure from prior history rewrites or copies. Never assume a force-push guarantees erasure.
- Review skipped binary, oversized, encoded, LFS or submodule content separately. Heuristics can miss credentials, identifying details or nonstandard addresses. For a credible exposure, stop publication and recommend rotation and remediation without disclosing the value.
- Inspect the actual license and third-party notices on the intended default branch, target release and distributed archive. Verify source, version, permissions and applicable attribution. Filename presence cannot establish compliance.
- Report scope, findings, manual checks, limits and remediation. Do not claim a guarantee. **Ask for explicit user confirmation naming the repository before changing its visibility**, even after a favorable report. A request to audit, commit, push or merge grants no visibility permission.
