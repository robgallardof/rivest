import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import { basename } from 'node:path';

const key = process.env.VIRUSTOTAL_API_KEY;
const files = process.argv.slice(2);
if (!key || files.length === 0) throw new Error('Provide VIRUSTOTAL_API_KEY and at least one file.');

const reports = [];
for (const path of files) {
  const bytes = await readFile(path);
  const hash = createHash('sha256').update(bytes).digest('hex');
  const headers = { 'x-apikey': key };
  let response = await fetch(`https://www.virustotal.com/api/v3/files/${hash}`, { headers });
  if (response.status === 404) {
    let uploadUrl = 'https://www.virustotal.com/api/v3/files';
    if (bytes.length > 32 * 1024 * 1024) {
      const urlResponse = await fetch('https://www.virustotal.com/api/v3/files/upload_url', { headers });
      if (!urlResponse.ok) throw new Error(`VirusTotal upload URL failed: HTTP ${urlResponse.status}`);
      uploadUrl = (await urlResponse.json()).data;
      if (new URL(uploadUrl).protocol !== 'https:') throw new Error('Invalid VirusTotal upload URL.');
    }
    const body = new FormData();
    body.append('file', new Blob([bytes]), basename(path));
    response = await fetch(uploadUrl, { method: 'POST', headers, body });
    if (!response.ok) throw new Error(`VirusTotal upload failed: HTTP ${response.status}`);
    reports.push({ name: basename(path), hash, status: 'Analysis submitted; results may be pending.' });
  } else {
    if (!response.ok) throw new Error(`VirusTotal lookup failed: HTTP ${response.status}`);
    const stats = (await response.json()).data.attributes.last_analysis_stats;
    reports.push({ name: basename(path), hash, status: stats ? `${stats.malicious ?? 0} malicious, ${stats.suspicious ?? 0} suspicious detections (latest available report).` : 'Report available; results may be pending.' });
  }
}
const markdown = reports.map(({name, hash, status}) => `- [${name}](https://www.virustotal.com/gui/file/${hash}): ${status}`).join('\n');
await writeFile('virustotal-notes.md', `\n\n### VirusTotal reports\n\n${markdown}\n`);
console.log(`VirusTotal reports prepared for ${reports.length} file(s).`);
