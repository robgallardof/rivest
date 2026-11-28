# Rivest workspace guide

## Send your first request

1. Press **F1** and open an example, or create a request from **Collections**.
2. Enter a URL and choose a method. Add query parameters, headers, a body, or authentication in the request tabs.
3. In **Environments**, create an environment and add a variable such as `baseUrl`. Select the environment and enter `{{baseUrl}}/users` as the request URL.
4. Press **Send** or **Ctrl/Command + Enter**. Use **Ctrl/Command + K** to search for a request.

## Responses and variables

The **Pretty** tab formats valid JSON responses, including JSON returned as plain text. **Raw** preserves the exact response body.

1. Send a request and open **JSON tree** when its response is valid JSON.
2. Expand objects and arrays. Each row displays the data type and offers actions to copy the value or its JSONPath.
3. Choose **Map to a local variable** on a row, enter a unique name, and save it. Use `{{name}}` in a later request. The value is a snapshot kept in memory for the current session. The mapping never sends a request by itself.
4. Open **History** to review requests sent during the session. Collapse the sidebar with the button next to the section title and reopen it from the navigation rail.

## Profiles and themes

At first launch, enter a display name or continue without a profile. Open the profile card to rename the active profile, create another, switch between profiles, or import/export preferences. Profile files contain preferences only. Workspace requests, history and credentials remain separate. See the [planned profile protection](PROFILE-SECURITY.md) for PIN, Authenticator and recovery.

Choose **Custom** under Preferences to edit the background, text, accent and syntax colors. Monaco and the JSON tree use the same palette. Import or export a `rivet-theme.json` file to share just the palette.

English and Spanish cover the workspace, with Portuguese, French, German and Italian available for principal workflows and English fallback for remaining labels.

## Versions and updates

Preferences shows the running version and offers a manual GitHub Releases check. Enable the optional periodic check to receive a notification on launch or while Rivest is open when a newer stable release exists. Select **Open release** to review release notes and download the installer or portable archive in your browser. Rivest leaves download and installation to the user. Most preferences save automatically. A custom request timeout is applied explicitly.

## Inspecting responses and customizing Rivest

HTML responses offer a static, isolated preview alongside the source. The preview displays text, headings, lists, tables and other basic markup. It omits scripts, forms, styles from the response and external resources.

Drag the divider beside the workspace sidebar, or focus it and use the arrow keys. Rivest saves the width with your preferences. Right-click the workspace name to rename it, or right-click a request to edit or duplicate it. Each environment can carry its own color and icon, and native workspace exports preserve both.

The Windows NSIS uninstaller removes Rivest's data directories for the current Windows user. Exports saved outside those directories remain on disk. The installer’s update mode preserves app data.
# Upgrading from Rivet

Rivest keeps the existing application identifier and profile data so current workspaces and settings remain available. The Windows installer name changed, so Windows may list an older Rivet installation separately. Export important data before removing an old installation: the older Rivet uninstaller can remove data shared with Rivest.

