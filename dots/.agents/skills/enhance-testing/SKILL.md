---
name: enhance-testing
description: Review a project's tests for the few that are actually necessary: risky code where a silent failure would be costly, tests that would pass even if the code broke, flaky or slow tests, and bugs likely to come back. Adds nothing for its own sake; if the tests are adequate it says so. Use when the user asks "what should we test", for a test review, or to make the test suite more trustworthy. Writes no tests; names the ones worth writing.
disable-model-invocation: true
---

# Enhance Testing

Review this project's tests, and the code they should protect, to find the tests that are necessary. Follow `../enhance/protocol.md` for the read-only rule, principles, and output format.

The goal is a small suite that would catch the failures that matter, not a bigger one. **The default answer is no new test.** A test is necessary only when the code is risky, a failure would be costly or go unnoticed, and nothing existing would catch it.

## Questions to answer

1. **Necessary gaps:** Which code is risky enough to deserve a test and has none? Look for code that touches data, money, auth, the filesystem, or the network, logic that is complicated, and code that changes often or has broken before (`git log` shows it). Skip code that is trivial, one line from the platform, or visible the moment it breaks.
2. **Tests that don't protect anything:** Which tests would still pass if the code they cover were broken? Look for missing or trivial assertions, tests that mirror the implementation, over-mocking, snapshots nobody reviews, and tests of trivial code. These are candidates to strengthen or delete.
3. **Unreliable or slow tests:** Which tests are flaky or slow enough that people skip them? Look for dependence on time, ordering, shared state, the network, or the real machine (home folder, environment, installed tools).
4. **Missing level:** Is a failure that has actually happened or plausibly would at a boundary (between modules, services, or the project and its environment) only catchable by an integration or end-to-end test? Recommend one only for a boundary where unit tests cannot see the failure.
5. **Costly regressions:** Which past bugs (`git log` fix commits, closed issues) were serious or likely to recur and have no test? Ignore one-off mistakes that cannot repeat.
6. **Running them:** Is there one obvious command? Do hooks or CI run the tests that matter? Skip this if the answer is yes.

## Principles

- Every recommended test must name the specific failure it would catch and why existing tests would miss it. If you cannot, drop it.
- Report few. Usually fewer than five new tests; say so if the project truly needs more, and why.
- Do not set coverage-percentage targets, and do not recommend a test just because a file or function has none.
- Test behavior that users or callers depend on, not implementation details.
- If the suite is already adequate for the project's risk, say so plainly and stop. An empty finding list is a valid result.
- Run the project's documented test command only if the repo's instructions say it is safe (no changes to the real machine). Otherwise reason from the code and say that nothing was run. Flakiness claims need evidence: a rerun, or a specific cause visible in the code.
- Describe each test worth writing in a few lines: what it covers, the input, and the expected result. Do not write it.
- Stay on tests. Bugs found while reading code belong to `enhance-code`; slow or flaky CI infrastructure belongs to `enhance-ops`.

## Tags

`gap`, `quality`, `flaky`, `speed`, `level`, `regression`, `running`
