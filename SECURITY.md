# Security policy

## Supported versions

Security fixes are applied to the latest release on the default branch.

## Reporting a vulnerability

Do not publish exploit details in a public issue. Contact the maintainers privately through the repository's GitHub Security Advisories feature. Include the affected version, impact, reproduction steps, and any relevant logs with secrets removed.

## Security design

LeetLAB uses Manifest V3, requests only `storage` and `alarms` by default, and does not read LeetCode cookies, editor content, submissions, account identifiers, or browsing history. Optional raw GitHub refresh is disabled by default and requires an explicit host permission. Remote data is treated as untrusted, size-limited to 5 MiB, parsed as JSON, and schema-validated before replacing the cache. No remote code is loaded or executed.
