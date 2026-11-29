#!/usr/bin/env python3
"""Generate submission PDFs from the Markdown sources.

Plain, readable A4 documents with headings, bullets, tables and code blocks. No external assets.
"""

from __future__ import annotations

import re
from pathlib import Path

from fpdf import FPDF

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "out"

SOURCES = [
    ("docs/IDEA_BRIEF.md", "Idea-Brief.pdf", "Idea Brief"),
    ("docs/BUILD_SUMMARY.md", "Build-Summary.pdf", "Build Summary"),
    ("policy/POLICY_NOTE.md", "Policy-Note.pdf", "Policy Note"),
]

INLINE = [
    (re.compile(r"`([^`]+)`"), r"\1"),
    (re.compile(r"\*\*([^*]+)\*\*"), r"\1"),
    (re.compile(r"\*([^*]+)\*"), r"\1"),
    (re.compile(r"\[([^\]]+)\]\(([^)]+)\)"), r"\1 (\2)"),
]


def plain(text: str) -> str:
    text = text.replace("\u2014", "-").replace("\u2013", "-").replace("\u2192", "->")
    text = text.replace("\u2019", "'").replace("\u201c", '"').replace("\u201d", '"')
    text = text.replace("\u2265", ">=").replace("\u2264", "<=").replace("\u00b7", "-")
    for pattern, replacement in INLINE:
        text = pattern.sub(replacement, text)
    text = re.sub(r"[^\x20-\x7e]", " ", text)
    return re.sub(r"\s+", " ", text).strip()


class Doc(FPDF):
    def __init__(self, title: str):
        super().__init__(orientation="P", unit="mm", format="A4")
        self.doc_title = title
        self.set_auto_page_break(auto=True, margin=16)
        self.set_margins(16, 14, 16)
        self.alias_nb_pages()

    def footer(self):
        self.set_y(-12)
        self.set_font("Helvetica", "", 7)
        self.set_text_color(110, 116, 110)
        self.cell(
            0,
            4,
            plain(f"BharatScreen - {self.doc_title} - page {self.page_no()}/{self.pages_count}"),
            align="C",
        )


def render(source: Path, target: Path, title: str) -> None:
    lines = source.read_text(encoding="utf-8").splitlines()
    pdf = Doc(title)
    pdf.add_page()

    # Title block
    pdf.set_font("Helvetica", "B", 9)
    pdf.set_text_color(43, 91, 215)
    pdf.cell(0, 5, "BHARATSCREEN", new_x="LMARGIN", new_y="NEXT")
    pdf.set_text_color(20, 22, 15)

    in_code = False
    code: list[str] = []
    in_table = False
    table: list[list[str]] = []

    def flush_table() -> None:
        nonlocal in_table, table
        if not table:
            in_table = False
            return
        columns = max(len(row) for row in table)
        width = (pdf.w - 32) / max(columns, 1)
        pdf.set_font("Courier", "", 6.6)
        pdf.set_fill_color(244, 246, 243)
        for index, row in enumerate(table):
            if all(set(cell) <= set("-: ") for cell in row):
                continue
            pdf.set_font("Courier", "B" if index == 0 else "", 6.6)
            for cell in range(columns):
                value = plain(row[cell]) if cell < len(row) else ""
                limit = width - 2
                if pdf.get_string_width(value) > limit:
                    while value and pdf.get_string_width(value + "...") > limit:
                        value = value[:-1]
                    value = value.rstrip() + "..."
                pdf.cell(width, 4.2, value, border=0, fill=index == 0)
            pdf.ln(4.2)
        pdf.ln(1.5)
        table = []
        in_table = False

    for raw in lines:
        line = raw.rstrip()
        if line.startswith("```"):
            if in_code:
                pdf.set_font("Courier", "", 6.8)
                pdf.set_fill_color(240, 242, 238)
                for code_line in code:
                    pdf.multi_cell(
                        0, 3.4, plain(code_line) or " ", fill=True, new_x="LMARGIN", new_y="NEXT"
                    )
                pdf.ln(2)
                code = []
                in_code = False
            else:
                in_code = True
            continue
        if in_code:
            code.append(line)
            continue

        if line.startswith("|"):
            cells = [cell.strip() for cell in line.strip().strip("|").split("|")]
            table.append(cells)
            in_table = True
            continue
        if in_table:
            flush_table()

        if not line.strip():
            pdf.ln(1.8)
            continue
        if line.startswith("# "):
            text = plain(line[2:])
            if text.lower().startswith("bharatscreen"):
                pdf.ln(1)
            pdf.set_font("Helvetica", "B", 19)
            pdf.multi_cell(0, 8, text, new_x="LMARGIN", new_y="NEXT")
            pdf.ln(2)
            continue
        if line.startswith("## "):
            pdf.set_font("Helvetica", "B", 12.5)
            pdf.multi_cell(0, 6, plain(line[3:]), new_x="LMARGIN", new_y="NEXT")
            pdf.ln(1)
            continue
        if line.startswith("### "):
            pdf.set_font("Helvetica", "B", 10.5)
            pdf.multi_cell(0, 5.5, plain(line[4:]), new_x="LMARGIN", new_y="NEXT")
            pdf.ln(0.6)
            continue
        if line.startswith("> "):
            pdf.set_font("Helvetica", "I", 9)
            pdf.set_text_color(70, 78, 72)
            pdf.multi_cell(0, 5, plain(line[2:]), new_x="LMARGIN", new_y="NEXT")
            pdf.set_text_color(20, 22, 15)
            pdf.ln(1)
            continue
        if re.match(r"^[-*] ", line):
            pdf.set_font("Helvetica", "", 9)
            pdf.multi_cell(0, 4.8, "- " + plain(line[2:]), new_x="LMARGIN", new_y="NEXT")
            continue
        if re.match(r"^\d+\. ", line):
            pdf.set_font("Helvetica", "", 9)
            pdf.multi_cell(0, 4.8, plain(line), new_x="LMARGIN", new_y="NEXT")
            continue
        pdf.set_font("Helvetica", "", 9.4)
        pdf.multi_cell(0, 5.0, plain(line), new_x="LMARGIN", new_y="NEXT")

    if in_code and code:
        pdf.set_font("Courier", "", 6.8)
        for code_line in code:
            pdf.multi_cell(0, 3.4, plain(code_line) or " ", new_x="LMARGIN", new_y="NEXT")
    if in_table:
        flush_table()

    pdf.output(target)
    print(f"wrote {target.relative_to(ROOT)} ({target.stat().st_size / 1024:.0f} KB)")


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    for source, name, title in SOURCES:
        render(ROOT / source, OUT / name, title)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
