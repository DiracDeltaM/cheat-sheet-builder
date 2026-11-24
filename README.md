# Cheat Sheet Builder

Collect definitions, theorems and problems (in LaTeX) during the semester; at exam time, choose and pack the most valuable ones onto a two-sided letter page.

## Run it

Requires Node.js 20 or later.

```bash
npm install
npm run dev      # dev server at http://localhost:5173
npm test         # run the tests
npm run build    # type-check and build into dist/
npm run format   # format all files with Prettier
```

## Use it online

https://diracdeltam.github.io/cheat-sheet-builder/

Everything is saved in your browser only: nothing is sent anywhere, and another browser or device starts with an empty library.

## Deploy

The site is published from a second, public repository, [DiracDeltaM/cheat-sheet-builder](https://github.com/DiracDeltaM/cheat-sheet-builder), which holds a copy of this one without its private files (session logs and notes). After committing to `main`:

```bash
npm run deploy
```

This copies `main`'s latest commit onto the local `public` branch and pushes it to the public repository, where GitHub Actions runs the tests, builds the site and deploys it to GitHub Pages (`.github/workflows/deploy.yml`). Uncommitted changes are never published. The first time on a new computer, add the remote:

```bash
git remote add public git@github.com:DiracDeltaM/cheat-sheet-builder.git
```
