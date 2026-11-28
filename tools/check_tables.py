import glob
import re

for f in sorted(glob.glob("content/*.md")):
    lines = open(f, encoding="utf-8").read().split("\n")
    i = 0
    while i < len(lines):
        if lines[i].startswith("|") and i + 1 < len(lines) and re.match(r"^\|[\s:\-|]+\|$", lines[i + 1].strip()):
            head = len([c for c in lines[i].strip().strip("|").split("|")])
            j = i + 2
            while j < len(lines) and lines[j].startswith("|"):
                n = len(lines[j].strip().strip("|").split("|"))
                if n != head:
                    print(f, "line", j + 1, "cols", n, "expected", head)
                    print("   ", lines[j][:120])
                j += 1
            i = j
        else:
            i += 1
