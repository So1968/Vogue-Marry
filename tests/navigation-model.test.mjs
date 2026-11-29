import test from "node:test";
import assert from "node:assert/strict";
import { NAVIGATION_ITEMS, WORKDAY_FLOW, navigationItem, dailyNeighbours } from "../src/features/navigation/navigation-model.js";
test("chaque rubrique visible a un titre et une destination, y compris Besoins et les outils", () => {
  const ids = NAVIGATION_ITEMS.map((item) => item.id);
  assert.equal(new Set(ids).size, ids.length);
  for (const id of [...ids, "reglages", "aide"]) {
    const item = navigationItem(id);
    assert.equal(item.id, id);
    assert.ok(item.title && item.subtitle);
  }
  assert.equal(navigationItem("besoins").title, "Besoins du projet");
  assert.equal(navigationItem("inconnu").id, "pont");
});
test("les flèches du parcours quotidien sont réciproques et respectent les bornes", () => {
  for (let index = 0; index < WORKDAY_FLOW.length; index++) {
    const id = WORKDAY_FLOW[index];
    const neighbours = dailyNeighbours(id);
    assert.equal(neighbours.previous?.id || null, WORKDAY_FLOW[index - 1] || null);
    assert.equal(neighbours.next?.id || null, WORKDAY_FLOW[index + 1] || null);
  }
  assert.deepEqual(dailyNeighbours("reglages"), { previous: null, next: null });
});
