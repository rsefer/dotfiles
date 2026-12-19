---
name: enhance-ops
description: Review how a project is built, shipped, run, and recovered: CI and release steps, deploy and environment drift, logging and failure visibility, scheduled jobs, backups and restore, dependency and platform maintenance, and setup time for a new machine or contributor. Use when the user asks about reliability, deployment, automation, maintenance burden, or "what will bite us in production or on a new machine".
disable-model-invocation: true
---

# Enhance Ops

Review how this project is built, shipped, run, and recovered. Follow `../enhance/protocol.md` for the read-only rule, principles, and output format.

## Questions to answer

1. **Build, CI, and release:** What is slow, flaky, manual, or unchecked? Are toolchain and dependency versions pinned so a build is reproducible? Is anything that should gate a release not gating it?
2. **Deploy and environments:** How do config and secrets differ per environment? Is deploying repeatable and reversible (rollback, idempotent reruns)? Where can environments or machines drift apart?
3. **Observability:** When something fails, how would anyone find out? Look at logging, error reporting, health checks, and alerts, and at silent failures (a cron job that fails without a trace).
4. **Scheduled and background jobs:** Do cron, launchd, queue, or webhook jobs handle failure, overlap, retries, and being run twice?
5. **Backup and recovery:** What is irreplaceable (data, config, keys, content), is it backed up somewhere else, and has a restore ever been tried?
6. **Maintenance:** Which runtimes, dependencies, plugins, or services are outdated, end-of-life, or unmaintained? Is there a lockfile and a cheap way to update? (Known vulnerabilities belong to `enhance-security`.)
7. **Setup and onboarding:** How long does it take to go from a fresh clone or machine to a working project? What prerequisites are undocumented, manual, or easy to get wrong?

## Principles

- Weight findings by blast radius and by how likely they are to happen unnoticed.
- Match the project's size. A personal project needs a restore path and failure notification, not an on-call rotation.
- Check what exists before proposing tooling; prefer a small script or existing platform feature over a new service.
- Stay on running the project. Code structure and spend on infrastructure, API calls, and dependency weight belong to `enhance-code`; tests belong to `enhance-testing`.
- Do not run deploys, installers, or anything that changes the machine to verify a finding; read the scripts and configs instead.

## Tags

`ci`, `deploy`, `observability`, `jobs`, `recovery`, `maintenance`, `setup`
