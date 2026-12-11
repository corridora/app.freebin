import assert from "node:assert/strict";
import { test } from "node:test";
import {
  CONSENT_KEY,
  CONSENT_COOKIE,
  CONSENT_LIFETIME_MS,
  createAnalyticsConsent,
  consentCookie,
  parseConsent,
  sharedCorridoraConsentStorage,
} from "../src/design-system/(app)/analytics-consent.ts";
import { connectRumConsent } from "../src/design-system/(app)/rum-consent.ts";

test("Corridora cookie choices are shared without promoting old Freebin localStorage grants", () => {
  let cookie = "";
  const writes = [];
  const document = {
    get cookie() {
      return cookie;
    },
    set cookie(value) {
      writes.push(value);
    },
  };
  const storage = sharedCorridoraConsentStorage(document);
  const now = Date.now();
  const record = {
    policyVersion: 2,
    choice: "granted",
    decidedAt: now,
    expiresAt: now + CONSENT_LIFETIME_MS,
  };
  cookie = `corridora.analytics-consent.v2=${encodeURIComponent(JSON.stringify(record))}`;
  assert.equal(parseConsent(storage.getItem(CONSENT_KEY)), "granted");
  record.choice = "denied";
  cookie = `corridora.analytics-consent.v2=${encodeURIComponent(JSON.stringify(record))}`;
  assert.equal(parseConsent(storage.getItem(CONSENT_KEY)), "denied");
  storage.setItem(
    CONSENT_KEY,
    JSON.stringify({
      policyVersion: 1,
      analytics: "denied",
      savedAt: now,
      expiresAt: now + CONSENT_LIFETIME_MS,
    }),
  );
  assert.ok(writes.at(-1).includes("Domain=corridora.ai"));
  assert.ok(writes.at(-1).includes("Secure; SameSite=Lax"));
  assert.equal(
    JSON.parse(decodeURIComponent(writes.at(-1).split("=")[1].split(";")[0]))
      .choice,
    "denied",
  );
  cookie = "";
  assert.equal(storage.getItem(CONSENT_KEY), null);
});

function fixture() {
  let now = 1000;
  const values = new Map();
  const timers = new Map();
  let sequence = 0;
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const store = createAnalyticsConsent({
    storage: () => storage,
    now: () => now,
    schedule: (callback) => {
      const id = ++sequence;
      timers.set(id, callback);
      return id;
    },
    cancel: (id) => timers.delete(id),
  });
  return {
    store,
    storage,
    values,
    timers,
    advance: (ms) => {
      now += ms;
    },
  };
}

test("stored analytics choices require current policy, valid expiry and an explicit decision", () => {
  const choice = {
    policyVersion: 1,
    analytics: "granted",
    savedAt: 100,
    expiresAt: 200,
  };
  assert.equal(parseConsent(JSON.stringify(choice), 150), "granted");
  assert.equal(
    parseConsent(JSON.stringify({ ...choice, analytics: "denied" }), 150),
    "denied",
  );
  for (const patch of [
    { policyVersion: 0 },
    { analytics: true },
    { analytics: "GRANTED" },
    { savedAt: 151 },
    { expiresAt: 150 },
    { expiresAt: 100 + CONSENT_LIFETIME_MS + 1 },
  ])
    assert.equal(
      parseConsent(JSON.stringify({ ...choice, ...patch }), 150),
      "pending",
    );
  for (const value of [null, "null", "{}", "broken"])
    assert.equal(parseConsent(value, 150), "pending");
});

test("the routing mirror is a host-only bounded preference, never an identity", () => {
  const f = fixture();
  f.store.save("granted");
  const value = consentCookie(f.store.snapshot(), true, 1000);
  assert.ok(value.startsWith(`${CONSENT_COOKIE}=`));
  assert.match(value, /; Path=\/; SameSite=Lax; Max-Age=15552000; Secure$/);
  assert.doesNotMatch(value, /Domain=|unit|session|user/);
  const record = JSON.parse(
    decodeURIComponent(value.split(";")[0].slice(CONSENT_COOKIE.length + 1)),
  );
  assert.equal(record.analytics, "granted");
  f.advance(CONSENT_LIFETIME_MS);
  assert.match(
    consentCookie(f.store.snapshot(), true, 1000 + CONSENT_LIFETIME_MS),
    /Max-Age=0; Secure$/,
  );
});

test("expiry and changed or cleared storage withdraw a previous grant", () => {
  const f = fixture();
  const choices = [];
  const unsubscribe = f.store.subscribe((value) => choices.push(value));
  assert.equal(f.store.save("granted"), true);
  f.advance(CONSENT_LIFETIME_MS);
  for (const callback of [...f.timers.values()]) callback();
  assert.equal(f.store.get(), "pending");
  assert.equal(choices.at(-1), "pending");
  assert.equal(f.store.save("granted"), true);
  f.values.delete(CONSENT_KEY);
  assert.equal(f.store.get(), "pending");
  unsubscribe();
  assert.equal(f.timers.size, 0);
});

