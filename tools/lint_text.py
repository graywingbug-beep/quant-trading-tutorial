import glob
import re

pats = ["的的", "了了", "，，", "。。", "？？", "！！", "  ", "TODO", "undefined", "NaN"]
for f in sorted(glob.glob("content/*.md")):
    text = open(f, encoding="utf-8").read()
    for i, line in enumerate(text.split("\n"), 1):
        if line.strip().startswith(("```", "|")):
            continue
        for p in pats:
            if p in line:
                print(f, i, repr(p), line[:100])
                break
