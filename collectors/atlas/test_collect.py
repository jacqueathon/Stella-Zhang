import io
import json
import unittest
from datetime import datetime, timezone

import openpyxl
from collect import collect, recent
from feeds import filings, match, rss, warn, search


class AtlasTests(unittest.TestCase):
    def test_context(self):
        self.assertFalse(match("Vast", "Vast new opportunities"))
        self.assertFalse(match("Plug", "Plug Power raises capital"))
        self.assertFalse(match("Compa", "New compensation company"))
        self.assertTrue(match("Vast", "Vast builds Haven space station"))
        self.assertTrue(match("SpaceX", "Space Exploration Technologies Corp."))

    def test_press_and_news(self):
        url = search("Roku", True)
        xml = b'<rss><channel><item><title>Roku news - Wire</title><source url="https://www.businesswire.com">Wire</source><link>https://news.google.com/a</link></item></channel></rss>'
        self.assertEqual(
            list(rss(xml, ["Roku"], url, True))[0]["kind"], "press_release"
        )
        self.assertFalse(
            list(
                rss(
                    xml.replace(b"businesswire.com", b"fakebusinesswire.com"),
                    ["Roku"],
                    url,
                    True,
                )
            )
        )
        self.assertFalse(list(rss(xml, ["Zoox"], url)))
        with self.assertRaises(ValueError):
            list(rss(b"<html/>", ["Roku"], url))

    def test_issuer(self):
        body = {
            "cik": 1428439,
            "name": "Roku",
            "filings": {
                "recent": {
                    "form": ["10-Q", "4"],
                    "accessionNumber": ["0001628280-26-068887"],
                    "filingDate": ["2026-11-06"],
                    "acceptanceDateTime": ["2026-11-06T21:18:24Z"],
                }
            },
        }
        rows = list(filings(json.dumps(body), "Roku"))
        self.assertEqual(len(rows), 1)
        self.assertIn("/1428439/000162828026068887/", rows[0]["url"])
        with self.assertRaises(ValueError):
            list(filings(json.dumps(body), "FIGS"))

    def test_warn(self):
        book = openpyxl.Workbook()
        sheet = book.active
        sheet.title = "Detailed WARN Report "
        sheet.append(
            [
                "County/Parish",
                "Notice\nDate",
                "Effective Date",
                "Company",
                "Layoff/Closure",
                "No. Of\nEmployees",
                "Address",
            ]
        )
        for firm in ["Roku, Inc.", "Roku Designs LLC"]:
            sheet.append(
                ["Orange", "2026-11-01", "2027-01-01", firm, "Closure", 27, "123 Main"]
            )
        buf = io.BytesIO()
        book.save(buf)
        rows = list(warn(buf.getvalue(), ["Roku"]))
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["meta"]["employees"], 27)
        self.assertIsNone(rows[0]["published"])

    def test_dates(self):
        a = {"url": "a", "published": "2026-11-01T00:00:00Z"}
        self.assertEqual(
            recent(
                [a, a, dict(a, url="b", published="2027-01-01T00:00:00Z")],
                datetime(2026, 12, 1, tzinfo=timezone.utc),
            ),
            [a],
        )

    def test_no_false_success(self):
        rows = list(
            collect(
                ["Roku", "Zoox"],
                "",
                read=lambda *args: ([], False),
                read_notices=lambda names: ([], False),
                pause=lambda s: None,
            )
        )
        self.assertEqual(len(rows), 8)
        self.assertEqual(
            [r["outcome"] for r in rows if r["channel"] == "filing"],
            ["no_contact", "unmapped"],
        )
        self.assertTrue(
            all(r["outcome"] == "error" for r in rows if r["channel"] != "filing")
        )

    def test_mixed_feed(self):
        def fixture(link, parser, *args):
            if "news.google.com" not in link:
                return [], True
            xml = b'<rss><channel><item><title>Roku announces product</title><source url="https://www.businesswire.com">Wire</source><link>https://news.google.com/a</link></item></channel></rss>'
            return list(parser(xml)), True

        data = list(
            collect(
                ["Roku"],
                "",
                read=fixture,
                pause=lambda _: None,
                read_notices=lambda names: ([], True),
            )
        )
        self.assertEqual([b["channel"] for b in data if b["items"]], ["press_release"])
        self.assertEqual(len({b["run"] for b in data}), 1)
