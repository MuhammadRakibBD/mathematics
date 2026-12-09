# Mathematics

*Know Mathematics, know yourself* · Muhammad Rakib

A website made from `Mathematics.docx`: 12 courses (plus a self-introduction) and 190 sections, with every paragraph, formula, table and figure from the document.

Live site (GitHub Pages): https://muhammadrakibbd.github.io/mathematics/

## What's in this repository

| Path | What it is |
|---|---|
| `index.html` | The whole website: home page, course pages, section pages, search and editor |
| `content.json` | All the text, formulas (MathML) and tables, organised as courses → sections |
| `media/` | The 112 figures from the document (WebP, rendered exactly as in Word) |
| `live.js` | Interactive figures: sliders and Play animations for 17 key concepts (marked ▶ live in the sidebar) |
| `tools/build.py` | Script that regenerates `content.json` and `media/` from the Word file |

Pages are addressed by hash: `#home`, `#c1` (course 1 overview), `#c1-s3` (section 1.3).

## Fonts

Text uses **Papyrus** at 12 pt and formulas use **Cambria Math**, as in the Word document. Papyrus is a licensed font and is not bundled here; it displays on computers that have it installed (most Windows and macOS machines), otherwise a serif fallback is used. Figures keep their Papyrus lettering everywhere because they are images.

## Editing

**On GitHub Pages**, edit the content directly in this repository:

- **Text and formulas:** edit `content.json` (each section has a `title` and an `html` field) and commit.
- **Pictures:** upload a replacement into `media/` with the same file name, or add a new file and reference it as `<img src="media/your-file.webp">` in the section's `html`.

**In the Claude-hosted version of the site**, the owner and editors also get an in-page **Edit this page** button to change text and replace pictures without touching files. That in-page editor relies on Claude's hosting and is inactive on GitHub Pages, where the site is read-only.

## Rebuilding from the Word file

```bash
pandoc Mathematics.docx -t html5 --mathml --extract-media=out -o out.html
python3 tools/build.py out.html out/media .
```

Requires `pandoc`, `beautifulsoup4` and `Pillow`.
