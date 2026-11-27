# Rivet workspace guide

## Responses and variables

1. Send a request and open **JSON tree** when its response is valid JSON.
2. Expand objects and arrays. Each row displays the data type and offers actions to copy the value or its JSONPath.
3. Choose **Map to a local variable** on a row, enter a unique name, and save it. Use `{{name}}` in a later request. The value is a snapshot kept in memory for the current session. The mapping never sends a request by itself.
4. Open **History** to review requests sent during the session. Collapse the sidebar with the button next to the section title and reopen it from the navigation rail.

## Profiles and themes

The profile card accepts a display name and keeps each profile's preferences on the device. Export a profile to move its language, appearance, layout and timeout between installations. Requests, history and credentials are separate from profile files.

Choose **Custom** under Preferences to edit the background, text, accent and syntax colors. Monaco and the JSON tree use the same palette. Import or export a `rivet-theme.json` file to share just the palette.

English and Spanish cover the workspace, with Portuguese and French available for the principal workflows and English fallback for remaining labels.
