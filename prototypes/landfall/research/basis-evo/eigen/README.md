# Eigen body plans

Eigenfaces for creature outlines: PCA of 300 creature silhouettes in ten body plans gives a few principal outlines
("eigen body plans") that, added to the average animal, rebuild any of them from a handful of numbers. Open
`index.html` in a browser. It follows `../elephants/`, which showed one learned creature can still be a basis.

- `creatures.js`: the corpus, grown procedurally from signed distance fields (round cones and ellipses joined by a
  smooth minimum) for ten body plans, 30 seeds each; marching squares traces the outer outline.
- `analyze.js`: outlines traced at constant speed, centred, scaled to unit RMS radius and start-aligned by Procrustes
  on the starting point; Fourier coefficients for |n| <= 32 (128 numbers); PCA on 240 training creatures; error on
  the 60 held out. Writes `eigen-data.js` and prints the tables below (`node analyze.js`, about 20 s).
- `page.html` + `build.js`: the page; `node build.js` inlines `eigen-data.js` into `index.html`.

Completeness is free: the full PCA basis is an orthonormal rotation of the Fourier band |n| <= 32, so eigen modes
plus circles above the band are an orthonormal basis of all closed curves, and truncating to the first K is the best
K-dimensional linear fit to the training zoo (Eckart-Young).

## Results (held-out creatures, relative outline error)

| numbers kept | 4 | 8 | 16 |
|---|---|---|---|
| eigen body plans, first K | 20.5% | 14.6% | 8.3% |
| plan name + its own PCA (mixture of PCAs) | 8.8% | 6.2% | 4.4% |
| plan name + shared within-plan modes | 15.2% | 11.8% | 7.3% |
| Fourier, best K per creature (indices not counted) | 29.6% | 19.2% | 9.7% |
| Fourier, first K (lowest harmonics) | 34.8% | 25.6% | 15.4% |

- First 4 modes carry 72% of the variance, 8 carry 86%. Mode 1 is upright versus stretched out, 2 hunched versus
  neck raised, 4 flat versus legs hanging; later ones are looser.
- Beyond about 24 numbers Fourier's per-creature best K overtakes the fixed eigen order (adaptive selection, and the
  corpus has only 240 training shapes for 128 dimensions).
- The average animal passes the elephants page's single-mother certificate (tail over fundamental 0.59 < 1), so its
  dilates are a Riesz basis; every corpus creature fails it (median 1.82). The page pulls a creature toward the
  average until it passes and draws a sine wave with it.
- Shared modes do not mean the same thing in every plan: correspondence by arc length puts a neck at a different
  place on a crab's outline than on a horse's. That points to skeleton-first body plans for real use.
- Caveat: the corpus comes from ten generators with about eight knobs each, which flatters PCA; a real silhouette set
  is the next test.
