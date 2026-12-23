# Ayush Chaudhary: research and engineering portfolio

**Live:** https://yayabud.github.io/ayush-portfolio/

![A 3D eye made of dots, next to the headline "Models that spot the tiny stuff."](public/og.jpg)

One page, one trip inwards. It opens on a 3D eye made of dots. Scrolling flies through the pupil to the retina, the retina becomes a scan that looks for a lesion, and the lesion opens into five first-author papers, fourteen builds, eight games redrawn as playable text, and the contact page.

React 19, TypeScript and Vite. The rest is hand-written: plain CSS, WebGL and Canvas 2D, with no UI, animation or 3D library. Fonts are self-hosted and there is no backend.

## Run it

Needs Node 20.19 or newer.

```sh
npm install
npm run dev      # http://localhost:5173
npm test
npm run build    # type check, then dist/
```

A push to `main` runs the tests, builds the site and publishes it to GitHub Pages.

## Where things are

| Path | Holds |
|---|---|
| `src/data` | Every fact on the page: profile, papers, builds. Edit content here only. |
| `src/graphics/eyeModel.ts`, `src/motion/EyeRenderer.ts` | The eye: its point cloud and its WebGL renderer |
| `src/motion/MotionEngine.ts` | One shared animation loop with pause, reduced motion and automatic quality |
| `src/components/Ground.tsx`, `src/motion/GroundRenderer.ts` | The moving dot field behind every section |
| `src/games` | The games section: a renderer in which every character is a particle, eight small games, and the 3D scenes behind five of them |
| `src/simulations` | Seeded simulations behind the demos, with tests |

## What is real and what is a demo

Reported results come from the papers' own records and are labelled as reported. The demos are synthetic and say so on the page: the retinal detector is a simple stand-in, not the diffusion model, the rover has no hardware attached, and the games are small redrawings of the real ones, not their code.

The page can be paused from the navigation bar, and it honours the system's reduced-motion setting.
