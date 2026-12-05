import { appFetch as fetch } from "../../../mount-path.js";
export type AnalyticsConsent = "pending" | "granted" | "denied";
export const CONSENT_KEY = "freebin.analytics-consent.v1";
export const CONSENT_COOKIE = "freebin-analytics-consent";
export const CONSENT_POLICY_VERSION = 1;
export const CONSENT_LIFETIME_MS = 180 * 24 * 60 * 60 * 1000;
export const OPEN_PREFERENCES_EVENT = "freebin:privacy-preferences";

type Choice = {
  policyVersion: number;
  analytics: "granted" | "denied";
  savedAt: number;
  expiresAt: number;
};
type StorageAccess = Pick<Storage, "getItem" | "setItem">;

/** Adapt Corridora's shared policy record to Freebin's existing consent controller. */
export function sharedCorridoraConsentStorage(
  document: Pick<Document, "cookie">,
): StorageAccess {
  const name = "corridora.analytics-consent.v2";
  return {
    getItem() {
      try {
        const matches = document.cookie
          .split(";")
          .map((value) => value.trim())
          .filter((value) => value.startsWith(`${name}=`));
        if (matches.length !== 1) return null;
        const record = JSON.parse(
          decodeURIComponent(matches[0].slice(name.length + 1)),
        );
        if (
          record?.policyVersion !== 2 ||
          !["granted", "denied"].includes(record.choice) ||
          !Number.isSafeInteger(record.decidedAt) ||
          !Number.isSafeInteger(record.expiresAt) ||
          record.decidedAt < 0 ||
          record.expiresAt !== record.decidedAt + CONSENT_LIFETIME_MS
        )
          return null;
        return JSON.stringify({
          policyVersion: CONSENT_POLICY_VERSION,
          analytics: record.choice,
          savedAt: record.decidedAt,
          expiresAt: record.expiresAt,
        });
      } catch {
        return null;
      }
    },
    setItem(_key, value) {
      const record = JSON.parse(value) as Choice;
      const shared = {
        policyVersion: 2,
        choice: record.analytics,
        decidedAt: record.savedAt,
        expiresAt: record.expiresAt,
      };
      const attrs = "; Path=/; Secure; SameSite=Lax";
      document.cookie = `${name}=; Max-Age=0${attrs}`;
      document.cookie = `${name}=${encodeURIComponent(JSON.stringify(shared))}; Max-Age=${CONSENT_LIFETIME_MS / 1000}${attrs}; Domain=corridora.ai`;
    },
  };
}

export function parseConsent(
  value: string | null,
  now = Date.now(),
): AnalyticsConsent {
  try {
    const choice = JSON.parse(value || "null") as Choice | null;
    if (
      choice?.policyVersion !== CONSENT_POLICY_VERSION ||
      !["granted", "denied"].includes(choice.analytics) ||
      !Number.isSafeInteger(choice.savedAt) ||
      !Number.isSafeInteger(choice.expiresAt) ||
      choice.savedAt > now ||
      choice.expiresAt <= now ||
      choice.expiresAt <= choice.savedAt ||
      choice.expiresAt - choice.savedAt > CONSENT_LIFETIME_MS
    )
      return "pending";
    return choice.analytics;
  } catch {
    return "pending";
  }
}

/** The storage accessor can throw when browser storage is unavailable. */
export function createAnalyticsConsent(options: {
  storage: () => StorageAccess;
  now?: () => number;
  schedule?: typeof setTimeout;
  cancel?: typeof clearTimeout;
}) {
  const now = options.now || Date.now;
  const schedule = options.schedule || setTimeout;
  const cancel = options.cancel || clearTimeout;
  const listeners = new Set<(choice: AnalyticsConsent) => void>();
  let current: AnalyticsConsent = "pending";
  let blocked = false;
  let revision = 0;
  let storedValue: string | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  function notify() {
    for (const listener of [...listeners]) {
      if (!listeners.has(listener)) continue;
      // A previous listener may synchronously replace the choice. Never deliver
      // its stale grant to the next subscriber after a nested withdrawal.
      try {
        listener(current);
      } catch {
        /* One UI subscriber cannot prevent withdrawal. */
      }
    }
  }
  function refresh(): AnalyticsConsent {
    let value: string | null = null;
    try {
      value = options.storage().getItem(CONSENT_KEY);
    } catch {
      /* Fail closed. */
    }
    const next = blocked ? "pending" : parseConsent(value, now());
    if (next !== current || value !== storedValue) {
      current = next;
      storedValue = value;
      revision++;
      notify();
    }
    if (timer !== undefined) cancel(timer);
    timer = undefined;
    if (next !== "pending" && listeners.size) {
      const expiresAt = (JSON.parse(value!) as Choice).expiresAt;
      timer = schedule(
        refresh,
        Math.min(expiresAt - now(), 24 * 60 * 60 * 1000),
      );
    }
    return current;
  }
  return {
    get: refresh,
    snapshot() {
      refresh();
      const record =
        current !== "pending" && storedValue
          ? (JSON.parse(storedValue) as Choice)
          : null;
      return {
        choice: current,
        revision,
        savedAt: record?.savedAt,
        expiresAt: record?.expiresAt,
      };
    },
    subscribe(listener: (choice: AnalyticsConsent) => void) {
      listeners.add(listener);
      listener(refresh());
      return () => {
        listeners.delete(listener);
        if (!listeners.size && timer !== undefined) {
          cancel(timer);
          timer = undefined;
        }
      };
    },
    save(analytics: "granted" | "denied"): boolean {
      blocked = true;
      // Rejection must stop collection even if saving the preference fails.
      if (analytics === "denied" && current !== "denied") {
        current = "denied";
        revision++;
        notify();
      }
      const savedAt = now();
      try {
        const value = JSON.stringify({
          policyVersion: CONSENT_POLICY_VERSION,
          analytics,
          savedAt,
          expiresAt: savedAt + CONSENT_LIFETIME_MS,
        } satisfies Choice);
        const storage = options.storage();
        storage.setItem(CONSENT_KEY, value);
        if (storage.getItem(CONSENT_KEY) !== value)
          throw new Error("Preference was not saved");
      } catch {
        // If the old grant could not be overwritten, it cannot authorize this tab.
        current = "pending";
        notify();
        return false;
      }
      blocked = false;
      return refresh() === analytics;
    },
  };
}

