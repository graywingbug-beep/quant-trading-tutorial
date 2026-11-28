"""构建：Markdown 章节 -> 离线互动站点 + 单本教程。"""
import json
import os
import re
import sys
import datetime
import warnings

warnings.filterwarnings("ignore")
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from mdrender import render
import mdrender
import mathrender

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITE = os.path.join(ROOT, "site")
CONTENT = os.path.join(ROOT, "content")

mathrender.configure(os.path.join(SITE, "assets", "formulas"), "assets/formulas")
mdrender.MATH_RENDERER = mathrender.render_formula
mdrender.MATH_INLINE = mathrender.render_inline


def load(name, default=None):
    p = os.path.join(CONTENT, name)
    if not os.path.exists(p):
        return default
    with open(p, encoding="utf-8") as f:
        return json.load(f)


def main():
    meta = load("meta.json")
    quizzes = load("quizzes.json", {})
    labs = load("labs.json", [])
    glossary = load("glossary.json", [])
    stages = load("stages.json", [])
    articles = []
    sp = os.path.join(ROOT, "work", "summaries_all.json")
    if os.path.exists(sp):
        with open(sp, encoding="utf-8") as f:
            articles = json.load(f)

    lab_names = {l["id"]: l["name"] for l in labs}
    chapters = []
    for m in meta:
        p = os.path.join(CONTENT, m["id"] + ".md")
        if not os.path.exists(p):
            raise SystemExit(f"缺少章节正文：{p}")
        with open(p, encoding="utf-8") as f:
            md = f.read()
        html = render(md)

        def widget(mo):
            lid = mo.group(1)
            return (f'<div class="widget" data-lab="{lid}">'
                    f'<div class="widget-head"><b>🧪 互动实验 · {lab_names.get(lid, lid)}</b>'
                    f'<span class="hint">拖动参数，观察结论如何变化</span></div>'
                    f'<div class="widget-body"><div class="widget-placeholder">正在加载实验…</div></div></div>')

        html = re.sub(r'<div class="widget" data-lab="([a-z0-9-]+)"></div>', widget, html)
        c = dict(m)
        c["html"] = html
        c["quiz"] = quizzes.get(m["id"], [])
        chapters.append(c)

    # 站点数据
    q = {
        "meta": {
            "title": "量化交易训练营",
            "source": "apachecn/quant-learning",
            "built": datetime.date.today().isoformat(),
        },
        "stages": stages,
        "chapters": chapters,
        "labs": labs,
        "glossary": glossary,
        "articles": [
            {
                "file": a["file"],
                "title": a.get("title", ""),
                "category": a.get("category") or "资源",
                "one_line": a.get("one_line", ""),
                "difficulty": a.get("difficulty", ""),
                "value": a.get("value", 0),
                "tags": a.get("tags", []),
            }
            for a in articles if not a.get("stub")
        ],
    }
    os.makedirs(os.path.join(SITE, "assets"), exist_ok=True)
    js = "window.QUANT=" + json.dumps(q, ensure_ascii=False, separators=(",", ":")) + ";\n"
    with open(os.path.join(SITE, "assets", "content.js"), "w", encoding="utf-8") as f:
        f.write(js)
    print(f"site data: {len(chapters)} chapters, {len(q['articles'])} articles, {len(labs)} labs, {len(glossary)} terms")

    build_book(meta, chapters, labs, articles)


def bookify(md: str) -> str:
    """把站点用的 ::: 提示框转成 Markdown 引用块，把公式图片改成 Markdown 图片。"""
    icons = {"tip": "💡", "warn": "⚠️", "note": "📌", "math": "🧮"}
    lines = md.split("\n")
    out, i = [], 0
    while i < len(lines):
        s = lines[i].strip()
        if s.startswith(":::") and s != ":::":
            head = s[3:].strip()
            kind = head.split()[0] if head else "note"
            title = head[len(kind):].strip()
            i += 1
            buf = []
            while i < len(lines) and lines[i].strip() != ":::":
                buf.append(lines[i])
                i += 1
            i += 1
            icon = icons.get(kind, "📌")
            out.append(f"> {icon} **{title}**" if title else f"> {icon}")
            out.append(">")
            for b in buf:
                out.append("> " + b if b.strip() else ">")
            out.append("")
            continue
        out.append(lines[i])
        i += 1
    text = "\n".join(out)
    text = re.sub(r'<div class="formula"><img[^>]*src="([^"]+)"[^>]*></div>', r"![](\1)", text)
    return text


