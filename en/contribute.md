# Contribute

Documentation, translations, examples, plugins and tests are welcome. Read the [contribution guide](https://github.com/z2bguoguo/LiveWeave/blob/main/CONTRIBUTING.md).

## Run the source

Use Node.js 24 at the repository root. The source checkout excludes the bundled Windows helpers and separate game capture package.

```sh
npm ci
npm test
npm start
```

The start command builds the frontend before launching. Use a separate data directory and port for tests. Start with simulated events and logs.

## Edit the handbook

```sh
npm --prefix docs ci
npm --prefix docs run dev
npm --prefix docs run build
```

Use the local `/LiveWeave/` URL printed by the development server. Keep corresponding filenames in both languages. Update navigation and test search, language switching, return links and examples.

## AI resources

[Source map](https://github.com/z2bguoguo/LiveWeave/blob/main/llm.md) · [Index](https://z2bguoguo.github.io/LiveWeave/llms.txt) · [Full bilingual text](https://z2bguoguo.github.io/LiveWeave/llms-full.txt). These resources use public material only. Do not upload databases or session data.
