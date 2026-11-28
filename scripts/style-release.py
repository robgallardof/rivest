"""Add a Rivest-branded cover and section artwork to GitHub release notes."""
import argparse
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('notes', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('repository')
parser.add_argument('tag')
args = parser.parse_args()
original = args.notes.read_text(encoding='utf-8')
if '<!-- rivet-release-cover-v2 -->' in original:
    args.output.write_text(original, encoding='utf-8')
    raise SystemExit(0)
if '<!-- rivet-release-cover -->' in original:
    offset = original.find('\n## Rivest ')
    if offset < 0:
        offset = original.find('\n## Rivet ')
    if offset < 0:
        raise SystemExit('Cannot safely locate the original release notes')
    original = original[offset + 1:]

repo = f'https://github.com/{args.repository}'
tagged = f'https://raw.githubusercontent.com/{args.repository}/{args.tag}'
art = f'https://raw.githubusercontent.com/{args.repository}/main/assets/release'
divider = f'<p align="center"><img src="{art}/divider.svg" alt="" width="100%"></p>'
for heading, file in [('Downloads for Windows x64', 'downloads.svg'), ("What's new", 'whats-new.svg'), ('Windows security', 'security.svg')]:
    needle = f'### {heading}'
    original = original.replace(needle, f'{divider}\n\n<p align="center"><img src="{art}/{file}" alt="{heading}" width="100%"></p>\n\n{needle}', 1)
if args.tag == 'v1.0.0':
    needle = '### Downloads for Windows x64\n'
    original = original.replace(needle, needle + '\n> [!WARNING]\n> A blank screen has been reported when opening the portable build. Use the installer while we investigate.\n', 1)
cover = f'''<!-- rivet-release-cover-v2 -->
<p align="center"><img src="{tagged}/public/rivet.svg" width="104" alt="Rivest logo"></p>
<h1 align="center">Rivest {args.tag}</h1>
<p align="center"><strong>Your API workspace, ready when you are.</strong></p>
<p align="center"><a href="#downloads-for-windows-x64">Downloads</a> · <a href="#virustotal-reports">VirusTotal</a> · <a href="{repo}#readme">Documentation</a></p>
<p align="center"><a href="{repo}#readme"><img src="{tagged}/docs/screenshots/desktop-dark.png" width="900" alt="Rivest workspace preview"></a></p>

{divider}

'''
args.output.write_text(cover + original, encoding='utf-8')