def build_book(meta, chapters, labs, articles):
    lab_names = {l["id"]: l["name"] for l in labs}
    out = []
    out.append("# 量化交易教程\n")
    out.append("> 从零建立可验证的交易系统 —— 基于开源项目 apachecn/quant-learning 全站资料重构\n")
    out.append(f"> 版本：1.0 · 构建日期：{datetime.date.today().isoformat()} · 语言：简体中文\n")
    out.append("\n---\n")
    out.append("## 写在前面\n")
    out.append(
        "市面上大多数量化教程有两个毛病：一是把指标当圣杯，列一堆公式却不告诉你它们什么时候失效；"
        "二是把回测当提款机，给你一条漂亮的净值曲线，却不提未来函数、幸存者偏差和交易成本。\n\n"
        "这本教程试图反着来。我们把量化交易拆成五个阶段：**建立直觉 → 学会度量 → 搭建策略 → 组合与进阶 → 走向实盘**。"
        "每一章都回答三个问题：这个概念解决什么问题？它什么时候会骗你？你该怎么亲手验证它？\n\n"
        "教程的全部素材来自 apachecn/quant-learning 收录的 236 篇中文量化文章。这些文章写于 2015—2016 年，"
        "带着鲜明的时代印记：优矿（Uqer）平台的旧 API、2015 年股灾前后的行情、大量「跑出漂亮曲线」的尝试。"
        "我们没有照抄它们的结论，而是保留其方法与数据口径，并补上今天必须补的一课——**怀疑与验证**。"
        "书中会反复出现「原文怎么做、问题在哪、今天怎么做」的对照。\n"
    )
    out.append("\n### 怎么用这本书\n")
    out.append(
        "1. **不要只读**。每章至少动手一次：跑一段代码，或打开配套网站里的互动实验拖一拖参数。\n"
        "2. **先看结论，再读推导**。每章开头有「学完能够」，结尾有「带走这几句话」，中间才是细节。\n"
        "3. **把错误当成教材**。章节测验做错的题，比答对的题有价值。\n"
        "4. **配套网站**：`site/index.html`，双击即可离线打开。里面有学习地图、8 个策略实验室、闯关测验与全站资料索引。\n"
    )
    out.append("\n### 目录\n")
    for m in meta:
        out.append(f"- 第 {m['n']:02d} 章　{m['title']}")
    out.append("- 附录 A　全站资料索引（236 篇）")
    out.append("- 附录 B　公式与指标速查")
    out.append("\n---\n")

    for m in meta:
        out.append(f"\n\n# 第 {m['n']:02d} 章　{m['title']}\n")
        out.append(f"> {m.get('subtitle','')}\n\n")
        if m.get("objectives"):
            out.append("**学完这一章，你应该能够：**\n")
            for o in m["objectives"]:
                out.append(f"- {o}")
            out.append("")
        body = m["html"] if "html" in m else ""
        # 从站点 HTML 反向取 Markdown 不现实；这里改用原始 md 文件
        p = os.path.join(CONTENT, m["id"] + ".md")
        with open(p, encoding="utf-8") as f:
            md = f.read()

        def labnote(mo):
            lid = mo.group(1)
            return f"\n> 🧪 **互动实验 · {lab_names.get(lid, lid)}**：打开配套网站对应章节，拖动参数亲手验证。\n"

        def formulanote(mo):
            tex = mo.group(1).strip()
            img = mathrender.render_formula(tex).replace('src="assets/formulas/', 'src="site/assets/formulas/')
            return "\n" + img + "\n"

        md = re.sub(r"^\[\[lab:([a-z0-9-]+)\]\]$", labnote, md, flags=re.M)
        md = re.sub(r"^\$\$(.+?)\$\$$", formulanote, md, flags=re.M)
        out.append(bookify(md))
        if m.get("takeaways"):
            out.append("\n> **💡 带走这几句话**\n>\n")
            for t in m["takeaways"]:
                out.append(f"> - {t}")
            out.append("\n")
        out.append("\n---\n")

    # 附录 A
    out.append("\n\n# 附录 A　全站资料索引\n")
    out.append("源项目共 236 个 Markdown 文件：177 篇有正文的文章 + 59 个栏目页/占位页。"
               "下表按主题分组索引有正文的文章；栏目页集中列在最后，便于对照原站目录。\n")
    out.append("原文链接：https://github.com/apachecn/quant-learning/tree/master/docs\n")
    cats = {}
    stubs = []
    for a in articles:
        if a.get("stub"):
            stubs.append(a)
            continue
        cats.setdefault(a.get("category") or "其他", []).append(a)
    for cat in sorted(cats, key=lambda c: -len(cats[c])):
        out.append(f"\n## {cat}（{len(cats[cat])} 篇）\n")
        out.append("| 文章 | 一句话 | 难度 |")
        out.append("| --- | --- | --- |")
        for a in cats[cat]:
            title = (a.get("title") or "").replace("|", "｜")
            one = (a.get("one_line") or "").replace("|", "｜")
            out.append(f"| [{title}](https://github.com/apachecn/quant-learning/blob/master/docs/{a['file']}) | {one} | {a.get('difficulty','')} |")

    out.append(f"\n## 栏目页与占位（{len(stubs)} 个）\n")
    out.append("这些文件只有标题或目录，没有正文，通常对应原站的「部分/章节」导航页。\n")
    out.append("| 文件 | 标题 |")
    out.append("| --- | --- |")
    for a in stubs:
        title = (a.get("title") or "").replace("|", "｜")
        out.append(f"| [{a['file']}](https://github.com/apachecn/quant-learning/blob/master/docs/{a['file']}) | {title} |")

    # 附录 B
    out.append("\n\n# 附录 B　公式与指标速查\n")
    out.append(open(os.path.join(CONTENT, "appendix_formulas.md"), encoding="utf-8").read())

    txt = "\n".join(out)
    with open(os.path.join(ROOT, "量化交易教程.md"), "w", encoding="utf-8") as f:
        f.write(txt)
    print(f"book: {len(txt)} chars")
    build_book_html(txt)


