import type {
  AnalyticsConsent,
  AnalyticsConsentStore,
} from "./analytics-consent";

export type RumConfig = {
  rumScriptUrl?: string;
  rumEndpoint?: string;
  rumAppName?: string;
  appVersion?: string;
  deploymentEnvironment?: string;
  experiment?: {
    id: string;
    arm: "control" | "candidate";
    unit: string;
  } | null;
};

type ConsentGuard = { isCurrent: () => boolean; expiresAt?: number };
type RumAgent = {
  setConsent(choice: AnalyticsConsent, guard?: ConsentGuard): Promise<void>;
};
declare global {
  interface Window {
    CorridoraRum?: {
      consentVersion?: number;
      init(config: {
        endpoint: string;
        ingestKey: string;
        serviceName: string;
        consent: AnalyticsConsent;
        resourceAttributes: Record<string, string>;
      }): RumAgent;
      setConsent(choice: AnalyticsConsent, guard?: ConsentGuard): Promise<void>;
      getConsent(): AnalyticsConsent;
    };
  }
}

/** The host choice is re-read after loading and immediately before each dispatch. */
export function connectRumConsent(
  config: RumConfig,
  store: AnalyticsConsentStore,
): () => void {
  if (!config.rumScriptUrl) return () => {};
  let source: URL;
  try {
    source = new URL(config.rumScriptUrl, location.origin);
  } catch {
    return () => {};
  }
  const ingestKey = source.searchParams.get("ckid");
  if (!ingestKey) return () => {};
  const endpoint = (
    config.rumEndpoint || "https://ingest.corridora.ai"
  ).replace(/\/$/, "");
  const attributes: Record<string, string> = {
    "service.namespace": "freebin",
    "deployment.environment.name": config.deploymentEnvironment || "production",
    ...(config.appVersion ? { "service.version": config.appVersion } : {}),
    ...(config.experiment
      ? {
          "experiment.id": config.experiment.id,
          "experiment.arm": config.experiment.arm,
          "experiment.unit": config.experiment.unit,
        }
      : {}),
  };
  let disposed = false;
  let revision = 0;
  let previous: string | undefined;
  let loading: Promise<boolean> | undefined;
  let metricRequest: AbortController | undefined;
  let firstFrame: number | undefined;
  let secondFrame: number | undefined;
  let agent: RumAgent | undefined;
  function valid(epoch: number): boolean {
    if (disposed || epoch !== revision) return false;
    const choice = store.get();
    return !disposed && epoch === revision && choice === "granted";
  }

  function cancelMetric() {
    if (firstFrame !== undefined) cancelAnimationFrame(firstFrame);
    if (secondFrame !== undefined) cancelAnimationFrame(secondFrame);
    firstFrame = secondFrame = undefined;
    metricRequest?.abort();
    metricRequest = undefined;
  }

  function load(epoch: number): Promise<boolean> {
    if (!valid(epoch)) return Promise.resolve(false);
    if (window.CorridoraRum)
      return Promise.resolve(
        (window.CorridoraRum.consentVersion ?? 0) >= 2 &&
          typeof window.CorridoraRum.setConsent === "function",
      );
    return (loading ??= new Promise<boolean>((resolve) => {
      let script = document.querySelector<HTMLScriptElement>(
        "script[data-freebin-rum]",
      );
      const fresh = !script;
      if (!script) {
        script = document.createElement("script");
        script.src = source.href;
        // Dynamically inserted scripts load asynchronously; defer only affects
        // scripts encountered by the HTML parser.
        script.async = true;
        script.dataset.freebinRum = "true";
        // Programmatic pending initialization supplies all experiment metadata.
        // Never provide data-endpoint: even an older bundle must not auto-start.
        script.dataset.consent = "pending";
        script.dataset.service = config.rumAppName || "freebin-web";
        script.dataset.serviceNamespace = "freebin";
        script.dataset.env = config.deploymentEnvironment || "production";
        if (config.appVersion) script.dataset.version = config.appVersion;
      }
      script.addEventListener(
        "load",
        () =>
          resolve(
            (window.CorridoraRum?.consentVersion ?? 0) >= 2 &&
              typeof window.CorridoraRum?.setConsent === "function",
          ),
        { once: true },
      );
      script.addEventListener(
        "error",
        () => {
          script.remove();
          loading = undefined;
          resolve(false);
        },
        { once: true },
      );
      if (fresh && valid(epoch)) document.head.appendChild(script);
      else if (fresh) resolve(false);
    }));
  }

  function sendElementCount(epoch: number) {
    firstFrame = requestAnimationFrame(() => {
      firstFrame = undefined;
      secondFrame = requestAnimationFrame(() => {
        secondFrame = undefined;
        if (!valid(epoch)) return;
        const body = JSON.stringify({
          resourceMetrics: [
            {
              resource: {
                attributes: Object.entries({
                  ...attributes,
                  "service.name": config.rumAppName || "freebin-web",
                }).map(([key, value]) => ({
                  key,
                  value: { stringValue: value },
                })),
              },
              scopeMetrics: [
                {
                  scope: {
                    name: "freebin.browser",
                    version: config.appVersion || "unknown",
                  },
                  metrics: [
                    {
                      name: "browser.dom.element.count",
                      description:
                        "Number of DOM elements on the page after analytics consent",
                      unit: "{element}",
                      gauge: {
                        dataPoints: [
                          {
                            timeUnixNano: (
                              BigInt(Date.now()) * 1_000_000n
                            ).toString(),
                            asInt: String(
                              document.querySelectorAll("*").length,
                            ),
                          },
                        ],
                      },
                    },
                  ],
                },
              ],
            },
          ],
        });
        if (!valid(epoch)) return;
        metricRequest = new AbortController();
        void fetch(`${endpoint}/v1/metrics`, {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "x-corridora-key": ingestKey!,
            "x-corridora-ingest-source": "rum",
          },
          body,
          signal: metricRequest.signal,
          credentials: "omit",
          keepalive: true,
          mode: "cors",
        }).catch(() => undefined);
      });
    });
  }

  const unsubscribe = store.subscribe(() => {
    const snapshot = store.snapshot();
    const choice = snapshot.choice;
    const signature = `${choice}:${snapshot.revision}`;
    if (disposed || signature === previous) return;
    previous = signature;
    const epoch = ++revision;
    cancelMetric();
    if (choice !== "granted") {
      // Agent gates close synchronously, before its cleanup promise settles.
      void window.CorridoraRum?.setConsent?.(choice).catch(() => undefined);
      return;
    }
    if (!valid(epoch)) return;
    void load(epoch)
      .then(async (supported) => {
        if (!supported || !valid(epoch)) return;
        const api = window.CorridoraRum!;
        agent ??= api.init({
          endpoint,
          ingestKey: ingestKey!,
          serviceName: config.rumAppName || "freebin-web",
          consent: "pending",
          resourceAttributes: attributes,
        });
        if (!valid(epoch)) return;
        await agent.setConsent("granted", {
          isCurrent: () => valid(epoch),
          expiresAt: snapshot.expiresAt,
        });
        if (valid(epoch)) sendElementCount(epoch);
        // A newer choice has its own transition. An old completion must never
        // replace that transition's guarded grant or revoke a new connection.
      })
      .catch(() => undefined);
  });
  return () => {
    disposed = true;
    revision++;
    unsubscribe();
    cancelMetric();
    void window.CorridoraRum?.setConsent?.("pending").catch(() => undefined);
  };
}
