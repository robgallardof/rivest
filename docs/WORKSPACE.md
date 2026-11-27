# Rivet workspace guide

## Responses and variables

1. Send a request and open **JSON tree** when its response is valid JSON.
2. Expand objects and arrays. Each row displays the data type and offers actions to copy the value or its JSONPath.
3. Choose **Map to a local variable** on a row, enter a unique name, and save it. Use `{{name}}` in a later request. The value is a snapshot kept in memory for the current session. The mapping never sends a request by itself.
4. Open **History** to review requests sent during the session. Collapse the sidebar with the button next to the section title and reopen it from the navigation rail.

## Profiles and themes

At first launch, enter a display name or continue without a profile. Open the profile card to rename the active profile, create another, switch between profiles, or import/export preferences. Profile files contain preferences only. Workspace requests, history and credentials remain separate. See the [planned profile protection](PROFILE-SECURITY.md) for PIN, Authenticator and recovery.

Choose **Custom** under Preferences to edit the background, text, accent and syntax colors. Monaco and the JSON tree use the same palette. Import or export a `rivet-theme.json` file to share just the palette.

English and Spanish cover the workspace, with Portuguese, French, German and Italian available for principal workflows and English fallback for remaining labels.

## Versions and updates

Preferences shows the running version and offers a manual GitHub Releases check. Enable the optional startup check to receive a notification on launch when a newer stable release exists. Select **Open release** to review release notes and download the installer or portable archive in your browser. Rivet leaves download and installation to the user. Most preferences save automatically. A custom request timeout is applied explicitly.
