"""Add a Rivest-branded cover and section artwork to GitHub release notes."""
import argparse
import re
from pathlib import Path

parser = argparse.ArgumentParser()
parser.add_argument('notes', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('repository')
parser.add_argument('tag')
args = parser.parse_args()
original = args.notes.read_text(encoding='utf-8')
if '<!-- rivet-release-cover-v3 -->' in original:
    args.output.write_text(original, encoding='utf-8')
    raise SystemExit(0)
if '<!-- rivet-release-cover -->' in original or '<!-- rivet-release-cover-v2 -->' in original:
    offset = original.find('\n## Rivest ')
    if offset < 0:
        offset = original.find('\n## Rivet ')
    if offset < 0:
        raise SystemExit('Cannot safely locate the original release notes')
    original = original[offset + 1:]
    original = re.sub(r'<p align="center"><img src="https://raw\.githubusercontent\.com/[^\"]+/assets/release/[^\"]+"[^>]*></p>\s*', '', original)

repo = f'https://github.com/{args.repository}'
tagged = f'https://raw.githubusercontent.com/{args.repository}/{args.tag}'
art = f'https://raw.githubusercontent.com/{args.repository}/main/assets/release'
divider = f'<p align="center"><img src="{art}/divider.svg" alt="" width="100%"></p>'
for heading, file in [('Downloads for Windows x64', 'downloads.svg'), ("What's new", 'whats-new.svg'), ('Windows security', 'security.svg')]:
    needle = f'### {heading}'
    original = original.replace(needle, f'{divider}\n\n<p align="center"><img src="{art}/{file}" alt="{heading}" width="100%"></p>\n\n{needle}', 1)
if args.tag == 'v1.0.0' and 'A blank screen has been reported' not in original:
    needle = '### Downloads for Windows x64\n'
    original = original.replace(needle, needle + '\n> [!WARNING]\n> A blank screen has been reported when opening the portable build. Use the installer while we investigate.\n', 1)
if args.tag == 'v1.1.0':
    original = original.replace('See the generated changelog below for details.',
        '- **Rivest** is the new name; existing local profiles and exports remain compatible.\n'
        '- Choose a theme independently from light or dark mode; Monaco follows the active variant.\n'
        '- A branded startup screen offers a retry when initialization takes too long.\n'
        '- The Windows release offers the modern installer while the reported portable startup issue is investigated.\n'
        '- Documentation and Store screenshots have been refreshed.')
if args.tag == 'v1.1.1':
    original = original.replace('See the generated changelog below for details.',
        '- Pretty-print valid JSON responses, including JSON served as plain text.\n'
        '- Improve Monaco rendering with the Poppins font.\n'
        '- Keep the original response available in the Raw tab.\n'
        '- Run up to 500 request cases, with up to 100 concurrent requests, JSON payloads and counter variables.\n'
        '- Show a branded startup screen and improve the profile and workspace rename flows.\n'
        '- Prepare an MSIX for Microsoft Store submission as a workflow artifact.')
cover = f'''<!-- rivet-release-cover-v3 -->
<p align="center"><img src="{tagged}/public/rivet.svg" width="104" alt="Rivest logo"></p>
<h1 align="center">Rivest {args.tag}</h1>
<p align="center"><strong>Your API workspace, ready when you are.</strong></p>
<p align="center"><a href="#downloads-for-windows-x64">Downloads</a> · <a href="#virustotal-reports">VirusTotal</a> · <a href="{repo}#readme">Documentation</a></p>
<p align="center"><a href="{repo}#readme"><img src="{tagged}/docs/screenshots/desktop-dark.png" width="900" alt="Rivest workspace preview"></a></p>

{divider}

'''
args.output.write_text(cover + original, encoding='utf-8')
