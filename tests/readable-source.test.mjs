import test from "node:test";
import assert from "node:assert/strict";
import { sourceTitle, sourceBlocks, inlineSource, safeSourceLink } from "../src/features/search/readable-source.js";
test("lecture : titres, listes, tableau et code restent structurés sans modifier la source", () => {
  const source = "# Compte rendu fictif\r\n\r\n- Une action fictive\r\n- Une question\r\n\r\n| Action | État |\r\n| --- | --- |\r\n| Vérifier | À faire |\r\n\r\n```\r\n<html>texte</html>\r\n```";
  const blocks = sourceBlocks(source);
  assert.deepEqual(blocks.map((block) => block.type), ["heading", "list", "table", "code"]);
  assert.equal(blocks[3].text, "<html>texte</html>");
  assert.ok(source.includes("\r\n"));
});
test("lecture : seuls les liens HTTP explicites sont activables, aucune image ou HTML n'est interprété", () => {
  for (const url of ["javascript:alert(1)", "data:text/html,texte", "file:///secret", "/api/secret", "//externe.invalid"]) assert.equal(safeSourceLink(url), null);
  assert.equal(safeSourceLink("https://example.invalid/doc"), "https://example.invalid/doc");
  const tokens = inlineSource("![Image](https://example.invalid/pixel) <script>test</script> [texte](javascript:alert)");
  assert.equal(tokens.some((token) => token.type === "link"), false);
  assert.ok(tokens.some((token) => token.text.includes("<script>")));
});
test("lecture : une très longue ligne reste du texte et les noms techniques ont un titre lisible", () => {
  const text = "[".repeat(20000);
  assert.deepEqual(inlineSource(text), [{ type: "text", text }]);
  assert.equal(sourceTitle("journal_de_bord_exporte.md"), "Journal de bord — document de travail");
  assert.equal(sourceTitle("note_fictive.md"), "note fictive");
});
