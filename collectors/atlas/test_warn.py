import io
import subprocess
import unittest
from unittest.mock import Mock

import openpyxl
from collect import read_warn, warn_error
from feeds import WARN, WARN_PAGE, report_url


def workbook(populated=True):
    book = openpyxl.Workbook()
    sheet = book.active
    sheet.title = "Detailed WARN Report "
    sheet.append(
        [
            "County/Parish",
            "Notice Date",
            "Effective Date",
            "Company",
            "Layoff/Closure",
            "No. Of Employees",
            "Address",
        ]
    )
    if populated:
        sheet.append(
            [
                "Orange",
                "2026-11-01",
                "2027-01-01",
                "Roku Inc.",
                "Closure",
                27,
                "123 Main",
            ]
        )
    buf = io.BytesIO()
    book.save(buf)
    return buf.getvalue()


class WarnTests(unittest.TestCase):
    def test_transient_download_then_valid_zero(self):
        download = Mock(
            side_effect=[subprocess.CalledProcessError(28, "curl"), workbook()]
        )
        pause = Mock()
        self.assertEqual(read_warn(["Zoox"], download, pause), ([], True))
        pause.assert_called_once_with(5)

    def test_new_workbook_link(self):
        new = WARN.replace("report1", "report2")
        page = f'<a href="{new.removeprefix("https://edd.ca.gov")}">Latest report</a>'.encode()
        download = Mock(side_effect=[b"html", b"html", page, workbook()])
        rows, ok = read_warn(["Roku"], download, lambda _: None)
        self.assertTrue(ok)
        self.assertEqual(rows[0]["feed"], new)
        self.assertEqual(
            [call.args[0] for call in download.call_args_list],
            [WARN, WARN, WARN_PAGE, new],
        )

    def test_reject_foreign_or_ambiguous_links(self):
        foreign = WARN.replace("edd.ca.gov", "not-edd.ca.gov")
        for page in (
            f'<a href="{foreign}">',
            f'<a href="{WARN}"><a href="{WARN.replace("report1","report2")}">',
        ):
            with self.assertRaises(ValueError):
                report_url(page.encode())

    def test_empty_and_malformed_are_errors(self):
        download = Mock(side_effect=[b"bad", workbook(False), b"bad", b"bad", b"bad"])
        pauses = []
        self.assertEqual(read_warn(["Roku"], download, pauses.append), ([], False))
        self.assertEqual(pauses, [5, 20, 60])

    def test_redacted_diagnostics(self):
        err = subprocess.CalledProcessError(
            22,
            "secret",
            stderr=b"curl: (22) The requested URL returned error: 503 secret",
        )
        self.assertEqual(warn_error(err), "curl exit 22 HTTP 503")

    def test_independent_matrix_legs(self):
        from collect import collect
        from unittest.mock import patch

        read = Mock(return_value=([], True))
        notices = Mock(return_value=([], False))
        with patch.dict("os.environ", {"ATLAS_RUN_KEY": "test/1/1"}):
            rows = list(
                collect(["Zoox"], "", read=read, read_notices=notices, scope="warn")
            )
            read.assert_not_called()
            self.assertEqual(rows[0]["outcome"], "error")
            self.assertEqual(len(rows), 1)
            rows += list(
                collect(
                    ["Zoox"],
                    "",
                    read=read,
                    read_notices=notices,
                    scope="feeds",
                    pause=lambda _: None,
                )
            )
        notices.assert_called_once()
        self.assertEqual(len({r["run"] for r in rows}), 1)
        self.assertEqual(
            {r["channel"] for r in rows},
            {"layoff_notice", "press_release", "news", "filing"},
        )
