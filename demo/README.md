# Clario demo (sample shop)

https://clario-demo.saadabdulgafar049.workers.dev — the real app screens with a made-up shop, for screen
recordings. It never connects to Clario's database: `apps/mobile/src/demo/install.ts` answers every request
in the browser, and the build is given a fake database address.

## Rebuild and publish

From `apps/mobile`:

```sh
EXPO_PUBLIC_DEMO=1 EXPO_PUBLIC_SUPABASE_URL=https://demo.supabase.co EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY=demo \
  npx expo export --platform web --clear --output-dir ../../demo/dist
```

Then in `demo/dist`: rename `assets/node_modules` to `assets/nm` and replace `assets/node_modules` with
`assets/nm` in the `.js` files; add the iPhone home-screen tags to `index.html` (`apple-mobile-web-app-capable`,
`apple-touch-icon` → copy `apps/mobile/assets/icon.png` to `dist/app-icon.png`). Check that neither the real
database address nor the real publishable key appears in `dist`.

Publish from `demo/`: `npx wrangler@4 deploy` with `CLOUDFLARE_API_TOKEN` and
`CLOUDFLARE_ACCOUNT_ID=cfaa0739084d4f327001315442da2eab`.
