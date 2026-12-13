import test from "node:test";
import assert from "node:assert/strict";
import { build } from "esbuild";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRequire } from "node:module";

// Render the real shared components without starting Identity or a database.
const { outputFiles } = await build({
  stdin: {
    contents: `
      export { ExperienceSection } from "./src/components/Experiences";
      export { SongLyricsPanel, LyricsField } from "./src/components/SongLyrics";
    `,
    resolveDir: process.cwd(),
  },
  jsx: "automatic", platform: "node", packages: "external",
  define: { "import.meta.env": "{}" }, bundle: true, write: false,
});
const bundle = {};
new Function("module", "require", outputFiles[0].text)(bundle, createRequire(import.meta.url));
const { ExperienceSection, SongLyricsPanel, LyricsField } = bundle.exports;
const render = (component, props) => renderToStaticMarkup(createElement(component, props));

test("discussion copy respects signed-out access", () => {
  const props = { title: "Discussion", experiences: [] };
  assert.doesNotMatch(render(ExperienceSection, props), /Add a comment/);
  assert.match(render(ExperienceSection, { ...props, userId: "member" }),
    /Discussion.*No comments yet\..*Add a comment/s);
});

test("optional lyrics and transliteration settings stay hidden when empty", () => {
  assert.equal(render(SongLyricsPanel, { song: { lyrics: "  " } }), "");
  assert.match(render(LyricsField, { lyrics: "", readInto: [], scheme: "", language: "" }),
    /<section[^>]*hidden[^>]*song-lyrics-settings/);
});

test("original lyrics retain Kannada, diacritics and stanza breaks", () => {
  const lyrics = "ಶ್ರೀ\n\nŚrī śāntiḥ";
  const html = render(SongLyricsPanel, { song: { lyrics, lyricScriptsAvailable: [] } });
  assert.ok(html.includes(lyrics));
  assert.doesNotMatch(html, /lyrics-nudge/);
});
