"""Fetch public metadata only. No Supabase credentials needed for this module."""

import os
import hashlib
import io
import json
import re
import subprocess

import zipfile

from email.utils import parsedate_to_datetime
from urllib.parse import quote_plus, urlsplit, urljoin
from defusedxml import ElementTree as ET

import openpyxl

WARN = "https://edd.ca.gov/siteassets/files/jobs_and_training/warn/warn_report1.xlsx"
WARN_PAGE = "https://edd.ca.gov/warn"
WIRE = "https://www.prnewswire.com/rss/news-releases-list.rss"
NEWS = "https://news.google.com/rss/search?q={}&hl=en-US&gl=US&ceid=US:en"
# Direct issuers only. Never substitute parent companies or joint venture partners.
CIKS = {
    "Roku": 1428439,
    "Figma": 1579878,
    "FIGS": 1846576,
    "Match Group": 891103,
    "MediaAlpha": 1818383,
    "Rexford Industrial": 1571283,
    "Rocket Lab": 1819994,
    "SpaceX": 1181412,
    "The Trade Desk": 1671933,
    "Veeva Systems": 1393052,
    "Viant Technology": 1828791,
    "ZipRecruiter": 1617553,
}
ALIASES = {
    "Anduril Industries": ["Anduril"],
    "Holthouse (HCVT)": ["HCVT"],
    "SpaceX": ["Space Exploration Technologies"],
    "PlayStation Global": ["PlayStation"],
    "Rexford Industrial": ["Rexford Industrial Realty"],
    "The Trade Desk": ["Trade Desk"],
    "ICEYE US": ["ICEYE US"],
    "Vast": ["Vast Space"],
    "LA28": ["LA 28"],
}
# Require extra context even for candidates. No RSS mention is a verified signal.
CONTEXT = {
    "Vast": "space|haven|orbital",
    "Plug": "plug motors|plugmotors|used ev",
    "Complex": "complex networks|complexcon|complex media|streetwear",
    "Point B": "consulting|consultancy",
    "FIGS": "scrubs|apparel|nyse",
    "RPA": "advertising|agency",
    "Outpost": "spacecraft|satellite|space tech",
    "Reformation": "fashion|apparel|clothing",
    "Hadrian": "manufacturing|defense|aerospace",
    "Quick Release": "automotive|engineering",
    "Compa": "compensation|pay data",
    "Certified Group": "laboratory|food safety",
    "Olsson": "engineering|consulting",
    "Aprio": "accounting|tax|advisory",
    "Aventon": "bikes|ebike|e-bike",
    "Lightspark": "bitcoin|payments",
    "CX2": "defense|electronic warfare",
    "LA28": "olympic|paralympic|games",
    "Tenant Inc.": "self storage|self-storage",
    "Sound Ventures": "venture capital|kutcher",
    "General Galactic": "fuel|space",
    "FieldAI": "robot",
    "Scale AI": "alexandr|meta|data label|scale ai inc",
}


def digest(value):
    return hashlib.sha256(
        json.dumps(value, sort_keys=True, ensure_ascii=False).encode()
    ).hexdigest()


def norm(s):
    return " ".join(re.findall(r"[a-z0-9]+", s.casefold()))


def names(company):
    return [company, *ALIASES.get(company, [])]


def match(company, title):
    words = " " + norm(title) + " "
    return any(" " + norm(n) + " " in words for n in names(company)) and bool(
        re.search(CONTEXT.get(company, ""), title, re.I)
    )


def search(company, press=False):
    term = (
        ALIASES.get(company, [company])[0]
        if company in ("Holthouse (HCVT)", "PlayStation Global")
        else company
    )
    term = term.strip("[]")
    if press:
        term = f'"{term}" (site:prnewswire.com OR site:businesswire.com OR site:globenewswire.com)'
    return NEWS.format(quote_plus(term))


def fetch(url, contact=None):
    # No cookies, local curl configuration, secrets or credentials on public requests.
    agent = "HydraStack-Atlas/1.0 " + (
        contact or "https://github.com/jacqueathon/Stella-Zhang"
    )
    return subprocess.run(
        [
            "curl",
            "-q",
            "-fsSL",
            "--proto",
            "=https",
            "--max-redirs",
            "3",
            "--max-time",
            "45" if url.startswith("https://edd.ca.gov/") else "20",
            "--max-filesize",
            "10000000",
            "-A",
            agent,
            url,
        ],
        check=True,
        capture_output=True,
        env={
            k: v
            for k, v in os.environ.items()
            if k.lower()
            in (
                "https_proxy",
                "http_proxy",
                "no_proxy",
                "path",
                "curl_ca_bundle",
                "ssl_cert_file",
            )
        },
    ).stdout


def item(company, kind, feed, url, title, published, meta):
    if not title or urlsplit(url).scheme != "https" or not urlsplit(url).hostname:
        raise ValueError("bad metadata")
    return dict(
        company=company,
        kind=kind,
        feed=feed,
        url=url,
        title=title,
        published=published,
        meta=meta,
    )


