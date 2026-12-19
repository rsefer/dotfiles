---
name: enhance-docs
description: Review a project's documentation to make it accurate, clear, and concise, not bigger. Finds docs that are wrong, bloated, duplicated, or so specific they will go stale, and the few real gaps a reader would get stuck on. Covers README and guides, AGENTS.md/CLAUDE.md, code comments, and help text. Use when the user asks for a docs review, "is the README still right", or a documentation cleanup.
disable-model-invocation: true
---

# Enhance Docs

Review this project's documentation to make it accurate, clear, and concise. Follow `../enhance/protocol.md` for the read-only rule, principles, and output format.

Good docs here are short, general enough to stay true, and written for a reader who is stuck. **Cutting and shortening are as valuable as adding.** Most findings should make the docs smaller or simpler.

## Questions to answer

1. **Accuracy:** Which claims are wrong: commands, paths, flags, config keys, or behavior that no longer match the code? Check each against the code or scripts. A wrong doc is worse than a missing one.
2. **Concision:** What can be cut, shortened, or merged? Look for text that restates the code, repeats another document, explains the obvious, or buries the one useful sentence.
3. **Over-specific detail:** What will go stale because it is too specific? Look for exact versions, counts, full lists of files or commands that mirror the code, copied config, and step-by-step detail that the code or `--help` already shows. Recommend a general statement or a pointer to the source instead.
4. **Real gaps:** What would a newcomer, or you in six months, get stuck on without help? Typically only the purpose, how to run and check the project, and gotchas that are not obvious from the code. Do not look for undocumented things; look for places a reader would actually fail.
5. **Agent and contributor docs:** Is AGENTS.md/CLAUDE.md short and limited to what cannot be inferred from the code (commands, non-obvious conventions, unsafe actions)? Does it duplicate the README?
6. **Comments and help text:** Which comments are stale or misleading? Which non-obvious code lacks a short why-comment? Is `--help` or usage text wrong? Do not ask for comments on obvious code.

## Principles

- Clear and concise over complete. Say it once, in the right place, in the fewest words that work.
- Prefer general over specific. Describe what and why; leave how and exactly-what to the code, which cannot go stale.
- Docs that cannot go stale beat docs that must be kept in sync: prefer linking to the source, generating, or deleting.
- Recommend new documentation only for a gap a reader would hit. Do not recommend a doc for completeness, and do not suggest a new file when a sentence in an existing one will do.
- When you flag text, say what to do: cut it, shorten it, or what it should say. Give the replacement when it is short.
- Do not run commands from the docs to verify them if they change the machine; read the scripts they call.
- Stay on documents. Behavior bugs you find while checking claims belong to `enhance-code`.

## Tags

`wrong`, `verbose`, `too-specific`, `gap`, `agent-docs`, `comments`
