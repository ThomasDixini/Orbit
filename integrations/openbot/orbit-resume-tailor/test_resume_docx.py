"""Run with: python -m unittest discover -s integrations/openbot/orbit-resume-tailor"""

from __future__ import annotations

import tempfile
import unittest
import zipfile
from pathlib import Path

from resume_content import Bullet, Entry, Resume, TemplateLayout
from resume_docx import DocxTemplate, Prototype

SIZE = '<w:sz w:val="18"/>'


def paragraph(properties: str, *runs: str) -> str:
    return f"<w:p><w:pPr>{properties}</w:pPr>{''.join(runs)}</w:p>"


def run(text: str, bold: bool = False) -> str:
    rpr = f'<w:rPr><w:rFonts w:ascii="Verdana"/>{"<w:b/>" if bold else ""}{SIZE}</w:rPr>'
    return f"<w:r>{rpr}<w:t>{text}</w:t></w:r>"


class MiniTemplate:
    """A small Word file shaped like a real resume template: a header, then one paragraph per kind."""

    PARAGRAPHS = (
        paragraph("", run("Ana Lima", bold=True)),
        paragraph('<w:spacing w:after="40"/>', run("Section", bold=True)),
        paragraph('<w:spacing w:after="40"/>', run("Summary"), run("Next heading in another size", bold=True)),
        paragraph('<w:numPr><w:numId w:val="1"/></w:numPr>', run("Job", bold=True)),
        paragraph('<w:numPr><w:numId w:val="2"/></w:numPr>', run("Bullet"), run("bold", bold=True)),
    )

    def write(self, path: Path) -> Path:
        body = "".join(self.PARAGRAPHS) + '<w:sectPr><w:pgSz w:w="11906"/></w:sectPr>'
        document = f'<w:document xmlns:w="w" xmlns:r="r"><w:body>{body}</w:body></w:document>'
        relationships = '<Relationships><Relationship Id="rId1" Type="styles" Target="styles.xml"/></Relationships>'
        with zipfile.ZipFile(path, "w") as archive:
            archive.writestr("word/document.xml", document)
            archive.writestr("word/_rels/document.xml.rels", relationships)
            archive.writestr("word/styles.xml", "<w:styles/>")
        return path


LAYOUT = TemplateLayout(
    headerParagraphs=1,
    prototypes={
        "sectionHeading": 1, "summary": 2, "experienceHeading": 3, "experienceDescription": 2,
        "experienceBullet": 4, "techStack": 2, "projectHeading": 3, "projectBullet": 4, "educationItem": 4,
    },
)


def resume(projects: tuple[Entry, ...] = ()) -> Resume:
    job = Entry("acme", "Dev at Acme", (Bullet("b1", "Built **APIs** & tools"), Bullet("b2", "Second")))
    return Resume(
        {"summary": "Goal", "experience": "Experience", "projects": "Projects", "education": "Education"},
        "Backend dev", (job,), "Stack:", ("C#",), projects, ("[Courses](https://courses.test)",),
    )


class DocxTemplateTests(unittest.TestCase):
    def setUp(self) -> None:
        self._folder = tempfile.TemporaryDirectory()
        self.addCleanup(self._folder.cleanup)
        self.template = MiniTemplate().write(Path(self._folder.name) / "template.docx")

    def render(self, content: Resume) -> dict[str, str]:
        output = Path(self._folder.name) / "out" / "resume.docx"
        DocxTemplate(self.template, LAYOUT).render(content, output)
        with zipfile.ZipFile(output) as archive:
            return {name: archive.read(name).decode("utf-8") for name in archive.namelist()}

    def test_keeps_the_header_the_page_setup_and_the_other_parts(self) -> None:
        parts = self.render(resume())

        document = parts["word/document.xml"]
        self.assertIn(MiniTemplate.PARAGRAPHS[0], document)
        self.assertIn('<w:sectPr><w:pgSz w:w="11906"/></w:sectPr>', document)
        self.assertEqual(parts["word/styles.xml"], "<w:styles/>")

    def test_writes_the_bullets_in_order_with_the_bullet_numbering(self) -> None:
        document = self.render(resume())["word/document.xml"]

        bullet = '<w:pPr><w:numPr><w:numId w:val="2"/></w:numPr></w:pPr>'
        self.assertLess(document.index(bullet + "<w:r>"), document.index(">Second<"))
        self.assertLess(document.index(">Built <"), document.index(">Second<"))

    def test_escapes_text_and_makes_marked_text_bold(self) -> None:
        document = self.render(resume())["word/document.xml"]

        self.assertIn("<w:b/><w:bCs/>" + SIZE + '</w:rPr><w:t xml:space="preserve">APIs</w:t>', document)
        self.assertIn("&amp; tools", document)

    def test_adds_a_relationship_for_each_link(self) -> None:
        parts = self.render(resume())

        self.assertIn('Id="rId2"', parts["word/_rels/document.xml.rels"])
        self.assertIn('Target="https://courses.test"', parts["word/_rels/document.xml.rels"])
        self.assertIn('<w:hyperlink r:id="rId2"', parts["word/document.xml"])

    def test_leaves_out_the_projects_section_without_projects(self) -> None:
        document = self.render(resume())["word/document.xml"]

        self.assertNotIn(">Projects<", document)

    def test_spaces_every_section_heading_but_the_first(self) -> None:
        document = self.render(resume())["word/document.xml"]

        self.assertEqual(document.count('w:before="240"'), 2)


class PrototypeTests(unittest.TestCase):
    def test_bold_follows_the_plain_run_not_a_bold_run_of_another_size(self) -> None:
        prototype = Prototype.of(MiniTemplate.PARAGRAPHS[2])

        self.assertEqual(prototype.bold_run, f'<w:rPr><w:rFonts w:ascii="Verdana"/><w:b/><w:bCs/>{SIZE}</w:rPr>')

    def test_an_all_bold_paragraph_stays_bold(self) -> None:
        prototype = Prototype.of(MiniTemplate.PARAGRAPHS[3])

        self.assertIn("<w:b/>", prototype.plain_run)


if __name__ == "__main__":
    unittest.main()