test("storage failures cannot restore an old grant after rejection or authorize new analytics", () => {
  const f = fixture();
  assert.equal(f.store.save("granted"), true);
  f.storage.setItem = () => {
    throw new Error("blocked");
  };
  assert.equal(f.store.save("denied"), false);
  assert.equal(
    f.store.get(),
    "pending",
    "the old persisted grant cannot reopen collection",
  );
  assert.equal(f.store.save("granted"), false);
  assert.equal(f.store.get(), "pending");
});

test("a failing UI subscriber cannot prevent other subscribers receiving withdrawal", () => {
  const f = fixture();
  const unsubscribe = f.store.subscribe(() => {});
  assert.equal(f.store.save("granted"), true);
  const failing = f.store.subscribe(() => {
    if (f.store.get() !== "granted") throw new Error("UI");
  });
  const changes = [];
  const listening = f.store.subscribe((value) => changes.push(value));
  f.store.save("denied");
  assert.notEqual(changes.at(-1), "granted");
  failing();
  listening();
  unsubscribe();
});

test("nested withdrawal cannot deliver an older grant to later subscribers", () => {
  const f = fixture();
  const first = f.store.subscribe((choice) => {
    if (choice === "granted") f.store.save("denied");
  });
  const choices = [];
  const second = f.store.subscribe((choice) => choices.push(choice));
  f.store.save("granted");
  assert.equal(f.store.get(), "denied");
  assert.equal(choices.includes("granted"), false);
  first();
  second();
});

test("script loading races fail closed and direct metrics abort on withdrawal", async (t) => {
  const f = fixture();
  const globals = [
    "window",
    "document",
    "location",
    "requestAnimationFrame",
    "cancelAnimationFrame",
    "fetch",
  ];
  const originals = new Map(
    globals.map((key) => [
      key,
      Object.getOwnPropertyDescriptor(globalThis, key),
    ]),
  );
  t.after(() => {
    for (const [key, descriptor] of originals) {
      if (descriptor) Object.defineProperty(globalThis, key, descriptor);
      else Reflect.deleteProperty(globalThis, key);
    }
  });
  const scripts = [];
  const frames = new Map();
  const requests = [];
  let nextFrame = 0;
  const browser = {};
  Object.defineProperties(globalThis, {
    window: { configurable: true, value: browser },
    location: { configurable: true, value: { origin: "https://freebin.test" } },
    document: {
      configurable: true,
      value: {
        querySelector: () => scripts[0] ?? null,
        querySelectorAll: () => [1, 2, 3],
        createElement: () => Object.assign(new EventTarget(), { dataset: {} }),
        head: { appendChild: (script) => scripts.push(script) },
      },
    },
    requestAnimationFrame: {
      configurable: true,
      value: (callback) => {
        const id = ++nextFrame;
        frames.set(id, callback);
        return id;
      },
    },
    cancelAnimationFrame: {
      configurable: true,
      value: (id) => frames.delete(id),
    },
    fetch: {
      configurable: true,
      value: async (url, options) => {
        requests.push({ url, options });
        return new Promise(() => {});
      },
    },
  });
  const config = {
    rumScriptUrl: "https://rum.test/agent.js?ckid=public-key",
    appVersion: "test-version",
    experiment: { id: "experiment", arm: "candidate", unit: "fixture" },
  };
  const disconnect = connectRumConsent(config, f.store);
  assert.equal(scripts.length, 0);
  f.store.save("granted");
  assert.equal(scripts.length, 1);
  assert.equal(scripts[0].async, true);
  assert.equal(scripts[0].dataset.consent, "pending");
  assert.equal(
    scripts[0].dataset.endpoint,
    undefined,
    "script cannot auto-start even on an old bundle",
  );
  f.store.save("denied");
  const calls = [];
  const decisions = [];
  const guards = [];
  const agent = {
    async setConsent(value, guard) {
      decisions.push(value);
      if (guard) guards.push(guard);
    },
  };
  browser.CorridoraRum = {
    consentVersion: 2,
    init(value) {
      calls.push(value);
      return agent;
    },
    setConsent: agent.setConsent,
  };
  scripts[0].dispatchEvent(new Event("load"));
  await new Promise(setImmediate);
  assert.equal(calls.length, 0);
  assert.equal(requests.length, 0);
  f.store.save("granted");
  await new Promise(setImmediate);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].consent, "pending");
  assert.equal(calls[0].resourceAttributes["experiment.id"], "experiment");
  assert.equal(guards.length, 1);
  assert.equal(guards[0].expiresAt, f.store.snapshot().expiresAt);
  assert.equal(guards[0].isCurrent(), true);
  while (frames.size) {
    const [id, callback] = frames.entries().next().value;
    frames.delete(id);
    callback();
  }
  assert.equal(requests.length, 1);
  assert.equal(requests[0].options.signal.aborted, false);
  // No expiry timer has run: the SDK's live check itself must notice expiry.
  f.advance(CONSENT_LIFETIME_MS);
  assert.equal(guards[0].isCurrent(), false);
  assert.equal(requests[0].options.signal.aborted, true);
  f.store.save("denied");
  assert.equal(requests[0].options.signal.aborted, true);
  assert.equal(guards[0].isCurrent(), false);
  assert.notEqual(decisions.at(-1), "granted");
  assert.equal(frames.size, 0);
  disconnect();
});
