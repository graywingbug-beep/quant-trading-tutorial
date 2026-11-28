import json
import os
import re

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
errs, warns = [], []

js = open(os.path.join(ROOT, "site", "assets", "content.js"), encoding="utf-8").read()
data = json.loads(js[js.index("{"): js.rindex("}") + 1])

chs = data["chapters"]
if len(chs) != 14:
    errs.append(f"章节数 {len(chs)} != 14")
ids = [c["id"] for c in chs]
if len(set(ids)) != len(ids):
    errs.append("章节 id 重复")

lab_ids = {l["id"] for l in data["labs"]}
for c in chs:
    if not c.get("html") or len(c["html"]) < 500:
        errs.append(f"{c['id']} html 过短")
    q = c.get("quiz", [])
    if len(q) < 4:
        errs.append(f"{c['id']} 测验题不足 ({len(q)})")
    for i, item in enumerate(q):
        if len(item.get("opts", [])) != 4:
            errs.append(f"{c['id']} Q{i+1} 选项数异常")
        if not (0 <= item.get("a", -1) < len(item.get("opts", []))):
            errs.append(f"{c['id']} Q{i+1} 答案越界")
        if not item.get("why"):
            errs.append(f"{c['id']} Q{i+1} 缺少解析")
    for lid in re.findall(r'data-lab="([a-z0-9-]+)"', c["html"]):
        if lid not in lab_ids:
            errs.append(f"{c['id']} 引用了不存在的实验 {lid}")
    for src in re.findall(r'<img[^>]+src="([^"]+)"', c["html"]):
        if not os.path.exists(os.path.join(ROOT, "site", src)):
            errs.append(f"{c['id']} 图片缺失 {src}")
    if "[[lab:" in c["html"] or "$$" in c["html"]:
        errs.append(f"{c['id']} 存在未渲染标记")

for a in data["articles"]:
    p = os.path.join(ROOT, "_source", "quant-learning", "docs", a["file"])
    if not os.path.exists(p):
        errs.append(f"原文缺失 {a['file']}")

terms = [g["term"] for g in data["glossary"]]
if len(set(terms)) != len(terms):
    warns.append("词典存在重复词条")

book = open(os.path.join(ROOT, "量化交易教程.md"), encoding="utf-8").read()
for bad in (":::", "$$", "[[lab:"):
    if bad in book:
        errs.append(f"书中残留标记 {bad}")
for src in re.findall(r"!\[\]\(([^)]+)\)", book):
    if not os.path.exists(os.path.join(ROOT, src)):
        errs.append(f"书中图片缺失 {src}")

print(f"章节 {len(chs)}，实验 {len(data['labs'])}，词条 {len(data['glossary'])}，资料 {len(data['articles'])}")
print(f"总测验题 {sum(len(c['quiz']) for c in chs)}")
print(f"书稿 {len(book)} 字符，公式图片 {len(os.listdir(os.path.join(ROOT, 'site', 'assets', 'formulas')))}")
print(f"错误 {len(errs)}，警告 {len(warns)}")
for e in errs[:30]:
    print("ERROR", e)
for w in warns[:10]:
    print("WARN", w)
