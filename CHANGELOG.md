# Changelog

One line per change, newest first: add it under Unreleased in the
commit that makes the change. `make release VERSION=x.y.z` turns Unreleased
into that version's section, and hippoherd.com shows every version from 1.0.0.

## Unreleased

- `make release` moves the Unreleased lines into the version's own section
- Find, Find Next, Find Previous and Replace, in ViewHippo's Edit menu and on the web: match case, regular expressions
- `make debug`: the app in the browser, reloading as `src/` changes
- In ViewHippo, a file changed on disk is noticed: Reload, Merge or Compare, with Undo and Sync
- Diff no longer reformats the document, and Save from Diff saves what it shows

## 1.0.0 — 2026-11-30

- Version 1.0.0, and this changelog
- f0cc8b6 Open on the tab last used; CI workflow; the schema's YAML option in the user guide
- 8702143 Schema tab writes the schema as JSON or YAML
- dd78a7d ViewHippo host chrome, About, change notices; Copy as YAML
- e4aaf50 Integrated with ViewHippo
- b2b0d25 Support me
- 5970084 Website updates
- ce07b8f Moved the schema option to its own tab
- d4722e7 Added comparison
- 9d9ffee Publish the app to hippoherd.com/jsonhippo; park the product page
- 861f73f UI tweaks
- c4466a4 Initial commit for JsonHippo