def rss(data, companies, feed, press=False):
    if b"<!DOCTYPE" in data.upper() or b"<!ENTITY" in data.upper():
        raise ValueError("DTD")
    root = ET.fromstring(data)
    if root.find("channel") is None:
        raise ValueError("not RSS")
    for row in root.findall("channel/item"):
        source = row.findtext("source") or ""
        title = (row.findtext("title") or "").removesuffix(" - " + source).strip()
        url = row.findtext("link") or ""
        provider = urlsplit(
            row.find("source").get("url", "") if row.find("source") is not None else url
        ).hostname
        wire = any(
            provider == h or (provider or "").endswith("." + h)
            for h in ("prnewswire.com", "businesswire.com", "globenewswire.com")
        )
        if press and not wire:
            continue
        for company in companies:
            if (
                match(company, title)
                and url.startswith("https://")
                and len(url.encode()) <= 2000
            ):
                date = (
                    parsedate_to_datetime(row.findtext("pubDate")).isoformat()
                    if row.findtext("pubDate")
                    else None
                )
                yield item(
                    company,
                    "press_release" if wire else "news",
                    feed,
                    url,
                    title,
                    date,
                    {"publisher": source or provider, "match": "headline"},
                )


def legal(name):
    return re.sub(r"( (inc|llc|corporation|corp|ltd|incorporated))+$", "", norm(name))


def report_url(page):
    # Only accept a single EDD-hosted workbook from the official WARN directory.
    links = set()
    for href in re.findall(
        r"""href\s*=\s*["']([^"']+)["']""", page.decode("utf-8", "replace"), re.I
    ):
        url = urljoin(WARN_PAGE, href)
        if re.fullmatch(
            r"https://edd[.]ca[.]gov/siteassets/files/jobs_and_training/warn/[a-z0-9_-]+[.]xlsx",
            url,
            re.I,
        ):
            links.add(url)
    if len(links) != 1:
        raise ValueError("Missing or ambiguous WARN report link")
    return links.pop()


def warn(data, companies, url=WARN):
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        if sum(f.file_size for f in z.infolist()) > 32000000:
            raise ValueError("expanded file too large")
    workbook = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
    try:
        yield from _notices(workbook, companies, url)
    finally:
        workbook.close()


def _notices(workbook, companies, url):
    sheet = next(
        s for s in workbook if s.title.strip().lower() == "detailed warn report"
    )
    rows = iter(sheet.values)
    headers = next([norm(str(x)) for x in row] for row in rows if "Company" in row)
    keys = [
        "company",
        "notice date",
        "effective date",
        "address",
        "county parish",
        "layoff closure",
        "no of employees",
    ]
    ix = [headers.index(k) for k in keys]
    employers = {}
    for c in companies:
        for name in names(c):
            employers.setdefault(legal(name), set()).add(c)
    count_rows = 0
    for row in rows:
        employer, notice, effective, address, county, action, count = (
            row[i] for i in ix
        )
        if not employer or not notice:
            continue
        count_rows += 1
        matches = employers.get(legal(str(employer)), set())
        if len(matches) != 1:
            continue
        key = digest([employer, str(notice), address])
        meta = dict(
            employer=employer,
            notice=str(notice)[:10],
            effective=str(effective)[:10],
            county=county,
            action=action,
            employees=count,
        )
        yield item(
            next(iter(matches)),
            "layoff_notice",
            url,
            url + "#notice-" + key,
            f"{employer} | California WARN | {action} | {county}",
            None,
            meta,
        )
    if not count_rows:
        raise ValueError("No populated WARN notices")
    print(f"California WARN: parsed {count_rows} populated rows", flush=True)


def sec_url(company):
    return f"https://data.sec.gov/submissions/CIK{CIKS[company]:010}.json"


def filings(data, company):
    body = json.loads(data)
    cik = CIKS[company]
    if int(body["cik"]) != cik:
        raise ValueError("issuer mismatch")
    rows = body["filings"]["recent"]
    for i, form in enumerate(rows["form"]):
        if form.removesuffix("/A") not in ("10-K", "10-Q", "8-K", "6-K", "20-F", "S-1"):
            continue
        accession = rows["accessionNumber"][i]
        if not re.fullmatch(r"\d{10}-\d{2}-\d{6}", accession):
            raise ValueError("invalid accession")
        url = f"https://www.sec.gov/Archives/edgar/data/{cik}/{accession.replace('-','')}/{accession}-index.htm"
        day = rows["filingDate"][i]
        yield item(
            company,
            "filing",
            sec_url(company),
            url,
            f"{body['name']} | {form} | {day}",
            rows["acceptanceDateTime"][i] or None,
            dict(cik=cik, form=form, filed=day, accession=accession),
        )
