# public-artifact

Password-protected viewer for the articles in `../html-src` of the private `artifact` repo.
The app follows the same levels: article names (`html-src/index.html`), then languages (each folder's `index.html`), then the article.
Articles are built and published encrypted. **Images are the exception:** an `<img>` that names a file in the article's folder is copied to `public/images/` under an opaque name and published unencrypted.

## Commands

| Command | What it does |
|---|---|
| `npm install` | Install packages |
| `npm test` | Run the tests |
| `npm run build` | Ask for username and password, encrypt the articles, build `dist/`, check nothing is readable |
| `npm run preview` | Try the build at http://localhost:4173 |
| `npm run dev` | Dev server (run `npm run encrypt` once first) |
| `npm run publish-site` | Force-push `dist/` as one commit to the `gh-pages` branch of `origin` |

To skip typing, create a `.env` file in this folder. Git ignores it; never commit it or copy it into `public/`.

```
ARTIFACT_USERNAME="your-username"
ARTIFACT_PASSWORD="your-password"
```

Keep the quotes: without them, everything after a `#` is cut off. Without a `.env` file, the build asks for both. Variables already set in the shell take priority.

## First publish

1. `npm run build`, then `npm run publish-site`.
2. In the GitHub repo: Settings, Pages, "Deploy from a branch", branch `gh-pages`, folder `/`.

## Good to know

- Mermaid comes from npm (`package.json`), not a CDN. A build fails if an article loads any other outside script.
- One shared login. To change it, build and publish with the new one. Copies someone already downloaded still open with the old one.
- The password needs 6 characters or more. Anyone can download the files and guess offline, so a longer one is much safer.
- A sign-in lasts 1 day. The derived key, not the password, is kept in the browser. Project pages of one `github.io` account share that storage.
- `salt.json` is not secret. Keep it, so sign-ins survive a rebuild.
