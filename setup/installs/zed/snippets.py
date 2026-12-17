#!/usr/bin/env python3
"""Generate Zed snippet files from the VS Code snippets, so there is one place to edit them.

    snippets.py [--dry-run] [SOURCE_DIR] [DEST_DIR]

SOURCE_DIR defaults to dots/.vscode/snippets (the VS Code snippets, which stay the source of
truth), DEST_DIR to ~/.config/zed/snippets. VS Code puts the languages inside each snippet
("scope": "php,html"); Zed wants one file per language (php.json, html.json), and snippets
without a scope go to Zed's global snippets.json. The result is one-way: edit the VS Code
file, run this again, never edit the generated Zed files.

Where Zed differs from VS Code:
  - only the first prefix of a snippet is used, so every extra prefix becomes its own snippet
  - there is no "scope" key, hence the per-language files
"""

import json
import os
import sys

MANIFEST = ".generated-from-vscode"

# VS Code language id -> name of Zed's snippet file (without .json), where they differ
ZED_FILE = {
	"javascriptreact": "javascript",  # Zed keeps JSX snippets in javascript.json
	"typescriptreact": "tsx",
	"shellscript": "shell script",
	"jsonc": "jsonc",
}


def parse_jsonc(text):
	"""json.loads that tolerates // and /* */ comments and trailing commas (VS Code does)."""
	out = []
	i, n = 0, len(text)
	while i < n:
		c = text[i]
		if c == '"':
			j = i + 1
			while text[j] != '"':
				j += 2 if text[j] == "\\" else 1
			out.append(text[i : j + 1])
			i = j + 1
		elif text.startswith("//", i):
			while i < n and text[i] != "\n":
				i += 1
		elif text.startswith("/*", i):
			i = text.index("*/", i) + 2
		elif c == ",":
			j = i + 1
			while j < n and text[j] in " \t\r\n":
				j += 1
			if j < n and text[j] not in "}]":
				out.append(c)
			i += 1
		else:
			out.append(c)
			i += 1
	return json.loads("".join(out))


def zed_file_for(language):
	language = language.strip().lower()
	return ZED_FILE.get(language, language).replace("/", "").replace("\\", "")


def as_list(value):
	if value is None:
		return []
	return value if isinstance(value, list) else [value]


def convert(source_dir):
	"""Returns {zed file name: {snippet name: snippet}}"""
	files = {}
	for name in sorted(os.listdir(source_dir)):
		if not name.endswith((".code-snippets", ".json")):
			continue
		with open(os.path.join(source_dir, name), encoding="utf-8") as f:
			snippets = parse_jsonc(f.read())
		# a language file (php.json) has no "scope" in its snippets: the file name is the scope
		file_scope = name[: -len(".json")] if name.endswith(".json") else None
		for title, snippet in snippets.items():
			scope = as_list(snippet.get("scope")) or ([file_scope] if file_scope else [])
			languages = [s.strip() for entry in scope for s in entry.split(",") if s.strip()]
			targets = sorted({zed_file_for(lang) for lang in languages}) or ["snippets"]
			prefixes = as_list(snippet.get("prefix")) or [None]
			for prefix_number, prefix in enumerate(prefixes):
				entry = {"body": snippet["body"]}
				if prefix is not None:
					entry["prefix"] = prefix
				if snippet.get("description"):
					entry["description"] = snippet["description"]
				entry_title = title if prefix_number == 0 else f"{title} ({prefix})"
				for target in targets:
					files.setdefault(target, {})[entry_title] = entry
	return files


def main(argv):
	args = [a for a in argv if not a.startswith("--")]
	dry_run = "--dry-run" in argv
	dotfiles_root = os.environ.get("DOTFILES_ROOT") or os.path.abspath(
		os.path.join(os.path.dirname(__file__), "..", "..", "..")
	)
	source_dir = args[0] if args else os.path.join(dotfiles_root, "dots", ".vscode", "snippets")
	dest_dir = args[1] if len(args) > 1 else os.path.expanduser("~/.config/zed/snippets")

	if not os.path.isdir(source_dir):
		print(f"no VS Code snippets in {source_dir}", file=sys.stderr)
		return 1
	files = convert(source_dir)

	manifest_path = os.path.join(dest_dir, MANIFEST)
	previous = set()
	if os.path.exists(manifest_path):
		with open(manifest_path, encoding="utf-8") as f:
			previous = {line.strip() for line in f if line.strip()}

	status = 0
	written = []
	for target, snippets in sorted(files.items()):
		file_name = target + ".json"
		path = os.path.join(dest_dir, file_name)
		# Never replace a file somebody wrote by hand in Zed
		if os.path.exists(path) and file_name not in previous:
			print(f"skipping {path}: it exists and was not generated from VS Code snippets", file=sys.stderr)
			status = 1
			continue
		print(f"{'would write' if dry_run else 'writing'} {path} ({len(snippets)} snippets)")
		written.append(file_name)
		if not dry_run:
			os.makedirs(dest_dir, exist_ok=True)
			with open(path, "w", encoding="utf-8") as f:
				json.dump(snippets, f, indent="\t", ensure_ascii=False)
				f.write("\n")

	# A language that lost all its snippets in VS Code must not keep stale ones in Zed
	for stale in sorted(previous - set(written)):
		path = os.path.join(dest_dir, stale)
		if os.path.exists(path):
			print(f"{'would remove' if dry_run else 'removing'} {path} (no longer in the VS Code snippets)")
			if not dry_run:
				os.remove(path)

	if not dry_run and (written or previous):
		with open(manifest_path, "w", encoding="utf-8") as f:
			f.write("".join(name + "\n" for name in written))
	return status


if __name__ == "__main__":
	sys.exit(main(sys.argv[1:]))
