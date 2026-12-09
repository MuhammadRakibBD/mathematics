# Mathematics

*Know Mathematics, know yourself* · Muhammad Rakib

A website made from `Mathematics.docx`: 12 courses (plus a self-introduction) and 190 sections, with every paragraph, formula, table and figure from the document.

Live site (GitHub Pages): https://muhammadrakibbd.github.io/mathematics/

## What's in this repository

| Path | What it is |
|---|---|
| `index.html` | The whole website: home page, course pages, section pages, search and editor |
| `edits.json` | Changes saved by editors through the website (overrides `content.json`) |
| `content.json` | All the text, formulas (MathML) and tables, organised as courses → sections |
| `media/` | The 112 figures from the document (WebP, rendered exactly as in Word) |
| `live.js`, `live-c*.js` | Interactive figures: every one of the 112 pictures has a live version with sliders, draggable points and a Play animation (sections marked ▶ live in the sidebar) |
| `tools/build.py` | Script that regenerates `content.json` and `media/` from the Word file |

Pages are addressed by hash: `#home`, `#c1` (course 1 overview), `#c1-s3` (section 1.3).

## Fonts

Text uses **Papyrus** at 12 pt and formulas use **Cambria Math**, as in the Word document. Papyrus is a licensed font and is not bundled here; it displays on computers that have it installed (most Windows and macOS machines), otherwise a serif fallback is used. Figures keep their Papyrus lettering everywhere because they are images.

## Editing (editor login)

The live site has a small lock icon at the bottom right of every page (in the footer) for editor login. Editing is limited to GitHub accounts with write access to this repository.

**To give someone edit permission (owner):** open *Settings → Collaborators* in this repository and invite their GitHub account. To remove permission, remove them there.

**To sign in (editor):**
1. Create a fine-grained token at <https://github.com/settings/personal-access-tokens/new>. Under *Repository access* choose *Only select repositories* → `mathematics`, and under *Permissions* set *Contents* to *Read and write*.
2. On the website, press the lock icon in the footer, paste the token and press **Sign in**. Tick *Keep me signed in* only on your own device.
3. Open any page and press **✎ Edit this page** to change titles and text, insert pictures, or click a picture to replace, resize or remove it. Press **Save**.

Each save is a commit to this repository, signed with the editor's name, so every change is in the history and can be undone:
- text edits are stored in `edits.json` (on top of the original `content.json`);
- uploaded pictures go to `media/uploads/`.

Visitors see a change after GitHub Pages refreshes, usually within 1–2 minutes. **Restore original** on a page removes its edits.

You can also edit files directly on GitHub: `content.json` holds the original text, and `media/` the figures.

The copy of the site hosted on Claude uses its own sign-in and stores its edits separately, so edits there do not show here.

## Rebuilding from the Word file

```bash
pandoc Mathematics.docx -t html5 --mathml --extract-media=out -o out.html
python3 tools/build.py out.html out/media .
```

Requires `pandoc`, `beautifulsoup4` and `Pillow`.
