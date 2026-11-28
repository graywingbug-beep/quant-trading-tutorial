import glob
import re

for f in sorted(glob.glob("content/*.md")):
    t = open(f, encoding="utf-8").read()
    for m in re.finditer(r"(?<!\$)\$([^$\n]{1,80})\$(?!\$)", t):
        line = t[:m.start()].count("\n") + 1
        print(f, line, m.group(0)[:90])
