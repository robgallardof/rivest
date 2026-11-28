# VirusTotal release reports

VirusTotal scans files; it does not create an Authenticode signature. Windows signing is separately configured through the `RIVET_SIGN_WINDOWS` repository variable and Azure Artifact Signing settings in the Windows release workflow.

Create the repository Actions secret `VIRUSTOTAL_API_KEY` for new Windows releases. The workflow checks the hashes of the portable executable and modern installer, uploads files that are not already known, and adds report links to the release notes. New uploads may still be pending when the release is published. A missing key or an API failure prevents publishing and is visible in the Actions log.

For a local scan with Node.js, create an ignored `.env.virustotal` containing `VIRUSTOTAL_API_KEY=<your key>` and run:

```powershell
pnpm exec node --env-file=.env.virustotal scripts/virustotal-release.mjs path/to/rivet.exe path/to/setup.exe
```

The generated `virustotal-notes.md` contains links and available results. VirusTotal submissions are shared with the community; submit only distributable files. API quotas and service terms apply. Never commit the key or share it in messages.

For a public release, check each linked report after VirusTotal finishes processing; a submitted scan is not itself a clean verdict.
