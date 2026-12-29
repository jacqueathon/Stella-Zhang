"""A small made-up Word resume, built without extra packages."""
from io import BytesIO
from zipfile import ZipFile

LINES = ["Jacqueathon Fixture", "Irvine, CA | a@example.test | (949) 555-0100", "EDUCATION", "UC Irvine\tSeptember 2023 - June 2027",
         "EXPERIENCE", "Corner Retail Store, Irvine, CA\tJanuary 2021 - December 2023", "Store Associate",
         "\u2022 Ran in-store campaigns and helped 80 customers a day", "\u2022 Trained 4 new cashiers", "SKILLS", "Marketing, Campaigns"]


def resume_docx():
    body = "".join("<w:p><w:r><w:t xml:space=\"preserve\">" + line.replace("&", "&amp;").replace("\t", "</w:t><w:tab/><w:t>") + "</w:t></w:r></w:p>" for line in LINES)
    out = BytesIO()
    with ZipFile(out, "w") as archive:
        archive.writestr("word/document.xml", '<?xml version="1.0" encoding="UTF-8"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main"><w:body>' + body + "</w:body></w:document>")
    return out.getvalue()
