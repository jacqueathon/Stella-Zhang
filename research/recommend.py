"""Read profile JSON from stdin and recheck shortlisted postings against their detail feeds."""
from concurrent.futures import ThreadPoolExecutor
import json
import subprocess
import sys
from urllib.request import Request, build_opener

from research.boards import BOARDS, NoRedirect, now, parse_date, valid_link, collect
from research.refresh import ROOT, train


def shortlist(profile, index):
    # Run the exact same scoring code as the account page; profile stays on stdin.
    script = """
    import fs from 'node:fs';
    import {recommend} from './dist/career-research.mjs';
    const input=JSON.parse(fs.readFileSync(0,'utf8'));
    process.stdout.write(JSON.stringify(recommend(input.index,input.query).map(({job:{v,excerpt,...job},reasons,cautions})=>
      ({...job,reasons,cautions}))));
    """
    skills = profile.get("skills", [])
    if isinstance(skills, str):
        skills = skills.split(",")
    query = {k:profile.get(k, profile.get(alias, "")) for k, alias in
             [("goal","career_goal"),("focus","career_focus"),("location","preferred_location"),
              ("graduation","graduation_month"),("roles","target_roles"),("industries","industries"),
              ("degree","degree"),("experience","experience"),("mode","work_mode"),
              ("opportunity","opportunity_type"),("availability","start_month")]}
    query["skills"] = skills
    result = subprocess.run(["node", "--input-type=module", "-e", script], cwd=ROOT,
                            input=json.dumps(dict(query=query,index=index)), capture_output=True, text=True,
                            encoding="utf-8", check=True, timeout=20)
    return json.loads(result.stdout)


def recheck(job):
    board, key = job["id"].split(":")
    if board not in BOARDS or not key.isdigit():
        return None
    url = f"https://boards-api.greenhouse.io/v1/boards/{board}/jobs/{key}"
    try:
        req = Request(url, headers={"User-Agent": "HydraStack-CareerResearch/1.0"})
        with build_opener(NoRedirect).open(req, timeout=12) as response:
            record = json.loads(response.read(1000000))
        deadline = parse_date(record.get("application_deadline"))
        if (str(record["id"]) == key and valid_link(board, key, record["absolute_url"])
                and record["absolute_url"] == job["url"]
                and " ".join(record["title"].split()) == job["title"]
                and (not deadline or deadline > now())):
            return {**job, "detailChecked":now().isoformat(), "evidence":url}
    except (OSError, KeyError, TypeError, ValueError):
        pass
    return None


def recommend(profile):
    rows, sources = collect()
    if not any(s["checked"] for s in sources):
        raise RuntimeError("No recent boards available")
    index = train(rows, sources)
    for job, row in zip(index["jobs"], rows):
        job["excerpt"] = row["description"][:6500]
    candidates = shortlist(profile, index)
    with ThreadPoolExecutor(max_workers=3) as pool:
        results = [item for item in pool.map(recheck, candidates) if item]
    return {"matches": results, "unconfirmed": len(candidates)-len(results), "sources": sources}


if __name__ == "__main__":
    print(json.dumps(recommend(json.load(sys.stdin)), indent=2))
