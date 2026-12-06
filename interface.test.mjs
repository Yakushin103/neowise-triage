import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { runInNewContext } from "node:vm";

test("Clear stale drafts and ignore late responses", async () => {
  const html = await readFile(new URL("./index.html", import.meta.url), "utf8");
  const handlers = {};
  const field = {
    addEventListener(name, handler) { handlers[name] = handler; },
  };
  const result = {};
  const requests = [];
  runInNewContext(html.match(/<script type="module">([\s\S]*?)<\/script>/)[1], {
    AbortController,
    document: { querySelector: selector => selector === "#result" ? result : field },
    fetch: () => new Promise(resolve => {
      requests.push(data => resolve({ ok: true, status: 200, json: async () => data }));
    }),
  });

  function submit(text) {
    field.value = text;
    handlers.input();
    return handlers.submit({ preventDefault() {} });
  }

  const slow = submit("Доставка");
  const fast = submit("Цена");
  requests[1]({ status: "ready", topic: "pricing", draft: "Новый ответ" });
  await fast;
  requests[0]({ status: "ready", topic: "delivery", draft: "Старый ответ" });
  await slow;
  assert.match(result.textContent, /Новый ответ/);

  const failure = submit("[error]");
  assert.doesNotMatch(result.textContent, /Новый ответ/);
  requests[2]({ status: "manual_review", topic: null, draft: null });
  await failure;
  assert.match(result.textContent, /вручную/);
  assert.doesNotMatch(result.textContent, /Новый ответ/);
  assert.equal(field.value, "[error]");
});
