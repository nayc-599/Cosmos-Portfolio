# Nay Chi Moe Htet, portfolio

A static one-page site: plain HTML, CSS and JavaScript. No build step and no libraries.

```
index.html      the page
styles.css      all styling (fonts and colours are set at the top)
main.js         carousel, hero sky, experience line, skills orbit
favicon.svg     tab icon
assets/moon.webp
```

## Deploy on Vercel

1. Put these files in a new GitHub repo (or replace the contents of your current portfolio repo).
2. In Vercel: Add New, then Project, then import the repo.
3. Framework preset: Other. Leave the build command empty and the output directory as the root.
4. Deploy. Every push to `main` redeploys automatically.

To preview locally, run `python3 -m http.server` in this folder and open http://localhost:8000.

## Still to add

- Your CV: save it as `assets/Nay-Chi-Moe-Htet-CV.pdf` (the three CV links already point there).
- Project links: in `main.js`, the `PROJECTS` list near the top has `href: '#'` for each project. Replace with real URLs.
- Photos: a portrait, project screenshots and a few of your own photos, when ready.
- Moon photo credit, if the source asks for one (the file came from STScI): add it to the footer in `index.html`.

## Notes

- Fonts: Syncopate for your name and the NCMH mark, Figtree for everything else.
- With "reduce motion" switched on, the hero sky, parallax and pinned carousel become still; the carousel is then browsed with the arrows and the timeline stars.
