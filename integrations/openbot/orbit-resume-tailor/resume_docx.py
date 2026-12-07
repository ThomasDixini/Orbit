"""Renders a resume into a copy of the candidate's own Word template.

The template keeps its header (name, contacts), styles, numbering and page setup. The rest of the body is
rebuilt from the resume, each paragraph borrowing the paragraph and run formatting of a "prototype"
paragraph of the template: the section heading, a job bullet, and so on.
"""

from __future__ import annotations

import html
import re
import zipfile
from dataclasses import dataclass
from pathlib import Path

from resume_content import Entry, Resume, TemplateLayout

DOCUMENT = "word/document.xml"
RELATIONSHIPS = "word/_rels/document.xml.rels"
HYPERLINK_TYPE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink"
PARAGRAPH = re.compile(r"<w:p[ >].*?</w:p>", re.S)
RUN = re.compile(r"<w:r[ >].*?</w:r>", re.S)
SEGMENT = re.compile(r"\*\*(.+?)\*\*|\[([^\]]+)\]\(([^)]+)\)", re.S)
HYPERLINK_STYLE = '<w:rStyle w:val="Hyperlink"/>'
RUN_PROPERTIES_OPEN = "<w:rPr>"
# Space between sections, as the template's blank lines before each heading gave.
SECTION_GAP_TWIPS = "240"


@dataclass(frozen=True)
class Prototype:
    """The formatting a kind of paragraph copies from the template."""

    paragraph_properties: str
    plain_run: str
    bold_run: str

    @staticmethod
    def of(paragraph: str) -> "Prototype":
        """Reads the paragraph properties and the run properties of a template paragraph.

        The plain run is the paragraph's first non-bold run (its first run when all are bold). The bold run
        is the plain run made bold: a bold run of the template can be another kind of text that shares the
        paragraph, such as the next section's heading, with another size.

        >>> Prototype.of('<w:p><w:r><w:rPr><w:sz w:val="18"/></w:rPr><w:t>X</w:t></w:r></w:p>').bold_run
        '<w:rPr><w:b/><w:bCs/><w:sz w:val="18"/></w:rPr>'
        """
        properties = re.search(r"<w:pPr>.*?</w:pPr>", paragraph, re.S)
        run_properties = [_run_properties(run) for run in RUN.findall(paragraph) if "<w:t" in run]
        plain = next((rpr for rpr in run_properties if "<w:b/>" not in rpr), None)
        plain = plain or next(iter(run_properties), "<w:rPr></w:rPr>")
        return Prototype(properties.group(0) if properties else "", plain, _with_bold(plain))


class DocxTemplate:
    """The candidate's Word file, read once, rendered many times."""

    def __init__(self, path: Path, layout: TemplateLayout) -> None:
        with zipfile.ZipFile(path) as archive:
            self._parts = {name: archive.read(name) for name in archive.namelist() if not name.endswith("/")}
        document = self._parts[DOCUMENT].decode("utf-8")
        paragraphs = PARAGRAPH.findall(document)
        self._head, self._tail = _split_body(document)
        self._header = "".join(paragraphs[: layout["headerParagraphs"]])
        self._prototypes = {kind: Prototype.of(paragraphs[index]) for kind, index in layout["prototypes"].items()}

    def render(self, resume: Resume, output: Path) -> None:
        """Writes the resume as a new .docx at `output`, leaving the template untouched.

        >>> template.render(tailored_resume, Path("out/Thomas - Acme.docx"))  # doctest: +SKIP
        """
        links = _Links(self._parts[RELATIONSHIPS].decode("utf-8"))
        body = _Body(self._prototypes, links)
        document = self._head + self._header + body.of(resume) + self._tail
        parts = {**self._parts, DOCUMENT: document.encode("utf-8"), RELATIONSHIPS: links.xml().encode("utf-8")}
        output.parent.mkdir(parents=True, exist_ok=True)
        with zipfile.ZipFile(output, "w", zipfile.ZIP_DEFLATED) as archive:
            for name, content in parts.items():
                archive.writestr(name, content)