BOOK_CSS = """
:root{--ink:#1c2333;--muted:#5b6478;--line:#dcd4c4;--accent:#b45309;--bg:#f8f4ea}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--ink);
  font-family:"Songti SC","Noto Serif SC","Source Han Serif SC","STSong",serif;
  font-size:16px;line-height:1.95}
main{max-width:820px;margin:0 auto;padding:60px 26px 90px}
h1{font-size:30px;line-height:1.35;margin:2.4em 0 .6em;padding-top:.6em;border-top:1px solid var(--line)}
h1:first-child{border-top:none;margin-top:0}
h2{font-size:22px;margin:1.8em 0 .5em;color:#7c2d12}
h3{font-size:17.5px;margin:1.5em 0 .4em}
p{margin:0 0 1em}
blockquote{margin:1.2em 0;padding:10px 16px;border-left:3px solid var(--accent);
  background:#f1e8d6;color:#3f4658;font-size:14.5px;border-radius:0 8px 8px 0}
blockquote p:last-child{margin:0}
code{font-family:Consolas,"Courier New",monospace;font-size:.86em;background:#eee6d5;padding:.12em .35em;border-radius:4px}
pre{background:#1d2433;color:#e7ecf7;padding:15px 17px;border-radius:8px;overflow:auto;font-size:13px;line-height:1.7}
pre code{background:none;color:inherit;padding:0}
table{width:100%;border-collapse:collapse;margin:1.3em 0;font-size:13.5px;font-family:system-ui,sans-serif}
th,td{border:1px solid var(--line);padding:7px 10px;text-align:left;vertical-align:top}
th{background:#efe7d6}
img{max-width:100%;height:auto;display:block;margin:1.2em auto}
.mathinline{height:1.1em;width:auto;display:inline-block;vertical-align:-.2em;margin:0 .08em}
hr{border:none;border-top:1px solid var(--line);margin:2.6em 0}
a{color:#9a3412}
ul,ol{padding-left:1.5em}
li{margin:.3em 0}
.cover{text-align:center;padding:80px 0 40px}
.cover h1{font-size:40px;border:none;margin:0 0 .2em;padding:0}
.cover p{color:var(--muted)}
@media print{
  body{background:#fff;font-size:12.5px}
  main{max-width:none;padding:0}
  h1{page-break-before:always}
  h1:first-of-type{page-break-before:auto}
  pre,table,blockquote{page-break-inside:avoid}
  a{color:inherit;text-decoration:none}
}
"""


def build_book_html(md_text: str):
    body = render(md_text).replace('src="assets/formulas/', 'src="site/assets/formulas/')
    html_doc = f"""<!DOCTYPE html>
<html lang="zh-CN"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>量化交易教程</title>
<style>{BOOK_CSS}</style></head>
<body><main>{body}</main></body></html>"""
    with open(os.path.join(ROOT, "量化交易教程.html"), "w", encoding="utf-8") as f:
        f.write(html_doc)
    print(f"book html: {len(html_doc)} chars")


if __name__ == "__main__":
    main()
