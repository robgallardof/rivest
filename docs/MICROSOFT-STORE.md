# Rivest on Microsoft Store

The existing Store reservation and package identity were created under Rivet. Before submitting the renamed package, reserve an available Rivest product name in Partner Center and update the listing. Keep the existing package identity values unless Microsoft explicitly requires a new product; renaming the display name does not rename the identity automatically.

## Listing artwork

The current logo artwork is in `assets/store/`: poster, box art, tile icons and title-free super-hero art. Desktop screenshots are in `assets/store/screenshots/` with separate `en-us` and `es-mx` versions. They are generated from the actual application; the README previews live in `docs/screenshots/`.

To regenerate the artwork, install the project dependencies and a Playwright Chromium browser, then run `pnpm exec node scripts/generate-store-assets.mjs`. Build the app and run the screenshot tests in `tests/workspace.spec.ts` to refresh the workspace images. These local files do not automatically update an existing Partner Center submission; upload them in each listing's language and submit an update when ready.

Rivest can be packaged as a Windows 11 x64 MSIX. The package contains the native Rivest executable. Microsoft signs the Store package after certification. The Store listing can offer Microsoft's web installer so visitors arriving from GitHub can download a small Windows executable that installs Rivest from the Store.

## Build the release package

Install the Windows SDK for MakeAppx, then build the x64 executable from the repository root.

```powershell
pnpm install --frozen-lockfile
pnpm run tauri build --ci --no-bundle
```

Create and verify an individual developer account at [Microsoft Partner Center](https://storedeveloper.microsoft.com/) and reserve the Rivest name, if available. Open the app's **Product identity** page. Copy **Package/Identity/Name**, **Package/Identity/Publisher**, and **Package/Properties/PublisherDisplayName** exactly.

```powershell
./scripts/package-msix.ps1 -IdentityName '<Package name>' `
  -Publisher '<Package publisher>' -PublisherDisplayName '<Publisher display name>'
```

Upload the `*_store.msix` from `src-tauri/target/store/` in the **Packages** section of the Store submission. Set the listing price to free. In the certification notes, explain that Rivest runs its native desktop process to send user-configured API requests and needs the `runFullTrust` desktop capability. Validate the app on a clean Windows 11 x64 machine with WebView2, including launch, local data persistence, and uninstall.

After the listing is live, use its public URL from Partner Center for the Windows download button. Verify that the web listing offers the Microsoft Store web installer in the target market.

## Build a local test package

```powershell
./scripts/package-msix.ps1 -LocalTest
```

The test package uses Microsoft's separate unsigned test identity. On an eligible Windows 11 test machine, run `Add-AppxPackage -Path <local-test.msix> -AllowUnsigned` to test installation. Submit only the package generated with the Store identity.

[Microsoft Store readiness checklist](https://learn.microsoft.com/windows/apps/publish/store-readiness-checklist) · [Microsoft Store web installer](https://learn.microsoft.com/windows/apps/distribute-through-store/how-to-use-store-web-installer-for-distribution)
