"""Bake a GitHub stats snapshot into index.html (static, no runtime API calls).

Re-run whenever you want fresher numbers:

    python scripts/sync_stats.py

Reads the public profile via the authenticated `gh` CLI, aggregates stars and
language bytes over your own non-fork repos, and rewrites the block between
<!-- stats:start --> and <!-- stats:end -->. No third-party image requests,
no build step, works on GitHub Pages exactly as-is.
"""
from __future__ import annotations

import json
import subprocess
import sys
from collections import defaultdict
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
INDEX = ROOT / "index.html"
USERNAME = "FallenLeeee"
START = "<!-- stats:start -->"
END = "<!-- stats:end -->"

# Dark, terminal-friendly ramp. First entry is the firefly green accent.
RAMP = ["var(--accent)", "#7fd8b0", "#5fae93", "#4a8673", "#355e53", "#2a4a41"]


def gh_api(path: str):
    out = subprocess.run(["gh", "api", path], capture_output=True, check=True)
    return json.loads(out.stdout.decode("utf-8"))


def main() -> None:
    user = gh_api(f"users/{USERNAME}")
    repos = gh_api(f"users/{USERNAME}/repos?per_page=100&type=owner") or []
    repos = [r for r in repos if not r.get("fork")]

    stars = sum(int(r.get("stargazers_count") or 0) for r in repos)
    langs: dict[str, int] = defaultdict(int)
    for r in repos:
        try:
            data = gh_api(f"repos/{USERNAME}/{r['name']}/languages")
        except subprocess.CalledProcessError:
            continue
        for name, count in (data or {}).items():
            langs[name] += int(count)

    total = sum(langs.values()) or 1
    ranked = sorted(langs.items(), key=lambda kv: kv[1], reverse=True)
    top = ranked[:4]
    other_bytes = sum(v for _, v in ranked[4:])
    parts = [(n, v / total * 100) for n, v in top]
    if other_bytes:
        parts.append(("其他", other_bytes / total * 100))

    pct = lambda x: f"{x:.1f}%"
    bar = "\n".join(
        f'                <i style="--w:{pct(w)};--c:{RAMP[min(i, len(RAMP) - 1)]}"></i>'
        for i, (_, w) in enumerate(parts)
    )
    legend = "\n".join(
        f'                <li><i style="--c:{RAMP[min(i, len(RAMP) - 1)]}"></i>{name}<b>{pct(w)}</b></li>'
        for i, (name, w) in enumerate(parts)
    )
    aria = "、".join(f"{name} {pct(w)}" for name, w in parts)

    block = "\n".join(
        [
            START,
            '        <dl class="kv">',
            f'            <div><dt>repos</dt><dd>{int(user.get("public_repos") or len(repos))}</dd></div>',
            f'            <div><dt>stars</dt><dd>{stars}</dd></div>',
            f'            <div><dt>followers</dt><dd>{int(user.get("followers") or 0)}</dd></div>',
            "        </dl>",
            f'        <div class="langs" role="img" aria-label="仓库语言占比：{aria}">',
            '            <div class="lang-bar">',
            bar,
            "            </div>",
            '            <ul class="lang-legend">',
            legend,
            "            </ul>",
            "        </div>",
            f'        <p class="note">快照 {date.today().isoformat()} · <a href="https://github.com/{USERNAME}" target="_blank" rel="noopener">github.com/{USERNAME} ↗</a></p>',
            f"        {END}",
        ]
    )

    html = INDEX.read_text(encoding="utf-8")
    if START not in html or END not in html:
        sys.exit("找不到 stats 标记，请检查 index.html")
    pre, rest = html.split(START, 1)
    _, post = rest.split(END, 1)
    new_html = pre + block + post
    changed = new_html != html
    if changed:
        INDEX.write_text(new_html, encoding="utf-8", newline="\n")
    print(f"repos={int(user.get('public_repos') or len(repos))} stars={stars} followers={int(user.get('followers') or 0)}")
    print("langs=" + ", ".join(f"{n} {pct(w)}" for n, w in parts))
    print("index.html updated" if changed else "index.html unchanged")


if __name__ == "__main__":
    main()
