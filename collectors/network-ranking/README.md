# Networking AI lead ratings

Jordan's local model rates each public role (title, company and topic) from 0 to 3 against nine career fields. The website uses a rating of 2 or 3 as one signal when it ranks a student's leads. The model never receives names, links, schools or student data. Matching a role to a student happens in the student's browser.

From the repository root, with Ollama running:

    ollama list
    $env:HYDRA_NETWORK_MODEL = 'exact:tag'
    py -3 collectors/network-ranking/rank.py check
    py -3 collectors/network-ranking/rank.py rank

`check` tries seven roles with obvious answers. `rank` repeats that check, reads the directory's public sources, asks twice per role and keeps the lower score. It writes `dist/lead-ratings.mjs` and can be interrupted and run again. Nothing is uploaded. Review the file, then open a pull request to publish it. `--limit 10` tries a few roles first.

A role that changes title or employer loses its rating until the next run. Roles that are only in the hosted directory, such as past event speakers no longer listed at the source, stay unrated and are ranked by the other signals. To remove all AI ratings, restore the empty `dist/lead-ratings.mjs`.
