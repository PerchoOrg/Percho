#!/usr/bin/env python3
"""Fails when a source file can no longer be reached from anything that runs.

Walks the import graph of apps/, packages/ and scripts/ from the files that
are entry points by convention — Next's route files, every expo-router file,
each app's root config, every script — and reports:

  * files nothing imports at all, and
  * files only a test imports (the code is gone; its test kept it "used").

Run from the repo root (CI does, `pnpm check` does):

    python3 scripts/maintenance/unreachable-files.py

A file kept on purpose goes in KEPT with the reason. No dependencies.
"""

import os
import re
import subprocess
import sys

# path -> why it stays though nothing reaches it
KEPT = {
    "apps/web/lib/mls/sync-worker.ts": "docs/mls-integration/go-live.md is written around it; goes with the mls_* tables",
    "apps/mobile/lib/agent/qrcode-core.d.ts": "types of a module that ships none; the compiler reads it, nothing imports it",
}

IMPORT = re.compile(r"""(?:from\s+|import\s*\(\s*|require\s*\(\s*|import\s+)['"]([^'"]+)['"]""")
NEXT_ENTRY = re.compile(
    r"/(page|layout|route|loading|error|not-found|template|default|global-error|"
    r"opengraph-image|twitter-image|icon|apple-icon|sitemap|robots|manifest)\.(ts|tsx)$"
)
EXTENSIONS = ["", ".ts", ".tsx", ".js", ".mjs", ".json", ".ios.tsx", ".ios.ts",
              ".native.tsx", ".native.ts", "/index.ts", "/index.tsx", "/index.js"]
APPS = ("apps/web/", "apps/mobile/", "packages/shared/")


def is_test(path: str) -> bool:
    return bool(re.search(r"\.test\.(ts|tsx)$", path)) or "/__tests__/" in path or path.startswith("apps/mobile/test/")


def main() -> int:
    tracked = subprocess.check_output(["git", "ls-files"], text=True).splitlines()
    tracked = [f for f in tracked if os.path.exists(f)]
    every = set(tracked)
    source = [
        f for f in tracked
        if re.search(r"\.(ts|tsx|js|mjs|cjs)$", f) and not f.startswith("docs/") and "/public/" not in f
    ]

    def resolve(importer: str, spec: str):
        if spec.startswith("."):
            base = os.path.normpath(os.path.join(os.path.dirname(importer), spec))
        elif spec.startswith("@/"):
            root = next((a for a in APPS if importer.startswith(a)), "apps/web/")
            base = os.path.normpath(os.path.join(root, spec[2:]))
        elif spec.startswith("@percho/shared/"):
            base = "packages/shared/src/" + spec[len("@percho/shared/"):]
        else:
            return None
        for ext in EXTENSIONS:
            if base + ext in every:
                return base + ext
        if base.endswith(".js"):
            for ext in (".ts", ".tsx"):
                if base[:-3] + ext in every:
                    return base[:-3] + ext
        return None

    graph = {}
    for f in source:
        with open(f, encoding="utf8") as fh:
            text = fh.read()
        graph[f] = {r for r in (resolve(f, m.group(1)) for m in IMPORT.finditer(text)) if r}

    # Metro reads `x.android.ts` in place of `x.ts` when it bundles for Android
    # (and `.ios`, `.native` likewise): what reaches the plain file reaches them.
    for f in source:
        m = re.match(r"(.+)\.(android|ios|native)\.(ts|tsx)$", f)
        if m:
            for ext in (".ts", ".tsx"):
                if m.group(1) + ext in graph:
                    graph[m.group(1) + ext].add(f)

    runs, tests = set(), set()
    for f in source:
        if is_test(f):
            tests.add(f)
        elif f.startswith("apps/web/app/") and NEXT_ENTRY.search(f):
            runs.add(f)
        elif f.startswith("apps/mobile/app/"):
            runs.add(f)
        elif f.startswith(("apps/web/", "apps/mobile/")) and f.count("/") == 2:
            runs.add(f)  # middleware, framework and tool configs
        elif f.startswith(("scripts/", "apps/mobile/scripts/", "supabase/")):
            runs.add(f)

    def reach(roots):
        seen, stack = set(), list(roots)
        while stack:
            f = stack.pop()
            if f not in seen:
                seen.add(f)
                stack.extend(graph.get(f, ()))
        return seen

    live, tested = reach(runs), reach(tests)
    candidates = [f for f in source if not is_test(f) and f not in runs and f not in live]
    nowhere = sorted(f for f in candidates if f not in tested and f not in KEPT)
    test_only = sorted(f for f in candidates if f in tested and f not in KEPT)
    stale = sorted(f for f in KEPT if f not in every or f in live)

    for title, files in (
        ("imported by nothing", nowhere),
        ("imported only by tests", test_only),
        ("listed in KEPT but gone or reachable again — remove the entry", stale),
    ):
        if files:
            print(f"\n{title}:")
            for f in files:
                print(f"  {f}")
    if nowhere or test_only or stale:
        print("\nDelete the file (and its test), or add it to KEPT with the reason.")
        return 1
    print(f"ok — {len(source)} source files, none unreachable ({len(KEPT)} kept on purpose)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
