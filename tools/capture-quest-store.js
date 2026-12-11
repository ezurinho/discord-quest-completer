/*
 * Copy the Discord QuestStore payload from the open client.
 *
 * Open the Quests page once, then paste this whole file into the DevTools
 * console. The script copies JSON to the clipboard. Save that JSON as
 * tests/fixtures/quest-store.real.json and run:
 *
 *   npm run test:real -- tests/fixtures/quest-store.real.json
 *
 * The payload contains account progress. Keep the file local; .gitignore
 * already excludes tests/fixtures/quest-store.real.json.
 */
(() => {
  const chunk = window.webpackChunkdiscord_app;
  if (!chunk) throw new Error('Discord webpack chunk is missing. Open the Quests page and retry.');

  const req = chunk.push([[Symbol()], {}, (r) => r]);
  chunk.pop();
  const all = Object.values(req.c || {}).map((mod) => mod && mod.exports);

  const pick = (exports, keys, method) => {
    if (!exports) return null;
    for (const key of keys) {
      const value = exports[key];
      if (value && typeof value[method] === 'function') return value;
    }
    return null;
  };
  const byDisplayName = (exports, name) => {
    if (!exports) return null;
    return Object.keys(exports).map((key) => exports[key]).find((value) => {
      try { return value && value.constructor && value.constructor.displayName === name; } catch (err) { return false; }
    }) || null;
  };

  const quests = all.find((exports) => pick(exports, ['A', 'Z'], 'getQuest')
    || byDisplayName(exports, 'QuestStore'));
  const store = pick(quests, ['A', 'Z'], 'getQuest') || byDisplayName(quests, 'QuestStore');
  if (!store || !store.quests) {
    throw new Error('QuestStore is missing. Open the Quests page and retry.');
  }

  const raw = store.quests;
  const plain = raw instanceof Map ? Object.fromEntries(raw) : raw;
  const text = JSON.stringify({ quests: plain }, null, 2);
  copy(text);
  console.log(`Copied ${Object.keys(plain).length} quest(s). Save the clipboard as tests/fixtures/quest-store.real.json.`);
})();
