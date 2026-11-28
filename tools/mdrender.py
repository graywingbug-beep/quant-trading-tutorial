"""极简 Markdown 渲染器：为教程定制的 HTML 输出（无第三方依赖）。"""
import re
import html

MATH_RENDERER = None
MATH_INLINE = None


def inline(text: str) -> str:
    # 行内公式先占位，避免与行内代码 / 转义冲突
    maths = []

    def stash_math(m):
        maths.append(m.group(1))
        return f"\x01{len(maths)-1}\x01"

    if MATH_INLINE:
        text = re.sub(r"(?<!\$)\$([^$\n]+)\$(?!\$)", stash_math, text)

    # 保护行内代码
    codes = []

    def stash(m):
        codes.append(m.group(1))
        return f"\x00{len(codes)-1}\x00"

    text = re.sub(r"`([^`]+)`", stash, text)
    text = html.escape(text, quote=False)
    text = re.sub(r"\*\*([^*]+)\*\*", r"<strong>\1</strong>", text)
    text = re.sub(r"(?<!\*)\*([^*]+)\*(?!\*)", r"<em>\1</em>", text)
    text = re.sub(r"!\[([^\]]*)\]\(([^)]+)\)", r'<img src="\2" alt="\1">', text)
    text = re.sub(r"\[([^\]]+)\]\(([^)]+)\)", r'<a href="\2" target="_blank" rel="noopener">\1</a>', text)
    text = re.sub(r"\x00(\d+)\x00", lambda m: f"<code>{html.escape(codes[int(m.group(1))])}</code>", text)
    if maths:
        text = re.sub(r"\x01(\d+)\x01", lambda m: MATH_INLINE(maths[int(m.group(1))]), text)
    return text


def render(md: str) -> str:
    lines = md.replace("\r\n", "\n").split("\n")
    out, i, n = [], 0, len(lines)

    def flush_para(buf):
        if buf:
            out.append("<p>" + inline(" ".join(buf)) + "</p>")
            buf.clear()

    para = []
    while i < n:
        line = lines[i]
        s = line.strip()

        # 代码块
        if s.startswith("```"):
            flush_para(para)
            lang = s[3:].strip() or "text"
            i += 1
            buf = []
            while i < n and not lines[i].strip().startswith("```"):
                buf.append(lines[i])
                i += 1
            i += 1
            out.append(f'<pre data-lang="{html.escape(lang)}"><code>{html.escape(chr(10).join(buf))}</code></pre>')
            continue

        # 提示框
        if s.startswith(":::") and s != ":::":
            flush_para(para)
            kind = s[3:].strip().split()[0]
            header = s[3:].strip()[len(kind):].strip()
            i += 1
            buf = []
            while i < n and lines[i].strip() != ":::":
                buf.append(lines[i])
                i += 1
            i += 1
            body = render("\n".join(buf))
            tag = {"tip": "TIP", "warn": "WARN", "note": "NOTE", "math": "MATH"}.get(kind, kind.upper())
            title = f"<b>{html.escape(header)}</b>" if header else ""
            out.append(f'<div class="callout {kind}"><span class="tag">{tag}</span>{title}{body}</div>')
            continue

        # 公式块
        if s.startswith("$$") and s.endswith("$$") and len(s) > 4:
            flush_para(para)
            tex = s[2:-2].strip()
            if MATH_RENDERER:
                out.append(MATH_RENDERER(tex))
            else:
                out.append('<div class="formula">' + inline(tex) + "</div>")
            i += 1
            continue

        # 互动实验占位
        m = re.match(r"^\[\[lab:([a-z0-9-]+)\]\]$", s)
        if m:
            flush_para(para)
            out.append(f'<div class="widget" data-lab="{m.group(1)}"></div>')
            i += 1
            continue

        # 标题
        m = re.match(r"^(#{1,4})\s+(.*)$", s)
        if m:
            flush_para(para)
            lvl = len(m.group(1))
            out.append(f"<h{lvl}>{inline(m.group(2))}</h{lvl}>")
            i += 1
            continue

        # 分割线
        if s in ("---", "***"):
            flush_para(para)
            out.append("<hr>")
            i += 1
            continue

        # 表格
        if s.startswith("|") and i + 1 < n and re.match(r"^\|[\s:\-|]+\|$", lines[i + 1].strip()):
            flush_para(para)
            header = [c.strip() for c in s.strip("|").split("|")]
            i += 2
            rows = []
            while i < n and lines[i].strip().startswith("|"):
                rows.append([c.strip() for c in lines[i].strip().strip("|").split("|")])
                i += 1
            th = "".join(f"<th>{inline(c)}</th>" for c in header)
            trs = "".join("<tr>" + "".join(f"<td>{inline(c)}</td>" for c in r) + "</tr>" for r in rows)
            out.append(f'<div class="table-wrap"><table><thead><tr>{th}</tr></thead><tbody>{trs}</tbody></table></div>')
            continue

        # 引用
        if s.startswith("> "):
            flush_para(para)
            buf = []
            while i < n and lines[i].strip().startswith(">"):
                buf.append(lines[i].strip()[1:].strip())
                i += 1
            out.append("<blockquote>" + render("\n".join(buf)) + "</blockquote>")
            continue

        # 列表
        if re.match(r"^[-*]\s+", s) or re.match(r"^\d+\.\s+", s):
            flush_para(para)
            ordered = bool(re.match(r"^\d+\.\s+", s))
            tag = "ol" if ordered else "ul"
            items = []
            while i < n:
                cur = lines[i].strip()
                mm = re.match(r"^(?:[-*]|\d+\.)\s+(.*)$", cur)
                if not mm:
                    break
                items.append(mm.group(1))
                i += 1
                # 续行
                while i < n and lines[i].startswith("  ") and lines[i].strip() and not re.match(r"^(?:[-*]|\d+\.)\s+", lines[i].strip()):
                    items[-1] += " " + lines[i].strip()
                    i += 1
            out.append(f"<{tag}>" + "".join(f"<li>{inline(x)}</li>" for x in items) + f"</{tag}>")
            continue

        if not s:
            flush_para(para)
            i += 1
            continue

        para.append(s)
        i += 1

    flush_para(para)
    return "\n".join(out)
