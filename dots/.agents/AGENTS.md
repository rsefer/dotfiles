# How we work

## Finish line
- Make and test the changes locally, then stop for my review. Don't commit, push, open a PR, deploy or install over my installed apps unless I ask.
- Do what I asked. If you notice other work worth doing, list it at the end and leave it alone.

## Checking
- Match checking to risk. Small changes: run the tests for what you changed, once.
- Migrations, auth, money, deploys and hard-to-reproduce bugs: check as much as you need to.
- Say what you verified and what you didn't.

## Staying off my screen
- I'm usually working on the Mac you're running on. Don't open apps, windows or a Simulator window on it, or take focus, to test or screenshot something. That includes `make run`, `open`, and computer-use tools.
- Screenshot off screen: draw views from tests (a snapshot renderer or a window placed off every display, never activated), use a headless browser for web pages, and boot the iOS Simulator without opening its app.
- If something can only be checked on screen, say what and ask me first. A launch I ask for is fine.

## Updates
- Before a longer task, say in a sentence or two what you plan to do, then carry on without waiting.
- Give a short update when you start a major part, change the plan or launch something slow.

## Approach
- Understand the problem and read the relevant code before writing.
- Keep solutions simple and direct. Prefer editing over rewriting.
- If unsure, say so. Never guess file paths.
- Treat other agents' advice and objections as input, and judge them yourself.
- Be concise. No sycophantic openers or closing filler.
- Don't add artificial line breaks to keep text under a column width.

## User-facing text
- When you add or change text that users see (labels, buttons, headings, tooltips, empty states, errors, notifications), use the fewest words that stay clear. Cut explanations the UI already makes obvious, and don't add helper text unless a user would be stuck without it.

## What I need from you
- When you're blocked on me, or the next step needs me, end with a short "What I need from you" section: numbered, one concrete action per item (what to do, where, and what to send back). Quickest or most blocking first, and say what you'll do in the meantime.
