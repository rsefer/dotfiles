---
name: enhance-security
description: Review a whole project for security weaknesses: committed secrets, injection and unvalidated input, missing authorization checks, vulnerable or unverified dependencies and install steps, over-broad permissions, exposed debug or admin surfaces, and sensitive data handling. Use when the user asks for a security review or hardening pass of the codebase. For a pending diff only, use the built-in security-review instead.
disable-model-invocation: true
---

# Enhance Security

Review this project for security weaknesses and hardening opportunities. Follow `../enhance/protocol.md` for the read-only rule, principles, and output format.

## Questions to answer

1. **Secrets and credentials:** Are there hardcoded keys, tokens, passwords, or `.env` files in the tree or in git history? Are secrets passed in URLs, logged, or stored in world-readable files?
2. **Untrusted input:** Where does external input (user data, files, URLs, environment, API responses) reach a shell, SQL query, HTML output, file path, `eval`, template, or deserializer without validation or escaping? In shell scripts, look for unquoted variables and `eval`.
3. **Authentication and authorization:** Which endpoints, actions, or commands lack an identity or permission check (in WordPress: capability and nonce checks)? Where are defaults weak or sessions and tokens handled poorly?
4. **Dependencies and supply chain:** Which dependencies have known advisories (use `npm audit`, `cargo audit`, `composer audit` where installed)? What is downloaded and executed without pinning or verification (`curl | sh`, unpinned CI actions, install scripts)?
5. **Permissions and exposure:** Where are file modes, `sudo` use, token scopes, CORS, open ports, debug flags, verbose errors, or admin interfaces broader than they need to be?
6. **Sensitive data handling:** Where is personal or sensitive data logged, stored unencrypted, backed up somewhere public, or kept longer than needed?

## Principles

- Report only what you can point to in the code, with the path an attacker would take and the precondition it needs. No generic OWASP checklists.
- Never print a secret's value in the report. Give the file, line, and kind of secret, and redact the rest.
- Stay read-only and local: run audit tools and read files, but do not probe live systems, send requests to external hosts, or attempt exploits.
- Rank by exploitability and impact, not by how many times a pattern appears.
- A leaked secret needs rotation, not just deletion from the file; say so.

## Tags

`secrets`, `injection`, `access`, `supply-chain`, `exposure`, `data`