export type AnalyticsConsentStore = ReturnType<typeof createAnalyticsConsent>;

/** A host-only preference lets the routing Worker gate optional cohort cookies. */
export function consentCookie(
  snapshot: ReturnType<AnalyticsConsentStore["snapshot"]>,
  secure: boolean,
  now = Date.now(),
): string {
  const valid =
    snapshot.choice !== "pending" &&
    snapshot.savedAt !== undefined &&
    snapshot.expiresAt !== undefined;
  const record = valid
    ? {
        policyVersion: CONSENT_POLICY_VERSION,
        analytics: snapshot.choice,
        savedAt: snapshot.savedAt,
        expiresAt: snapshot.expiresAt,
      }
    : null;
  const value =
    record && parseConsent(JSON.stringify(record), now) !== "pending"
      ? encodeURIComponent(JSON.stringify(record))
      : "";
  const maxAge = value
    ? Math.max(0, Math.floor((snapshot.expiresAt! - now) / 1000))
    : 0;
  return `${CONSENT_COOKIE}=${value}; Path=/; SameSite=Lax; Max-Age=${maxAge}${secure ? "; Secure" : ""}`;
}

let browserStore: AnalyticsConsentStore | undefined;
export function analyticsConsent(): AnalyticsConsentStore {
  if (!browserStore) {
    const sharedDomain =
      location.hostname === "corridora.ai" ||
      location.hostname.endsWith(".corridora.ai");
    browserStore = createAnalyticsConsent({
      storage: () =>
        sharedDomain
          ? sharedCorridoraConsentStorage(document)
          : window.localStorage,
    });
    let previousCookie: string | undefined;
    let cleanupQueued = false;
    browserStore.subscribe(() => {
      const cookie = consentCookie(
        browserStore!.snapshot(),
        location.protocol === "https:",
      );
      // Do not rewrite the preference for every guarded telemetry observation.
      const identity = cookie.split("; Max-Age=")[0];
      if (identity === previousCookie) return;
      previousCookie = identity;
      try {
        document.cookie = cookie;
      } catch {
        /* The edge fails closed without the mirror. */
      }
      if (browserStore!.get() !== "granted" && !cleanupQueued) {
        cleanupQueued = true;
        queueMicrotask(() => {
          cleanupQueued = false;
          if (browserStore!.get() === "granted") return;
          // The optional cohort is HttpOnly. Let the router delete it now,
          // without waiting for another navigation or collecting analytics.
          void fetch("/api/config", {
            credentials: "same-origin",
            cache: "no-store",
            redirect: "error",
          }).catch(() => undefined);
        });
      }
    });
    const refresh = () => {
      browserStore?.get();
    };
    if (sharedDomain) {
      (
        window as Window & { cookieStore?: EventTarget }
      ).cookieStore?.addEventListener("change", refresh);
      window.setInterval(refresh, 1000);
    }
    window.addEventListener("storage", (event) => {
      if (event.key === CONSENT_KEY || event.key === null) refresh();
    });
    window.addEventListener("focus", refresh);
    window.addEventListener("pageshow", refresh);
    document.addEventListener("visibilitychange", refresh);
  }
  return browserStore;
}

export function openPrivacyPreferences() {
  window.dispatchEvent(new Event(OPEN_PREFERENCES_EVENT));
}
