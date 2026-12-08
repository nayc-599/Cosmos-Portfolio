# Nay Chi Moe Htet, portfolio

A static one-page site: plain HTML, CSS and JavaScript. No build step. The only library is three.js, vendored, and only wide screens load it.

```
index.html      the page
styles.css      all styling (fonts and colours are set at the top)
main.js         carousel, hero sky, experience line, skills orbit
astronaut.js    the floating astronaut beside Experience (loaded on demand, 1100px and wider)
vendor/three-0.187.0/   three.js r187 + GLTFLoader + MeshoptDecoder, mapped by the import map in index.html
assets/models/  astronaut.glb (compressed) and astronaut-pose.json (Celestial Journey's Act IV pose)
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
- Photos: a portrait, project screenshots and a few of your own photos, when ready.
- Moon photo credit, if the source asks for one (the file came from STScI): add it to the footer in `index.html`.

## Notes

- Fonts: Syncopate for your name and the NCMH mark, Figtree for everything else.
- With "reduce motion" switched on, the hero sky, parallax and pinned carousel become still; the carousel is then browsed with the arrows and the timeline stars. The astronaut holds its exact pose, with no float or wave.
- Project links: each project in `PROJECTS` (main.js) takes up to two `links`.
- The astronaut model came from Celestial Journey's 46.6 MB `astronaut.glb`: converted from spec-gloss to metal-rough (`gltf-transform metalrough`), then `gltf-transform optimize --compress meshopt --texture-compress webp --texture-size 1024 --simplify false --flatten false --join false`. All 90 bones and their parents are unchanged. The original is not in this repo.
