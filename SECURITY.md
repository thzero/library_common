# Security policy

## Supported versions

| Version | Supported |
|---|---|
| 0.19.x | Yes |
| Older | No |

Only the latest minor release receives security fixes. Upgrade before reporting.

## Reporting a vulnerability

Do not open a public issue for a security problem.

Report it privately through [GitHub security advisories](https://github.com/thzero/library_common/security/advisories/new). Include:

- the version of `@thzero/library_common` affected
- a description of the problem and its impact
- steps or code to reproduce it

You should get an acknowledgment within 7 days. Once a fix is released the advisory is published with credit to the reporter, unless you ask otherwise.

## Deployment notes

- `formatUrl` and `formatUrlParams` throw on an absolute or protocol relative url, and `formatUrlParams` throws on a `.` or `..` parameter, encoded or not. Pass relative paths only.
- `isDev` is true only when `NODE_ENV` is `dev` or `development`. An empty or unset `NODE_ENV` keeps debug output off.
- Ids come from `library_id_nanoid` unless the app passes another generator to `setIdGenerator`. See that package's `SECURITY.md`.
