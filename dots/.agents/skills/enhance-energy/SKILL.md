---
name: enhance-energy
description: Review a project for wasted energy and network use: polling and timers, work that keeps running while hidden or idle, redundant or oversized requests, caching, animations, media, and idle server costs. Opt-in only; the enhance skill does not run it unless asked. Use when the user asks to optimize battery, energy, power, data, or network usage.
disable-model-invocation: true
---

# Enhance Energy

Review this project for wasted energy (CPU, GPU, wakeups, radio, disk, battery) and network use (requests, bytes, open connections), including server work driven by client polling and infrastructure that runs idle. Follow `../enhance/protocol.md` for the read-only rule, principles, and output format.

## Questions to answer

1. **Hidden and idle:** What keeps running when the app or page is hidden, covered, backgrounded, asleep, offline, or in Low Power Mode? What could stop, slow down, or wait until someone can see it?
2. **Timers and polling:** What are the timers, polling loops, and intervals? Which could be push, events, long polls, or file watching, or simply run less often? Do retries back off?
3. **Requests and bytes:** Where are fetches redundant, overlapping, or N+1? What is missing ETags, caching, pagination, delta sync, or compression? What is refetched or resent when nothing changed, and what ignores cellular or Low Data Mode?
4. **Rendering and media:** Which animations, redraws, view invalidations, or video decoding run continuously or off screen? Are images fetched and decoded near the size shown?
5. **Disk and processes:** What rewrites or rereads large files, rescans more than changed, or keeps launching processes?
6. **Server and cloud:** Which jobs, health checks, database queries, or always-on resources cost compute or money while nobody is using them?

## Principles

- Give the cost with arithmetic where you can (requests per hour, bytes per day, CPU seconds), and say when it is a guess.
- Measure passively where possible (`ps`, `top`, `nettop`, logs, timing a read-only command). Do not launch apps or call production services, and list what still needs runtime measurement.
- Say what the user would notice from each fix, such as data that is staler or slower to appear.
- Check for earlier work before reporting: recent commits and any shared power or pacing helpers the project has or could use. Sefer Design Co. apps have `SDCPower` in `app-utils`.
- If there is little to gain, say so.
- Neighboring lenses: speed with no energy or network cost goes to `enhance-code`; page speed as it affects search goes to `enhance-seo`; deploy and infrastructure upkeep goes to `enhance-ops`.

## Tags

`idle`, `polling`, `network`, `rendering`, `disk`, `server`
