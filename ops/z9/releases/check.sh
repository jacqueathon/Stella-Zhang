set -eu
python3 -B build.py
python3 -B -m unittest -b test_release
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
cp worker/*.py "$tmp/"
cd "$tmp"
echo '{"SpaceX":{"date":"2026-12-24","source":"Test","scope":"engineer","fact":"Test fixture","outlook":"Test","url":"https://example.org"}}' > notes.json
python3 -B -m unittest -b test_story
