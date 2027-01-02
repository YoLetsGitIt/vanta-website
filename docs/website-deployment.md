# Website releases

The artists page, public product walkthroughs, theme-specific app captures, header wordmark and opening animation are application source in this repository. Keep them committed so booking and authentication releases retain the public website design.

Changes go onto `staging` first. A deploy merges `staging` into `main`, pushes `main` and publishes it. Nothing reaches `main` any other way: a commit made straight onto `main`, or copied over from `staging`, leaves `staging` behind, and the next merge conflicts.

Deploy from an up-to-date checkout of `main`:

```sh
git fetch origin
git switch main
git merge --ff-only origin/staging
git push origin main
npm ci
npm run deploy
```

The deployment preflight rejects uncommitted application files, any checkout whose HEAD differs from `origin/main`, and a `main` with commits that `staging` doesn't have. If that last check stops a deploy, merge `origin/main` into `staging`, push `staging`, then deploy again. Generated files in `out/` are excluded from the uncommitted-files check because the build regenerates them. Do not publish an old export or copy an older source snapshot over `main`.

`npm run build` uses the committed walkthrough snapshot when the sibling `vanta-studio` repository is absent, then prepares directory indexes for public and booking routes. The opening animation lives in the website root layout, plays once per session, respects reduced motion, and excludes `studio.vanta.tattoo`.

Vanta Studio is deployed separately. Changes to `studio.vanta.tattoo` are not published by this repository.
