"""Build a portable semantic search index from public listings, never customer records."""
import argparse
import json
from pathlib import Path
import re

from research.boards import BOARDS, CACHE, collect, now, write_json

ROOT = Path(__file__).resolve().parents[1]
OUTPUT = ROOT / "dist" / "career-model.json"
SKILLS = ("sql", "python", "excel", "tableau", "power bi", "looker", "forecasting",
          "financial modeling", "financial analysis", "data analysis", "statistics",
          "machine learning", "salesforce", "accounting", "budgeting", "campaigns",
          "google analytics", "project management", "javascript", "java", "aws", "figma",
          "product management", "customer insights", "communication", "leadership")
SKILL_PATTERN = re.compile(r"\b(?:" + "|".join(map(re.escape, SKILLS)) + r")\b", re.I)


def train(rows, sources):
    from sklearn.decomposition import TruncatedSVD
    from sklearn.feature_extraction.text import TfidfVectorizer
    from sklearn.preprocessing import normalize
    from threadpoolctl import threadpool_limits

    # Learn relationships between terms across this batch of postings (latent semantic analysis).
    documents, jobs = [], []
    for row in rows:
        title, body = row["title"], row["description"]
        # Discard long EEO/benefits footers and avoid repeating boilerplate in the index.
        excerpt = re.split(r"(?i)\b(?:equal opportunity employer|compensation and benefits|"
                           r"our benefits|pay transparency)\b", body)[0][:6500]
        skills = sorted({s.lower() for s in SKILL_PATTERN.findall(title + " " + excerpt)})
        documents.append((title + " ") * 8 + " ".join(skills) + " " + excerpt)
        jobs.append({**{k: v for k, v in row.items() if k != "description"}, "skills": skills})
    if not jobs:
        return dict(version=1, built=now().isoformat(), jobs=[], terms={}, sources=sources)
    with threadpool_limits(limits=2):
        encoder = TfidfVectorizer(stop_words="english", sublinear_tf=True, max_df=0.92 if len(jobs)>10 else 1.0,
                                  min_df=5 if len(jobs)>100 else 1,
                                  max_features=3500, token_pattern=r"(?u)\b[a-z][a-z0-9]{1,}\b")
        matrix = encoder.fit_transform(documents)
        model = TruncatedSVD(n_components=min(40, len(jobs), matrix.shape[1]), random_state=17)
        vectors = normalize(model.fit_transform(matrix))
    for job, vector in zip(jobs, vectors):
        job["v"] = (vector * 10000).round().astype(int).tolist()
    terms = {word: (model.components_[:, i] * encoder.idf_[i] * 10000).round().astype(int).tolist()
             for word, i in encoder.vocabulary_.items()}
    return dict(version=1, built=now().isoformat(), terms=terms, jobs=jobs, sources=sources)


def run(offline=False, output=OUTPUT):
    rows, sources = collect(refresh=not offline)
    if not any(s["checked"] for s in sources):
        raise RuntimeError("No recent boards. Kept previous index; expired jobs are hidden.")
    index = train(rows, sources)
    # Deliver a self-contained preview that also works directly from disk.
    template = (ROOT / "research/preview.html").read_text(encoding="utf-8")
    code = (ROOT / "dist/career-research.mjs").read_text(encoding="utf-8")
    model = dict(version=1, terms=index["terms"], boards=BOARDS, skills=SKILLS)
    if not model["terms"]:
        raise RuntimeError("No training data. Retained previous search model.")
    write_json(output, model)
    payload = json.dumps(model, separators=(",", ":")).replace("<", "\\u003c")
    preview = output.with_name("research-preview.html")
    temp = preview.with_suffix(".html.tmp")
    temp.write_text(template.replace("__CAREER_CODE__", code).replace("__CAREER_DATA__", payload),
                    encoding="utf-8")
    temp.replace(preview)
    readback = json.loads(output.read_text(encoding="utf-8"))
    if readback != json.loads(json.dumps(model)):
        raise RuntimeError("Published index did not match the generated data")
    summary = {k: index[k] for k in ("built", "sources")}
    summary["listings"] = len(rows)
    summary["boardsWithErrors"] = [s["company"] for s in sources if s["error"]]
    write_json(CACHE / "status.json", summary)
    print(json.dumps(summary))
    return index


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("--offline", action="store_true", help="Train from recent cached boards only")
    args = cli.parse_args()
    run(args.offline)