class _Body:
    """Builds the paragraphs below the header, section by section."""

    def __init__(self, prototypes: dict[str, Prototype], links: "_Links") -> None:
        self._prototypes = prototypes
        self._links = links

    def of(self, resume: Resume) -> str:
        titles = resume.section_titles
        parts = [self._heading(titles["summary"], first=True), self._paragraph("summary", resume.summary)]
        parts += [self._heading(titles["experience"]), *map(self._job, resume.experience)]
        parts.append(self._paragraph("techStack", f"**{resume.tech_stack_label}** {', '.join(resume.tech_stack)}."))
        if resume.projects:
            parts += [self._heading(titles["projects"]), *map(self._project, resume.projects)]
        parts += [self._heading(titles["education"]), *(self._paragraph("educationItem", t) for t in resume.education)]
        return "".join(parts)

    def _heading(self, title: str, first: bool = False) -> str:
        prototype = self._prototypes["sectionHeading"]
        properties = prototype.paragraph_properties if first else _with_space_before(prototype.paragraph_properties)
        return _paragraph(properties, self._runs(prototype, f"**{title}**"))

    def _job(self, entry: Entry) -> str:
        parts = [self._paragraph("experienceHeading", entry.heading)]
        if entry.description:
            parts.append(self._paragraph("experienceDescription", entry.description))
        return "".join(parts + [self._paragraph("experienceBullet", b.text) for b in entry.bullets])

    def _project(self, entry: Entry) -> str:
        heading = f"[{entry.heading}]({entry.url})" if entry.url else entry.heading
        parts = [self._paragraph("projectHeading", heading)]
        return "".join(parts + [self._paragraph("projectBullet", b.text) for b in entry.bullets])

    def _paragraph(self, kind: str, text: str) -> str:
        prototype = self._prototypes[kind]
        return _paragraph(prototype.paragraph_properties, self._runs(prototype, text))

    def _runs(self, prototype: Prototype, text: str) -> str:
        runs: list[str] = []
        position = 0
        for match in SEGMENT.finditer(text):
            runs.append(_run(prototype.plain_run, text[position : match.start()]))
            runs.append(self._segment(prototype, match))
            position = match.end()
        runs.append(_run(prototype.plain_run, text[position:]))
        return "".join(runs)

    def _segment(self, prototype: Prototype, match: re.Match[str]) -> str:
        if match.group(1) is not None:
            return _run(prototype.bold_run, match.group(1))
        relationship = self._links.id_for(match.group(3))
        link_run = _run(_with_hyperlink_style(prototype.plain_run), match.group(2))
        return f'<w:hyperlink r:id="{relationship}" w:history="1">{link_run}</w:hyperlink>'


class _Links:
    """The document's relationships, gaining one for each new link target."""

    def __init__(self, xml: str) -> None:
        self._xml = xml
        self._ids = {target: rid for rid, target in re.findall(r'Id="(rId\d+)"[^>]*Target="([^"]+)"', xml)}
        self._next = max((int(n) for n in re.findall(r'Id="rId(\d+)"', xml)), default=0) + 1

    def id_for(self, target: str) -> str:
        """The relationship id of an external link to `target`, adding one when there is none."""
        escaped = html.escape(target, quote=True)
        if escaped not in self._ids:
            self._ids[escaped] = f"rId{self._next}"
            self._next += 1
            relationship = f'<Relationship Id="{self._ids[escaped]}" Type="{HYPERLINK_TYPE}" Target="{escaped}" TargetMode="External"/>'
            self._xml = self._xml.replace("</Relationships>", relationship + "</Relationships>")
        return self._ids[escaped]

    def xml(self) -> str:
        return self._xml


def _split_body(document: str) -> tuple[str, str]:
    start = document.index("<w:body>") + len("<w:body>")
    end = document.rindex("<w:sectPr")
    return document[:start], document[end:]


def _paragraph(properties: str, runs: str) -> str:
    return f"<w:p>{properties}{runs}</w:p>"


def _run(properties: str, text: str) -> str:
    if not text:
        return ""
    return f'<w:r>{properties}<w:t xml:space="preserve">{html.escape(text, quote=False)}</w:t></w:r>'


def _run_properties(run: str) -> str:
    found = re.search(r"<w:rPr>.*?</w:rPr>", run, re.S)
    return found.group(0).replace(HYPERLINK_STYLE, "") if found else "<w:rPr></w:rPr>"


def _with_bold(run_properties: str) -> str:
    # The children of rPr have a fixed order: rStyle, rFonts, then b and bCs, then the rest.
    unbold = run_properties.replace("<w:b/>", "").replace("<w:bCs/>", "")
    anchor = re.search(r"<w:rFonts[^>]*/>", unbold) or re.search(r"<w:rStyle[^>]*/>", unbold)
    position = anchor.end() if anchor else len(RUN_PROPERTIES_OPEN)
    return unbold[:position] + "<w:b/><w:bCs/>" + unbold[position:]


def _with_hyperlink_style(run_properties: str) -> str:
    # rStyle must be the first child of rPr.
    return run_properties.replace(RUN_PROPERTIES_OPEN, RUN_PROPERTIES_OPEN + HYPERLINK_STYLE, 1)


def _with_space_before(properties: str) -> str:
    if "<w:spacing" in properties:
        return re.sub(r"<w:spacing(?![^>]*w:before=)", f'<w:spacing w:before="{SECTION_GAP_TWIPS}"', properties, count=1)
    spacing = f'<w:spacing w:before="{SECTION_GAP_TWIPS}"/>'
    return properties.replace(RUN_PROPERTIES_OPEN, spacing + RUN_PROPERTIES_OPEN, 1)
