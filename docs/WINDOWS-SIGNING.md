# Windows signing and SmartScreen

The Rivet 0.1.1 installer was distributed without an Authenticode signature. Windows can show Unknown publisher for an unsigned download. A trusted signature identifies the verified publisher. SmartScreen also checks reputation and can warn about a newly distributed signed binary.

## Choose a signing provider

Microsoft limits Public Trust identity verification by country. Its current list excludes Mexico. An editor based in Mexico can use an Authenticode code-signing certificate from a public certificate authority that can verify the publisher there. Use that provider's signing tool to sign the finished installer and executable with an RFC 3161 timestamp, then verify each with `Get-AuthenticodeSignature`. See [Microsoft’s code-signing options](https://learn.microsoft.com/windows/apps/package-and-deploy/code-signing-options).

## GitHub Actions with Microsoft Artifact Signing

Set up a Microsoft Artifact Signing account with an approved Public Trust certificate profile and grant the GitHub Actions OIDC identity the Certificate Profile Signer role. Scope the federated credential to the Rivet repository's main branch. In GitHub Actions variables, configure:

- `RIVET_SIGN_WINDOWS` set to `true`
- `RIVET_SIGN_CLIENT_ID` and `RIVET_SIGN_TENANT_ID` for the federated identity
- `RIVET_SIGN_ENDPOINT`, `RIVET_SIGN_ACCOUNT`, and `RIVET_SIGN_PROFILE` for the Public Trust profile

The release job verifies the Authenticode signature of the portable executable and finished installer before publishing when signing is enabled. The ZIP contains the signed executable in that case. Release notes state the signing status.

See [Microsoft Artifact Signing](https://github.com/Azure/artifact-signing-action) and [SmartScreen reputation](https://learn.microsoft.com/windows/apps/package-and-deploy/smartscreen-reputation).
