<script lang="ts">
  import { navigate } from "@/src/lib/browser";
  import { untrack } from "svelte";
  import { appFetch as fetch, appPath, appEventSource } from "@/mount-path.js";
  import { invalidateAll } from "@/src/lib/browser";
  import "./styles/Inspector.css";
  import RequestBody from "./RequestBody.svelte";
  import RequestHistogram from "./RequestHistogram.svelte";
  type BinView =
    "requests" | "config" | "rules" | "histogram" | "audit" | "delete";
  let { data = {}, form, readOnly: publicDemo = false }: any = $props();
  // New snapshots for the same bin must not rerun navigation and form setup.
  let binId = $derived(data.id);
  const router = {
    push: (url: string) => navigate(url),
    replace: (url: string) => navigate(url, true),
  };
  let interactions = $state<any[]>([]);
  function setInteractions(
    value:
      | typeof interactions
      | ((previous: typeof interactions) => typeof interactions),
  ) {
    interactions = typeof value === "function" ? value(interactions) : value;
  }
  let expandedId = $state<string | null>(null);
  function setExpandedId(
    value:
      typeof expandedId | ((previous: typeof expandedId) => typeof expandedId),
  ) {
    expandedId = typeof value === "function" ? value(expandedId) : value;
  }
  let loading = $state(true);
  function setLoading(
    value: typeof loading | ((previous: typeof loading) => typeof loading),
  ) {
    loading = typeof value === "function" ? value(loading) : value;
  }
  let copied = $state(false);
  function setCopied(
    value: typeof copied | ((previous: typeof copied) => typeof copied),
  ) {
    copied = typeof value === "function" ? value(copied) : value;
  }
  let error = $state("");
  function setError(
    value: typeof error | ((previous: typeof error) => typeof error),
  ) {
    error = typeof value === "function" ? value(error) : value;
  }
  let query = $state("");
  function setQuery(
    value: typeof query | ((previous: typeof query) => typeof query),
  ) {
    query = typeof value === "function" ? value(query) : value;
  }
  let locationReady = $state(false);
  function setLocationReady(
    value:
      | typeof locationReady
      | ((previous: typeof locationReady) => typeof locationReady),
  ) {
    locationReady = typeof value === "function" ? value(locationReady) : value;
  }
  let methodFilter = $state("ALL");
  function setMethodFilter(
    value:
      | typeof methodFilter
      | ((previous: typeof methodFilter) => typeof methodFilter),
  ) {
    methodFilter = typeof value === "function" ? value(methodFilter) : value;
  }
  let showAdvancedFilters = $state(false);
  function setShowAdvancedFilters(
    value:
      | typeof showAdvancedFilters
      | ((previous: typeof showAdvancedFilters) => typeof showAdvancedFilters),
  ) {
    showAdvancedFilters =
      typeof value === "function" ? value(showAdvancedFilters) : value;
  }
  let timeFrom = $state("");
  function setTimeFrom(
    value: typeof timeFrom | ((previous: typeof timeFrom) => typeof timeFrom),
  ) {
    timeFrom = typeof value === "function" ? value(timeFrom) : value;
  }
  let timeTo = $state("");
  function setTimeTo(
    value: typeof timeTo | ((previous: typeof timeTo) => typeof timeTo),
  ) {
    timeTo = typeof value === "function" ? value(timeTo) : value;
  }
  let pathFilter = $state("");
  function setPathFilter(
    value:
      typeof pathFilter | ((previous: typeof pathFilter) => typeof pathFilter),
  ) {
    pathFilter = typeof value === "function" ? value(pathFilter) : value;
  }
  let contentTypeFilter = $state("");
  function setContentTypeFilter(
    value:
      | typeof contentTypeFilter
      | ((previous: typeof contentTypeFilter) => typeof contentTypeFilter),
  ) {
    contentTypeFilter =
      typeof value === "function" ? value(contentTypeFilter) : value;
  }
  let headerFilter = $state("");
  function setHeaderFilter(
    value:
      | typeof headerFilter
      | ((previous: typeof headerFilter) => typeof headerFilter),
  ) {
    headerFilter = typeof value === "function" ? value(headerFilter) : value;
  }
  let headerValueFilter = $state("");
  function setHeaderValueFilter(
    value:
      | typeof headerValueFilter
      | ((previous: typeof headerValueFilter) => typeof headerValueFilter),
  ) {
    headerValueFilter =
      typeof value === "function" ? value(headerValueFilter) : value;
  }
  let bodyFieldFilter = $state("");
  function setBodyFieldFilter(
    value:
      | typeof bodyFieldFilter
      | ((previous: typeof bodyFieldFilter) => typeof bodyFieldFilter),
  ) {
    bodyFieldFilter =
      typeof value === "function" ? value(bodyFieldFilter) : value;
  }
  let bodyValueFilter = $state("");
  function setBodyValueFilter(
    value:
      | typeof bodyValueFilter
      | ((previous: typeof bodyValueFilter) => typeof bodyValueFilter),
  ) {
    bodyValueFilter =
      typeof value === "function" ? value(bodyValueFilter) : value;
  }
  let pageSize = $state("10");
  function setPageSize(
    value: typeof pageSize | ((previous: typeof pageSize) => typeof pageSize),
  ) {
    pageSize = typeof value === "function" ? value(pageSize) : value;
  }
  let currentPage = $state(1);
  function setCurrentPage(
    value:
      | typeof currentPage
      | ((previous: typeof currentPage) => typeof currentPage),
  ) {
    currentPage = typeof value === "function" ? value(currentPage) : value;
  }
  let requestListElement = $state<HTMLDivElement | null>(null);
  let selectedIds = $state<string[]>([]);
  function setSelectedIds(
    value:
      | typeof selectedIds
      | ((previous: typeof selectedIds) => typeof selectedIds),
  ) {
    selectedIds = typeof value === "function" ? value(selectedIds) : value;
  }
  let bulkBusy = $state(false);
  function setBulkBusy(
    value: typeof bulkBusy | ((previous: typeof bulkBusy) => typeof bulkBusy),
  ) {
    bulkBusy = typeof value === "function" ? value(bulkBusy) : value;
  }
  let bulkReplayUrl = $state("");
  function setBulkReplayUrl(
    value:
      | typeof bulkReplayUrl
      | ((previous: typeof bulkReplayUrl) => typeof bulkReplayUrl),
  ) {
    bulkReplayUrl = typeof value === "function" ? value(bulkReplayUrl) : value;
  }
  let bulkProgress = $state<
    Array<{
      id: string;
      method: string;
      path: string;
      operation: string;
      status: string;
      detail: string;
    }>
  >([]);
  function setBulkProgress(
    value:
      | typeof bulkProgress
      | ((previous: typeof bulkProgress) => typeof bulkProgress),
  ) {
    bulkProgress = typeof value === "function" ? value(bulkProgress) : value;
  }
  let binView = $state<BinView>("requests");
  function setBinView(
    value: typeof binView | ((previous: typeof binView) => typeof binView),
  ) {
    binView = typeof value === "function" ? value(binView) : value;
  }
  let settingsMenuOpen = $state(false);
  function setSettingsMenuOpen(
    value:
      | typeof settingsMenuOpen
      | ((previous: typeof settingsMenuOpen) => typeof settingsMenuOpen),
  ) {
    settingsMenuOpen =
      typeof value === "function" ? value(settingsMenuOpen) : value;
  }
  let settingsMenu = $state<HTMLDivElement | null>(null);
  let settingsButton = $state<HTMLButtonElement | null>(null);
  let viewHeading = $state<HTMLHeadingElement | null>(null);
  let deleteConfirmation = $state("");
  function setDeleteConfirmation(
    value:
      | typeof deleteConfirmation
      | ((previous: typeof deleteConfirmation) => typeof deleteConfirmation),
  ) {
    deleteConfirmation =
      typeof value === "function" ? value(deleteConfirmation) : value;
  }
  let deletingBin = $state(false);
  function setDeletingBin(
    value:
      | typeof deletingBin
      | ((previous: typeof deletingBin) => typeof deletingBin),
  ) {
    deletingBin = typeof value === "function" ? value(deletingBin) : value;
  }
  let auditEvents = $state<any[]>([]);
  function setAuditEvents(
    value:
      | typeof auditEvents
      | ((previous: typeof auditEvents) => typeof auditEvents),
  ) {
    auditEvents = typeof value === "function" ? value(auditEvents) : value;
  }
  let savingSettings = $state(false);
  function setSavingSettings(
    value:
      | typeof savingSettings
      | ((previous: typeof savingSettings) => typeof savingSettings),
  ) {
    savingSettings =
      typeof value === "function" ? value(savingSettings) : value;
  }
  let responseStatus = $state(200);
  function setResponseStatus(
    value:
      | typeof responseStatus
      | ((previous: typeof responseStatus) => typeof responseStatus),
  ) {
    responseStatus =
      typeof value === "function" ? value(responseStatus) : value;
  }
  let responseBody = $state('{"ok":true,"captured":true}');
  function setResponseBody(
    value:
      | typeof responseBody
      | ((previous: typeof responseBody) => typeof responseBody),
  ) {
    responseBody = typeof value === "function" ? value(responseBody) : value;
  }
  let responseContentType = $state("application/json; charset=utf-8");
  function setResponseContentType(
    value:
      | typeof responseContentType
      | ((previous: typeof responseContentType) => typeof responseContentType),
  ) {
    responseContentType =
      typeof value === "function" ? value(responseContentType) : value;
  }
  let responseHeaders = $state("{}");
  function setResponseHeaders(
    value:
      | typeof responseHeaders
      | ((previous: typeof responseHeaders) => typeof responseHeaders),
  ) {
    responseHeaders =
      typeof value === "function" ? value(responseHeaders) : value;
  }
  let forwardingEnabled = $state(false);
  function setForwardingEnabled(
    value:
      | typeof forwardingEnabled
      | ((previous: typeof forwardingEnabled) => typeof forwardingEnabled),
  ) {
    forwardingEnabled =
      typeof value === "function" ? value(forwardingEnabled) : value;
  }
  let forwardingUrl = $state("");
  function setForwardingUrl(
    value:
      | typeof forwardingUrl
      | ((previous: typeof forwardingUrl) => typeof forwardingUrl),
  ) {
    forwardingUrl = typeof value === "function" ? value(forwardingUrl) : value;
  }
  let forwardingAuthHeaders = $state("");
  function setForwardingAuthHeaders(
    value:
      | typeof forwardingAuthHeaders
      | ((
          previous: typeof forwardingAuthHeaders,
        ) => typeof forwardingAuthHeaders),
  ) {
    forwardingAuthHeaders =
      typeof value === "function" ? value(forwardingAuthHeaders) : value;
  }
  let forwardingConditions = $state<
    Array<{ source: string; key: string; operator: string; value: string }>
  >([]);
  function setForwardingConditions(
    value:
      | typeof forwardingConditions
      | ((
          previous: typeof forwardingConditions,
        ) => typeof forwardingConditions),
  ) {
    forwardingConditions =
      typeof value === "function" ? value(forwardingConditions) : value;
  }
  let replayUrl = $state("");
  function setReplayUrl(
    value:
      typeof replayUrl | ((previous: typeof replayUrl) => typeof replayUrl),
  ) {
    replayUrl = typeof value === "function" ? value(replayUrl) : value;
  }
  let replayMethod = $state("POST");
  function setReplayMethod(
    value:
      | typeof replayMethod
      | ((previous: typeof replayMethod) => typeof replayMethod),
  ) {
    replayMethod = typeof value === "function" ? value(replayMethod) : value;
  }
  let replayPath = $state("/");
  function setReplayPath(
    value:
      typeof replayPath | ((previous: typeof replayPath) => typeof replayPath),
  ) {
    replayPath = typeof value === "function" ? value(replayPath) : value;
  }
  let replayQuery = $state("{}");
  function setReplayQuery(
    value:
      | typeof replayQuery
      | ((previous: typeof replayQuery) => typeof replayQuery),
  ) {
    replayQuery = typeof value === "function" ? value(replayQuery) : value;
  }
  let replayHeaders = $state("{}");
  function setReplayHeaders(
    value:
      | typeof replayHeaders
      | ((previous: typeof replayHeaders) => typeof replayHeaders),
  ) {
    replayHeaders = typeof value === "function" ? value(replayHeaders) : value;
  }
  let replayBody = $state("");
  function setReplayBody(
    value:
      typeof replayBody | ((previous: typeof replayBody) => typeof replayBody),
  ) {
    replayBody = typeof value === "function" ? value(replayBody) : value;
  }
  let replayAttempts = $state<any[]>([]);
  function setReplayAttempts(
    value:
      | typeof replayAttempts
      | ((previous: typeof replayAttempts) => typeof replayAttempts),
  ) {
    replayAttempts =
      typeof value === "function" ? value(replayAttempts) : value;
  }
  let forwardAttempts = $state<any[]>([]);
  function setForwardAttempts(
    value:
      | typeof forwardAttempts
      | ((previous: typeof forwardAttempts) => typeof forwardAttempts),
  ) {
    forwardAttempts =
      typeof value === "function" ? value(forwardAttempts) : value;
  }
  let replayBusy = $state(false);
  function setReplayBusy(
    value:
      typeof replayBusy | ((previous: typeof replayBusy) => typeof replayBusy),
  ) {
    replayBusy = typeof value === "function" ? value(replayBusy) : value;
  }
  let curlCopied = $state(false);
  function setCurlCopied(
    value:
      typeof curlCopied | ((previous: typeof curlCopied) => typeof curlCopied),
  ) {
    curlCopied = typeof value === "function" ? value(curlCopied) : value;
  }
  let actionMessage = $state("");
  function setActionMessage(
    value:
      | typeof actionMessage
      | ((previous: typeof actionMessage) => typeof actionMessage),
  ) {
    actionMessage = typeof value === "function" ? value(actionMessage) : value;
  }
  let binPublicShareToken = $state<string | null>(null);
  function setBinPublicShareToken(
    value:
      | typeof binPublicShareToken
      | ((previous: typeof binPublicShareToken) => typeof binPublicShareToken),
  ) {
    binPublicShareToken =
      typeof value === "function" ? value(binPublicShareToken) : value;
  }
  let binName = $state("");
  function setBinName(
    value: typeof binName | ((previous: typeof binName) => typeof binName),
  ) {
    binName = typeof value === "function" ? value(binName) : value;
  }
  let binAccess = $state<{
    organizationId: string | null;
    canManage: boolean;
  } | null>(null);
  function setBinAccess(
    value:
      typeof binAccess | ((previous: typeof binAccess) => typeof binAccess),
  ) {
    binAccess = typeof value === "function" ? value(binAccess) : value;
  }
  let organizationBin = $derived(!!binAccess?.organizationId);
  let readOnly = $derived(
    publicDemo || !binAccess || (organizationBin && !binAccess.canManage),
  );
  let rules = $state<any[]>([]);
  function setRules(
    value: typeof rules | ((previous: typeof rules) => typeof rules),
  ) {
    rules = typeof value === "function" ? value(rules) : value;
  }
  let editingRuleId = $state<string | null>(null);
  function setEditingRuleId(
    value:
      | typeof editingRuleId
      | ((previous: typeof editingRuleId) => typeof editingRuleId),
  ) {
    editingRuleId = typeof value === "function" ? value(editingRuleId) : value;
  }
  let ruleName = $state("");
  function setRuleName(
    value: typeof ruleName | ((previous: typeof ruleName) => typeof ruleName),
  ) {
    ruleName = typeof value === "function" ? value(ruleName) : value;
  }
  let ruleEnabled = $state(true);
  function setRuleEnabled(
    value:
      | typeof ruleEnabled
      | ((previous: typeof ruleEnabled) => typeof ruleEnabled),
  ) {
    ruleEnabled = typeof value === "function" ? value(ruleEnabled) : value;
  }
  let ruleConditions = $state(
    '[\n  { "source": "method", "operator": "equals", "value": "POST" }\n]',
  );
  function setRuleConditions(
    value:
      | typeof ruleConditions
      | ((previous: typeof ruleConditions) => typeof ruleConditions),
  ) {
    ruleConditions =
      typeof value === "function" ? value(ruleConditions) : value;
  }
  let ruleStatus = $state(200);
  function setRuleStatus(
    value:
      typeof ruleStatus | ((previous: typeof ruleStatus) => typeof ruleStatus),
  ) {
    ruleStatus = typeof value === "function" ? value(ruleStatus) : value;
  }
  let ruleBody = $state('{"matched":true}');
  function setRuleBody(
    value: typeof ruleBody | ((previous: typeof ruleBody) => typeof ruleBody),
  ) {
    ruleBody = typeof value === "function" ? value(ruleBody) : value;
  }
  let ruleContentType = $state("application/json; charset=utf-8");
  function setRuleContentType(
    value:
      | typeof ruleContentType
      | ((previous: typeof ruleContentType) => typeof ruleContentType),
  ) {
    ruleContentType =
      typeof value === "function" ? value(ruleContentType) : value;
  }
  let ruleHeaders = $state("{}");
  function setRuleHeaders(
    value:
      | typeof ruleHeaders
      | ((previous: typeof ruleHeaders) => typeof ruleHeaders),
  ) {
    ruleHeaders = typeof value === "function" ? value(ruleHeaders) : value;
  }
  let ruleDelayMs = $state(0);
  function setRuleDelayMs(
    value:
      | typeof ruleDelayMs
      | ((previous: typeof ruleDelayMs) => typeof ruleDelayMs),
  ) {
    ruleDelayMs = typeof value === "function" ? value(ruleDelayMs) : value;
  }
  let ruleTestInput = $state(
    '{\n  "method": "POST",\n  "path": "/",\n  "query": {},\n  "headers": {},\n  "body": "{}",\n  "contentType": "application/json"\n}',
  );
  function setRuleTestInput(
    value:
      | typeof ruleTestInput
      | ((previous: typeof ruleTestInput) => typeof ruleTestInput),
  ) {
    ruleTestInput = typeof value === "function" ? value(ruleTestInput) : value;
  }
  let endpoint = $derived(
    typeof window === "undefined"
      ? `/b/${data.id}`
      : `${location.origin}${appPath(`/b/${data.id}`)}`,
  );
  let methods = $derived(
    [...new Set(interactions.map((item) => String(item.method)))].sort(),
  );
  function bodyField(body: unknown, path: string) {
    if (!path) return undefined;
    let parsed: unknown;
    try {
      parsed = typeof body === "string" ? JSON.parse(body) : body;
    } catch {
      return undefined;
    }
    return path
      .split(".")
      .reduce<unknown>(
        (value, part) =>
          value && typeof value === "object"
            ? (value as Record<string, unknown>)[part]
            : undefined,
        parsed,
      );
  }
  let filteredInteractions = $derived(
    interactions.filter((item) => {
      const matchesMethod =
        methodFilter === "ALL" || item.method === methodFilter;
      const needle = query.trim().toLowerCase();
      const matchesQuery =
        !needle || JSON.stringify(item).toLowerCase().includes(needle);
      const timestamp = Date.parse(item.timestamp);
      const matchesFrom =
        !timeFrom || timestamp >= new Date(timeFrom).getTime();
      const matchesTo = !timeTo || timestamp <= new Date(timeTo).getTime();
      const matchesPath =
        !pathFilter.trim() ||
        String(item.path || "")
          .toLowerCase()
          .includes(pathFilter.trim().toLowerCase());
      const contentType = String(
        item.contentType || item.headers?.["content-type"] || "",
      );
      const matchesContentType =
        !contentTypeFilter.trim() ||
        contentType
          .toLowerCase()
          .includes(contentTypeFilter.trim().toLowerCase());
      const normalizedHeaders = Object.fromEntries(
        Object.entries(item.headers || {}).map(([key, value]) => [
          key.toLowerCase(),
          String(value),
        ]),
      );
      const requestedHeader = headerFilter.trim().toLowerCase();
      const headerValue = requestedHeader
        ? normalizedHeaders[requestedHeader]
        : undefined;
      const matchesHeader =
        !requestedHeader ||
        (headerValue !== undefined &&
          (!headerValueFilter.trim() ||
            headerValue
              .toLowerCase()
              .includes(headerValueFilter.trim().toLowerCase())));
      const requestedBodyField = bodyFieldFilter.trim();
      const fieldValue = requestedBodyField
        ? bodyField(item.body, requestedBodyField)
        : undefined;
      const matchesBodyField =
        !requestedBodyField ||
        (fieldValue !== undefined &&
          (!bodyValueFilter.trim() ||
            JSON.stringify(fieldValue)
              .toLowerCase()
              .includes(bodyValueFilter.trim().toLowerCase())));
      return (
        matchesMethod &&
        matchesQuery &&
        matchesFrom &&
        matchesTo &&
        matchesPath &&
        matchesContentType &&
        matchesHeader &&
        matchesBodyField
      );
    }),
  );
  let totalPages = $derived(
    pageSize === "all"
      ? 1
      : Math.max(1, Math.ceil(filteredInteractions.length / Number(pageSize))),
  );
  let pagedInteractions = $derived(
    pageSize === "all"
      ? filteredInteractions
      : filteredInteractions.slice(
          (currentPage - 1) * Number(pageSize),
          currentPage * Number(pageSize),
        ),
  );
  let firstResult = $derived(
    filteredInteractions.length
      ? pageSize === "all"
        ? 1
        : (currentPage - 1) * Number(pageSize) + 1
      : 0,
  );
  let lastResult = $derived(
    pageSize === "all"
      ? filteredInteractions.length
      : Math.min(currentPage * Number(pageSize), filteredInteractions.length),
  );
  let pageNumbers = $derived(
    (() => {
      if (totalPages <= 7)
        return Array.from({ length: totalPages }, (_, index) => index + 1);
      const nearby = new Set([
        1,
        totalPages,
        currentPage - 1,
        currentPage,
        currentPage + 1,
      ]);
      const pages = [...nearby]
        .filter((page) => page >= 1 && page <= totalPages)
        .sort((a, b) => a - b);
      const compact: Array<number | "ellipsis"> = [];
      for (const page of pages) {
        const previous = compact.at(-1);
        if (typeof previous === "number" && page - previous > 1)
          compact.push("ellipsis");
        compact.push(page);
      }
      return compact;
    })(),
  );
  let pageIsSelected = $derived(
    pagedInteractions.length > 0 &&
      pagedInteractions.every((item) => selectedIds.includes(item.id)),
  );
  let advancedFilterCount = $derived(
    [
      timeFrom,
      timeTo,
      pathFilter,
      contentTypeFilter,
      headerFilter,
      headerValueFilter,
      bodyFieldFilter,
      bodyValueFilter,
    ].filter((value) => value.trim()).length,
  );
  const responseBytes = (value: string) =>
    new TextEncoder().encode(value).byteLength;
  function stateUrl(page = currentPage) {
    const params = new URLSearchParams();
    if (page > 1) params.set("page", String(page));
    if (pageSize !== "10") params.set("pageSize", pageSize);
    if (query.trim()) params.set("q", query.trim());
    if (methodFilter !== "ALL") params.set("method", methodFilter);
    if (timeFrom) params.set("from", timeFrom);
    if (timeTo) params.set("to", timeTo);
    if (pathFilter.trim()) params.set("path", pathFilter.trim());
    if (contentTypeFilter.trim())
      params.set("contentType", contentTypeFilter.trim());
    if (headerFilter.trim()) params.set("header", headerFilter.trim());
    if (headerValueFilter.trim())
      params.set("headerValue", headerValueFilter.trim());
    if (bodyFieldFilter.trim()) params.set("bodyField", bodyFieldFilter.trim());
    if (bodyValueFilter.trim()) params.set("bodyValue", bodyValueFilter.trim());
    const path =
      typeof location === "undefined" ? `/bin/${data.id}` : location.pathname;
    return `${path}${params.size ? `?${params}` : ""}`;
  }
  function applyLocationState() {
    const params = new URLSearchParams(location.search);
    const restoredPageSize = params.get("pageSize") || "10";
    setPageSize(
      ["10", "25", "50", "all"].includes(restoredPageSize)
        ? restoredPageSize
        : "10",
    );
    setQuery(params.get("q") || "");
    setMethodFilter(params.get("method") || "ALL");
    setTimeFrom(params.get("from") || "");
    setTimeTo(params.get("to") || "");
    setPathFilter(params.get("path") || "");
    setContentTypeFilter(params.get("contentType") || "");
    setHeaderFilter(params.get("header") || "");
    setHeaderValueFilter(params.get("headerValue") || "");
    setBodyFieldFilter(params.get("bodyField") || "");
    setBodyValueFilter(params.get("bodyValue") || "");
    setShowAdvancedFilters(
      [
        "from",
        "to",
        "path",
        "contentType",
        "header",
        "headerValue",
        "bodyField",
        "bodyValue",
      ].some((key) => Boolean(params.get(key))),
    );
    setLocationReady(true);
    setCurrentPage(
      Math.max(Number.parseInt(params.get("page") || "1", 10) || 1, 1),
    );
    setExpandedId(null);
  }
  function goToPage(page: number) {
    setCurrentPage(Math.min(Math.max(page, 1), totalPages));
    setExpandedId(null);
    history.pushState(
      {},
      "",
      stateUrl(Math.min(Math.max(page, 1), totalPages)),
    );
    requestAnimationFrame(() =>
      requestListElement?.scrollIntoView({
        behavior: "smooth",
        block: "start",
      }),
    );
  }
  function filtersChanged() {
    setCurrentPage(1);
    setExpandedId(null);
    history.replaceState({}, "", stateUrl(1));
  }
  function searchChanged(event: any) {
    setQuery((event.currentTarget as HTMLInputElement).value);
    filtersChanged();
  }
  function methodChanged(event: any) {
    setMethodFilter((event.currentTarget as HTMLSelectElement).value);
    filtersChanged();
  }
  function pageSizeChanged() {
    setCurrentPage(1);
    setExpandedId(null);
    history.pushState({}, "", stateUrl(1));
  }
  function pageSizeSelected(event: any) {
    setPageSize((event.currentTarget as HTMLSelectElement).value);
    pageSizeChanged();
  }
  function clearAdvancedFilters() {
    setTimeFrom("");
    setTimeTo("");
    setPathFilter("");
    setContentTypeFilter("");
    setHeaderFilter("");
    setHeaderValueFilter("");
    setBodyFieldFilter("");
    setBodyValueFilter("");
    filtersChanged();
  }
  async function refresh() {
    if (publicDemo) return data.interactions || [];
    try {
      const response = await fetch(
        `/api/v1/bins/${data.id}/interactions?limit=all`,
      );
      const result = (await response.json()) as {
        error?: string;
        interactions: any[];
      };
      if (!response.ok) throw new Error(result.error);
      setInteractions(result.interactions);
      setSelectedIds((previous) =>
        previous.filter((id) =>
          result.interactions.some((item) => item.id === id),
        ),
      );
      if (expandedId) void loadForwardAttempts(expandedId);
      setError("");
      return result.interactions;
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load requests",
      );
    } finally {
      setLoading(false);
    }
  }
  async function loadSettings() {
    const response = publicDemo ? null : await fetch(`/api/v1/bins/${data.id}`);
    const result = (
      publicDemo ? { bin: data.bin } : await response!.json()
    ) as {
      bin?: any;
    };
    if ((!publicDemo && !response!.ok) || !result.bin) return;
    const organizationId =
      typeof result.bin.organizationId === "string"
        ? result.bin.organizationId
        : null;
    setBinAccess({ organizationId, canManage: result.bin.canManage === true });
    setResponseStatus(result.bin.responseStatus);
    setResponseBody(result.bin.responseBody);
    setResponseContentType(result.bin.responseContentType);
    setResponseHeaders(JSON.stringify(result.bin.responseHeaders, null, 2));
    setForwardingEnabled(Boolean(Number(result.bin.forwardingEnabled)));
    setForwardingUrl(result.bin.forwardingUrl || "");
    setForwardingAuthHeaders(
      (result.bin.forwardingAuthHeaders || []).join(", "),
    );
    setForwardingConditions(
      (result.bin.forwardingConditions || []).map(
        (condition: {
          source: string;
          key?: string;
          operator: string;
          value?: string;
        }) => ({
          source: condition.source,
          key: condition.key || "",
          operator: condition.operator,
          value: condition.value || "",
        }),
      ),
    );
    setBinPublicShareToken(organizationId ? null : result.bin.publicShareToken);
    setBinName(result.bin.name || data.id);
  }
  function resetRuleForm() {
    setEditingRuleId(null);
    setRuleName("");
    setRuleEnabled(true);
    setRuleConditions(
      '[\n  { "source": "method", "operator": "equals", "value": "POST" }\n]',
    );
    setRuleStatus(200);
    setRuleBody('{"matched":true}');
    setRuleContentType("application/json; charset=utf-8");
    setRuleHeaders("{}");
    setRuleDelayMs(0);
  }
  async function loadRules() {
    if (publicDemo) {
      setRules(data.rules || []);
      return;
    }
    const response = await fetch(`/api/v1/bins/${data.id}/rules`);
    const result = (await response.json()) as {
      rules?: any[];
    };
    if (response.ok) setRules(result.rules || []);
  }
  function editRule(rule: any) {
    setEditingRuleId(rule.id);
    setRuleName(rule.name);
    setRuleEnabled(rule.enabled);
    setRuleConditions(JSON.stringify(rule.conditions, null, 2));
    setRuleStatus(rule.responseStatus);
    setRuleBody(rule.responseBody);
    setRuleContentType(rule.responseContentType);
    setRuleHeaders(JSON.stringify(rule.responseHeaders, null, 2));
    setRuleDelayMs(rule.responseDelayMs);
  }
  async function saveRule() {
    if (readOnly) return;
    setActionMessage("");
    try {
      const payload = {
        name: ruleName,
        enabled: ruleEnabled,
        conditions: JSON.parse(ruleConditions),
        responseStatus: ruleStatus,
        responseBody: ruleBody,
        responseContentType: ruleContentType,
        responseHeaders: JSON.parse(ruleHeaders),
        responseDelayMs: ruleDelayMs,
      };
      const response = await fetch(
        `/api/v1/bins/${data.id}/rules${editingRuleId ? `/${editingRuleId}` : ""}`,
        {
          method: editingRuleId ? "PATCH" : "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(payload),
        },
      );
      const result = (await response.json()) as {
        error?: string;
      };
      if (!response.ok) throw new Error(result.error || "Could not save rule");
      await loadRules();
      resetRuleForm();
      setActionMessage("Response rule saved");
    } catch (cause) {
      setActionMessage(
        cause instanceof Error ? cause.message : "Could not save rule",
      );
    }
  }
  async function deleteRule(rule: any) {
    if (readOnly) return;
    if (!confirm(`Delete response rule “${rule.name}”?`)) return;
    const response = await fetch(`/api/v1/bins/${data.id}/rules/${rule.id}`, {
      method: "DELETE",
    });
    if (!response.ok) {
      setActionMessage("Could not delete rule");
      return;
    }
    await loadRules();
    if (editingRuleId === rule.id) resetRuleForm();
    setActionMessage("Response rule deleted");
  }
  async function moveRule(index: number, direction: number) {
    if (readOnly) return;
    const target = index + direction;
    if (target < 0 || target >= rules.length) return;
    const ordered = [...rules];
    [ordered[index], ordered[target]] = [ordered[target], ordered[index]];
    const response = await fetch(`/api/v1/bins/${data.id}/rules`, {
      method: "PUT",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ ruleIds: ordered.map((rule) => rule.id) }),
    });
    if (response.ok) setRules(ordered);
    else setActionMessage("Could not reorder rules");
  }
  async function testRules() {
    if (readOnly) return;
    try {
      const response = await fetch(`/api/v1/bins/${data.id}/rules/test`, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(JSON.parse(ruleTestInput)),
      });
      const result = (await response.json()) as {
        error?: string;
        matched?: {
          name: string;
          responseStatus: number;
        } | null;
      };
      if (!response.ok) throw new Error(result.error || "Could not test rules");
      setActionMessage(
        result.matched
          ? `Matched “${result.matched.name}” → ${result.matched.responseStatus}`
          : "No enabled rule matched; the bin fallback response will be used",
      );
    } catch (cause) {
      setActionMessage(
        cause instanceof Error ? cause.message : "Could not test rules",
      );
    }
  }
  async function saveSettings() {
    if (readOnly) return;
    setSavingSettings(true);
    setActionMessage("");
    try {
      const headers = JSON.parse(responseHeaders || "{}");
      const response = await fetch(`/api/v1/bins/${data.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          responseStatus,
          responseBody,
          responseContentType,
          responseHeaders: headers,
          forwardingEnabled,
          forwardingUrl,
          forwardingAuthHeaders: forwardingAuthHeaders
            .split(/[\n,]/)
            .map((name) => name.trim())
            .filter(Boolean),
          forwardingConditions: forwardingConditions.map((condition) => ({
            source: condition.source,
            operator: condition.operator,
            ...(["query", "header", "body"].includes(condition.source)
              ? { key: condition.key }
              : {}),
            ...(condition.operator === "exists"
              ? {}
              : { value: condition.value }),
          })),
        }),
      });
      const result = (await response.json()) as {
        error?: string;
      };
      if (!response.ok)
        throw new Error(result.error || "Could not save response");
      setActionMessage("Bin settings saved");
    } catch (cause) {
      setActionMessage(
        cause instanceof Error ? cause.message : "Could not save response",
      );
    } finally {
      setSavingSettings(false);
    }
  }
  async function exportJson() {
    if (publicDemo) return;
    setActionMessage("");
    const response = await fetch(`/api/v1/bins/${data.id}/export`);
    if (!response.ok) {
      setActionMessage("Could not export this bin");
      return;
    }
    const blob = await response.blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `freebin-${data.id}-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
  async function exportConfig() {
    if (publicDemo) return;
    setActionMessage("");
    const response = await fetch(`/api/v1/bins/${data.id}/config`);
    if (!response.ok) {
      setActionMessage("Could not export bin configuration");
      return;
    }
    const blob = await response.blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `freebin-${data.id}-config.v1.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
  async function importConfig(event: any) {
    if (readOnly) return;
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    if (!file) return;
    setActionMessage("");
    try {
      if (file.size > 320 * 1024)
        throw new Error("Configuration file exceeds 320 KB");
      const document = JSON.parse(await file.text());
      if (
        !confirm(
          "Import this configuration? The bin name, fallback response, forwarding settings, and all response rules will be replaced. Captured requests are not affected.",
        )
      )
        return;
      const response = await fetch(`/api/v1/bins/${data.id}/config`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(document),
      });
      const result = (await response.json()) as {
        error?: string;
        importedRules?: number;
      };
      if (!response.ok)
        throw new Error(result.error || "Could not import configuration");
      await Promise.all([loadSettings(), loadRules()]);
      setActionMessage(
        `Configuration imported with ${result.importedRules || 0} response rules`,
      );
    } catch (cause) {
      setActionMessage(
        cause instanceof Error
          ? cause.message
          : "Could not import configuration",
      );
    } finally {
      input.value = "";
    }
  }
  let replayBlockedHeaders = $derived(
    new Set([
      "host",
      "authorization",
      "content-length",
      "transfer-encoding",
      "connection",
      "keep-alive",
      "proxy-authenticate",
      "proxy-authorization",
      "te",
      "trailer",
      "upgrade",
      "cf-ray",
      "cf-connecting-ip",
      "x-forwarded-for",
    ]),
  );
  let replaySensitiveHeader = $derived(
    /authorization|(^|[-_])(auth|cookie|credential|key|secret|signature|token)($|[-_])|api[-_]?key/i,
  );
  function safeReplayHeaders() {
    const parsed = JSON.parse(replayHeaders || "{}") as Record<string, unknown>;
    return Object.fromEntries(
      Object.entries(parsed)
        .filter(
          ([key]) =>
            !replayBlockedHeaders.has(key.toLowerCase()) &&
            !replaySensitiveHeader.test(key),
        )
        .map(([key, value]) => [key, String(value)]),
    );
  }
  function initializeReplay(item: any) {
    setReplayMethod(item.method);
    setReplayPath(item.path);
    setReplayQuery(JSON.stringify(item.query || {}, null, 2));
    setReplayHeaders(JSON.stringify(item.headers || {}, null, 2));
    setReplayBody(item.body ?? "");
    setCurlCopied(false);
  }
  async function loadReplayAttempts(requestId: string) {
    if (publicDemo) return;
    const response = await fetch(
      `/api/v1/bins/${data.id}/interactions/${requestId}/replay`,
    );
    const result = (await response.json()) as {
      attempts?: any[];
    };
    setReplayAttempts(response.ok ? result.attempts || [] : []);
  }
  function openBinView(view: BinView) {
    setBinView(view);
    setSettingsMenuOpen(false);
    setDeleteConfirmation("");
    setActionMessage("");
  }
  async function loadAudit() {
    if (publicDemo) {
      setAuditEvents(data.auditEvents || []);
      return;
    }
    try {
      const response = await fetch(`/api/v1/bins/${data.id}/audit?limit=100`);
      const result = (await response.json()) as {
        events?: any[];
        error?: string;
      };
      if (!response.ok)
        throw new Error(result.error || "Could not load audit history");
      setAuditEvents(result.events || []);
    } catch (cause) {
      setActionMessage(
        cause instanceof Error ? cause.message : "Could not load audit history",
      );
    }
  }
  async function loadForwardAttempts(requestId: string) {
    if (publicDemo) return;
    const response = await fetch(
      `/api/v1/bins/${data.id}/interactions/${requestId}/forwarding`,
    );
    const result = (await response.json()) as {
      attempts?: any[];
    };
    setForwardAttempts(response.ok ? result.attempts || [] : []);
  }
  async function replay(item: any) {
    if (readOnly) return;
    setActionMessage("");
    setReplayBusy(true);
    let queryInput: Record<string, string | string[]>;
    let headersInput: Record<string, string>;
    try {
      queryInput = JSON.parse(replayQuery || "{}");
      headersInput = safeReplayHeaders();
    } catch {
      setActionMessage("Replay query and headers must be valid JSON objects");
      setReplayBusy(false);
      return;
    }
    const response = await fetch(
      `/api/v1/bins/${data.id}/interactions/${item.id}/replay`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          url: replayUrl,
          method: replayMethod,
          path: replayPath,
          query: queryInput,
          headers: headersInput,
          body: replayBody,
        }),
      },
    );
    const result = (await response.json()) as {
      error?: string;
      status?: number | null;
      statusText?: string | null;
    };
    setActionMessage(
      response.ok
        ? `Replay returned ${result.status} ${result.statusText || ""}`.trim()
        : result.error || "Replay failed",
    );
    await loadReplayAttempts(item.id);
    setReplayBusy(false);
  }
  function shellQuote(value: string) {
    return `'${value.replaceAll("'", `'\"'\"'`)}'`;
  }
  function replayTarget() {
    try {
      const target = new URL(replayUrl);
      target.pathname = replayPath;
      target.search = "";
      const values = JSON.parse(replayQuery || "{}") as Record<
        string,
        string | string[]
      >;
      for (const [key, value] of Object.entries(values))
        for (const item of Array.isArray(value) ? value : [value])
          target.searchParams.append(key, String(item));
      return target.href;
    } catch {
      return replayUrl || "https://example.com/";
    }
  }
  function curlCommand() {
    let headers: Record<string, string> = {};
    try {
      headers = safeReplayHeaders();
    } catch {
      /* Keep the preview usable while JSON is being edited. */
    }
    const parts = [
      `curl -X ${replayMethod || "POST"} ${shellQuote(replayTarget())}`,
    ];
    for (const [key, value] of Object.entries(headers))
      parts.push(`  -H ${shellQuote(`${key}: ${value}`)}`);
    if (
      !["GET", "HEAD"].includes((replayMethod || "").toUpperCase()) &&
      replayBody
    )
      parts.push(`  --data-raw ${shellQuote(replayBody)}`);
    return parts.join(" \\\n");
  }
  async function copyCurl() {
    if (publicDemo) return;
    await navigator.clipboard.writeText(curlCommand());
    setCurlCopied(true);
    setTimeout(() => setCurlCopied(false), 1200);
  }
  async function exportRequest(item: any) {
    if (publicDemo) return;
    setActionMessage("");
    const response = await fetch(
      `/api/v1/bins/${data.id}/interactions/${item.id}/export`,
    );
    if (!response.ok) {
      setActionMessage("Could not export this request");
      return;
    }
    const blob = await response.blob();
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `freebin-${data.id}-${item.id}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
  }
  function toggleSelection(id: string) {
    if (publicDemo) return;
    setSelectedIds(
      selectedIds.includes(id)
        ? selectedIds.filter((selectedId) => selectedId !== id)
        : [...selectedIds, id],
    );
  }
  function togglePageSelection() {
    if (publicDemo) return;
    const pageIds = pagedInteractions.map((item) => String(item.id));
    setSelectedIds(
      pageIsSelected
        ? selectedIds.filter((id) => !pageIds.includes(id))
        : [...new Set([...selectedIds, ...pageIds])],
    );
  }
  function exportSelected() {
    if (publicDemo) return;
    const requests = interactions.filter((item) =>
      selectedIds.includes(item.id),
    );
    const blob = new Blob(
      [
        JSON.stringify(
          { exportedAt: new Date().toISOString(), binId: data.id, requests },
          null,
          2,
        ),
      ],
      { type: "application/json" },
    );
    const link = document.createElement("a");
    link.href = URL.createObjectURL(blob);
    link.download = `freebin-${data.id}-selected-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    URL.revokeObjectURL(link.href);
    setActionMessage(
      `Exported ${requests.length} selected request${requests.length === 1 ? "" : "s"}`,
    );
  }
  async function deleteSelected() {
    if (readOnly) return;
    const ids = [...selectedIds];
    if (
      !ids.length ||
      !confirm(
        `Delete ${ids.length} selected request${ids.length === 1 ? "" : "s"}? This cannot be undone.`,
      )
    )
      return;
    setBulkBusy(true);
    setActionMessage("");
    const deleted: string[] = [];
    for (const id of ids) {
      try {
        const response = await fetch(
          `/api/v1/bins/${data.id}/interactions/${id}`,
          { method: "DELETE" },
        );
        if (response.ok) deleted.push(id);
      } catch {
        // Continue so successful deletions are reflected and failures are reported together.
      }
    }
    setInteractions((previous) =>
      previous.filter((item) => !deleted.includes(item.id)),
    );
    setSelectedIds((previous) =>
      previous.filter((id) => !deleted.includes(id)),
    );
    if (expandedId && deleted.includes(expandedId)) setExpandedId(null);
    const failed = ids.length - deleted.length;
    setActionMessage(
      failed
        ? `Deleted ${deleted.length} requests; ${failed} could not be deleted`
        : `Deleted ${deleted.length} selected request${deleted.length === 1 ? "" : "s"}`,
    );
    setBulkBusy(false);
  }
  async function runBulkEgress(operation: "replay" | "forward") {
    if (readOnly) return;
    const selected = interactions.filter((item) =>
      selectedIds.includes(item.id),
    );
    if (!selected.length || bulkBusy) return;
    if (operation === "replay" && !bulkReplayUrl) {
      setActionMessage("Enter a bulk replay destination");
      return;
    }
    if (operation === "forward" && (!forwardingEnabled || !forwardingUrl)) {
      setActionMessage(
        "Configure and enable automatic forwarding before bulk forwarding",
      );
      return;
    }
    setBulkBusy(true);
    setActionMessage("");
    const progress = selected.map((item) => ({
      id: item.id,
      method: item.method,
      path: item.path,
      operation,
      status: "queued",
      detail: "",
    }));
    setBulkProgress([...progress]);
    let nextIndex = 0;
    async function worker() {
      while (nextIndex < selected.length) {
        const index = nextIndex++;
        const item = selected[index];
        progress[index] = { ...progress[index], status: "running" };
        setBulkProgress([...progress]);
        try {
          const response = await fetch(
            `/api/v1/bins/${data.id}/interactions/${item.id}/replay`,
            {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify(
                operation === "forward"
                  ? { operation }
                  : { operation, url: bulkReplayUrl },
              ),
            },
          );
          const result = (await response.json()) as {
            error?: string;
            status?: number | null;
            statusText?: string | null;
          };
          progress[index] = {
            ...progress[index],
            status: response.ok ? "complete" : "failed",
            detail: response.ok
              ? `HTTP ${result.status}${result.statusText ? ` ${result.statusText}` : ""}`
              : result.error || "Request failed",
          };
        } catch (cause) {
          progress[index] = {
            ...progress[index],
            status: "failed",
            detail: cause instanceof Error ? cause.message : "Request failed",
          };
        }
        setBulkProgress([...progress]);
        if (expandedId === item.id) await loadReplayAttempts(item.id);
      }
    }
    await Promise.all(
      Array.from({ length: Math.min(3, selected.length) }, () => worker()),
    );
    const failed = progress.filter((item) => item.status === "failed").length;
    setActionMessage(
      `${operation === "forward" ? "Forwarded" : "Replayed"} ${selected.length - failed} of ${selected.length} selected requests${failed ? `; ${failed} failed` : ""}`,
    );
    setBulkBusy(false);
  }
  async function toggleBinShare() {
    if (readOnly || organizationBin) return;
    const response = await fetch(`/api/v1/bins/${data.id}/share`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ public: !binPublicShareToken }),
    });
    const result = (await response.json()) as {
      error?: string;
      shareUrl?: string | null;
    };
    if (!response.ok) {
      setActionMessage(result.error || "Could not update sharing");
      return;
    }
    setBinPublicShareToken(
      result.shareUrl ? result.shareUrl.split("/").pop() || null : null,
    );
    if (result.shareUrl) {
      await navigator.clipboard.writeText(result.shareUrl);
      setActionMessage("Public bin link copied");
    } else setActionMessage("Public bin link revoked");
  }
  async function toggleRequestShare(item: any) {
    if (readOnly || organizationBin) return;
    const response = await fetch(
      `/api/v1/bins/${data.id}/interactions/${item.id}/share`,
      {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ public: !item.publicShareToken }),
      },
    );
    const result = (await response.json()) as {
      error?: string;
      shareUrl?: string | null;
    };
    if (!response.ok) {
      setActionMessage(result.error || "Could not update sharing");
      return;
    }
    const token = result.shareUrl
      ? result.shareUrl.split("/").pop() || null
      : null;
    setInteractions((previous) =>
      previous.map((entry) =>
        entry.id === item.id ? { ...entry, publicShareToken: token } : entry,
      ),
    );
    if (result.shareUrl) {
      await navigator.clipboard.writeText(result.shareUrl);
      setActionMessage("Public request link copied");
    } else setActionMessage("Public request link revoked");
  }
  function sharedRequestUrl(item: any) {
    return item.publicShareToken
      ? `${location.origin}${appPath(`/shared/request/${item.publicShareToken}`)}`
      : "";
  }
  async function deleteRequest(item: any) {
    if (readOnly) return;
    if (!confirm("Delete this captured request? This cannot be undone."))
      return;
    const response = await fetch(
      `/api/v1/bins/${data.id}/interactions/${item.id}`,
      {
        method: "DELETE",
      },
    );
    if (!response.ok) {
      setActionMessage("Could not delete this request");
      return;
    }
    setInteractions((previous) =>
      previous.filter((request) => request.id !== item.id),
    );
    setSelectedIds((previous) => previous.filter((id) => id !== item.id));
    setExpandedId(null);
    setActionMessage("Request deleted");
  }
  async function deleteBin() {
    if (readOnly) return;
    if (!binName || deleteConfirmation !== binName || deletingBin) return;
    setDeletingBin(true);
    setActionMessage("");
    try {
      const response = await fetch(`/api/v1/bins/${data.id}`, {
        method: "DELETE",
      });
      if (!response.ok) throw new Error("Could not delete this bin");
      await invalidateAll();
      router.push("/");
    } catch (cause) {
      setActionMessage(
        cause instanceof Error ? cause.message : "Could not delete this bin",
      );
    } finally {
      setDeletingBin(false);
    }
  }
  function toggleDetails(id: string) {
    if (expandedId === id) {
      setExpandedId(null);
      return;
    }
    setExpandedId(id);
    const item = interactions.find((request) => request.id === id);
    if (item) initializeReplay(item);
    void Promise.all([loadReplayAttempts(id), loadForwardAttempts(id)]);
  }
  async function copy() {
    if (publicDemo) return;
    await navigator.clipboard.writeText(endpoint);
    setCopied(true);
    setTimeout(() => setCopied(false), 1200);
  }
  const refreshLive = () => {
    void refresh();
  };
  $effect(() => {
    void binId;
    return untrack(() => {
      setBinView("requests");
      setSettingsMenuOpen(false);
      setDeleteConfirmation("");
      setBinName("");
      setBinAccess(null);
    });
  });
  $effect(() => {
    void binView;
    void binId;
    return untrack(() => {
      if (binView !== "requests") viewHeading?.focus();
      if (binView === "audit") void loadAudit();
    });
  });
  $effect(() => {
    void settingsMenuOpen;
    return untrack(() => {
      if (!settingsMenuOpen) return;
      function dismiss(event: PointerEvent) {
        if (!settingsMenu?.contains(event.target as Node))
          setSettingsMenuOpen(false);
      }
      function escape(event: KeyboardEvent) {
        if (event.key === "Escape") {
          setSettingsMenuOpen(false);
          settingsButton?.focus();
        }
      }
      document.addEventListener("pointerdown", dismiss);
      document.addEventListener("keydown", escape);
      return () => {
        document.removeEventListener("pointerdown", dismiss);
        document.removeEventListener("keydown", escape);
      };
    });
  });
  $effect(() => {
    void publicDemo;
    void data;
    return untrack(() => {
      if (!publicDemo) return;
      setInteractions(data.interactions || []);
      void loadSettings();
      void loadRules();
      setAuditEvents(data.auditEvents || []);
      setLoading(false);
    });
  });
  $effect(() => {
    void binId;
    void publicDemo;
    return untrack(() => {
      if (publicDemo) return;
      let stopped = false;
      let stream: EventSource | undefined;
      let polling: ReturnType<typeof setInterval> | undefined;
      void Promise.all([refresh(), loadSettings(), loadRules()]).then(
        ([items]) => {
          if (stopped) return;
          const latestId = items?.[0]?.id;
          stream = appEventSource(
            `/api/v1/bins/${data.id}/stream${latestId ? `?lastId=${encodeURIComponent(latestId)}` : ""}`,
          );
          stream.addEventListener("request", refreshLive);
          stream.addEventListener("open", () => {
            if (polling) clearInterval(polling);
            polling = undefined;
          });
          stream.addEventListener("error", () => {
            if (!polling && !stopped) polling = setInterval(refreshLive, 5000);
          });
        },
      );
      return () => {
        stopped = true;
        stream?.close();
        if (polling) clearInterval(polling);
      };
    });
  });
  $effect(() => {
    void loading;
    void currentPage;
    void totalPages;
    return untrack(() => {
      if (!loading && currentPage > totalPages) setCurrentPage(totalPages);
    });
  });
  $effect(() => {
    void binId;
    return untrack(() => {
      applyLocationState();
      const restore = () => applyLocationState();
      addEventListener("popstate", restore);
      return () => removeEventListener("popstate", restore);
    });
  });
  $effect(() => {
    void locationReady;
    void query;
    void methodFilter;
    void timeFrom;
    void timeTo;
    void pathFilter;
    void contentTypeFilter;
    void headerFilter;
    void headerValueFilter;
    void bodyFieldFilter;
    void bodyValueFilter;
    void pageSize;
    void currentPage;
    return untrack(() => {
      if (locationReady) history.replaceState({}, "", stateUrl());
    });
  });
</script>

<svelte:head>
  <title
    >{`${publicDemo ? "Public Demo" : binName || `Bin ${data.id}`} | freebin.org`}</title
  >
</svelte:head>
<div data-view="Inspector" data-read-only={publicDemo || undefined}>
  <div class="app">
    <div class="inspector-bar">
      <div class="endpoint mono">
        <span>{endpoint}</span>
        <button disabled={publicDemo} onclick={copy}>
          {copied ? "Copied!" : "Copy"}
        </button>
      </div>
      <span class="live">
        <i></i>
        {" Listening"}
      </span>
    </div>
    <main>
      <aside>
        <div class="aside-title">
          <strong>
            {"Requests "}
            <span>
              {binView === "histogram"
                ? interactions.length
                : filteredInteractions.length}
            </span>
          </strong>
          <div class="top-actions">
            {#if !organizationBin}
              <button disabled={readOnly} onclick={toggleBinShare}>
                {binPublicShareToken ? "Unshare bin" : "Share bin"}
              </button>
            {/if}
            <div
              bind:this={settingsMenu}
              class="settings-dropdown"
              onblur={(event) => {
                if (
                  !event.currentTarget.contains(
                    event.relatedTarget as Node | null,
                  )
                )
                  setSettingsMenuOpen(false);
              }}
            >
              <button
                bind:this={settingsButton}
                aria-expanded={settingsMenuOpen}
                aria-controls="bin-settings-options"
                onclick={() => setSettingsMenuOpen(!settingsMenuOpen)}
              >
                {"Bin settings"}
                <span aria-hidden="true">{" ▾"}</span>
              </button>
              {#if settingsMenuOpen}
                <div id="bin-settings-options" class="settings-options">
                  <button onclick={() => openBinView("config")}>
                    {"Config"}
                  </button>
                  <button onclick={() => openBinView("rules")}>
                    {`Response rules ${rules.length}/10`}
                  </button>
                  <button onclick={() => openBinView("histogram")}>
                    {"Request histogram"}
                  </button>
                  <button onclick={() => openBinView("audit")}>
                    {"Audit history"}
                  </button>
                  {#if !organizationBin || !readOnly}
                    <button
                      onclick={() => openBinView("delete")}
                      class="danger"
                    >
                      Delete
                    </button>
                  {/if}
                </div>
              {/if}
            </div>
            <button
              onclick={exportJson}
              disabled={publicDemo || !interactions.length}
            >
              {"Export bin data"}
            </button>
            <button
              disabled={publicDemo}
              onclick={refresh}
              aria-label="Refresh requests"
              class="refresh"
            >
              {"↻"}
            </button>
          </div>
        </div>
        {#if binView !== "requests"}
          <div class="bin-view-heading">
            <button onclick={() => openBinView("requests")}>
              {"← Requests"}
            </button>
            <h1 bind:this={viewHeading} tabindex={-1}>
              {binView === "config"
                ? "Config"
                : binView === "rules"
                  ? `Response rules ${rules.length}/10`
                  : binView === "histogram"
                    ? "Request histogram"
                    : binView === "audit"
                      ? "Audit history"
                      : "Delete bin"}
            </h1>
          </div>
        {/if}
        {#if binView === "requests"}
          <div class="filters">
            <label>
              <span class="sr-only">{"Search requests"}</span>
              <input
                value={query}
                type="search"
                placeholder="Search path, headers, or body…"
                oninput={searchChanged}
              />
            </label>
            <label>
              <span class="sr-only">{"Filter by method"}</span>
              <select value={methodFilter} onchange={methodChanged}>
                <option value="ALL">{"All methods"}</option>
                {#each methods as method, _index0}
                  <option value={method}>{method}</option>
                {/each}
              </select>
            </label>
            <label>
              <span class="sr-only">{"Requests per page"}</span>
              <select
                value={pageSize}
                aria-label="Requests per page"
                onchange={pageSizeSelected}
              >
                <option value="10">{"10 per page"}</option>
                <option value="25">{"25 per page"}</option>
                <option value="50">{"50 per page"}</option>
                <option value="all">{"All"}</option>
              </select>
            </label>
          </div>
          <div class="filter-tools">
            <button
              onclick={() => setShowAdvancedFilters(!showAdvancedFilters)}
              aria-expanded={showAdvancedFilters}
            >
              {"Advanced filters"}
              {advancedFilterCount ? ` · ${advancedFilterCount}` : ""}
            </button>
            {#if advancedFilterCount}
              <button onclick={clearAdvancedFilters}>
                {"Clear advanced"}
              </button>
            {/if}
          </div>
          {#if showAdvancedFilters}
            <section
              aria-label="Advanced request filters"
              class="advanced-filters"
            >
              <label>
                {"Captured from"}
                <input
                  type="datetime-local"
                  value={timeFrom ?? ""}
                  oninput={(event) => {
                    setTimeFrom(event.currentTarget.value);
                    filtersChanged();
                  }}
                />
              </label>
              <label>
                {"Captured to"}
                <input
                  type="datetime-local"
                  value={timeTo ?? ""}
                  oninput={(event) => {
                    setTimeTo(event.currentTarget.value);
                    filtersChanged();
                  }}
                />
              </label>
              <label>
                {"Path contains"}
                <input
                  placeholder="/webhooks/stripe"
                  value={pathFilter ?? ""}
                  oninput={(event) => {
                    setPathFilter(event.currentTarget.value);
                    filtersChanged();
                  }}
                />
              </label>
              <label>
                {"Content type contains"}
                <input
                  placeholder="application/json"
                  value={contentTypeFilter ?? ""}
                  oninput={(event) => {
                    setContentTypeFilter(event.currentTarget.value);
                    filtersChanged();
                  }}
                />
              </label>
              <label>
                {"Header name"}
                <input
                  placeholder="x-event-type"
                  value={headerFilter ?? ""}
                  oninput={(event) => {
                    setHeaderFilter(event.currentTarget.value);
                    filtersChanged();
                  }}
                />
              </label>
              <label>
                {"Header value contains"}
                <input
                  placeholder="checkout"
                  disabled={!headerFilter.trim()}
                  value={headerValueFilter ?? ""}
                  oninput={(event) => {
                    setHeaderValueFilter(event.currentTarget.value);
                    filtersChanged();
                  }}
                />
              </label>
              <label>
                {"JSON body field"}
                <input
                  placeholder="data.object.status"
                  value={bodyFieldFilter ?? ""}
                  oninput={(event) => {
                    setBodyFieldFilter(event.currentTarget.value);
                    filtersChanged();
                  }}
                />
              </label>
              <label>
                {"Body-field value contains"}
                <input
                  placeholder="succeeded"
                  disabled={!bodyFieldFilter.trim()}
                  value={bodyValueFilter ?? ""}
                  oninput={(event) => {
                    setBodyValueFilter(event.currentTarget.value);
                    filtersChanged();
                  }}
                />
              </label>
            </section>
          {/if}
          {#if filteredInteractions.length}
            <div class="bulk-actions">
              <label>
                <input
                  disabled={publicDemo}
                  type="checkbox"
                  checked={pageIsSelected}
                  onchange={togglePageSelection}
                />
                {" Select this page"}
              </label>
              <span>
                {selectedIds.length}
                {" selected"}
              </span>
              <input
                type="url"
                placeholder="Bulk replay HTTPS origin"
                aria-label="Bulk replay destination"
                disabled={readOnly || bulkBusy}
                value={bulkReplayUrl ?? ""}
                oninput={(event) => {
                  setBulkReplayUrl(event.currentTarget.value);
                }}
              />
              <button
                onclick={() => runBulkEgress("replay")}
                disabled={readOnly ||
                  !selectedIds.length ||
                  !bulkReplayUrl ||
                  bulkBusy}
              >
                {"Replay selected"}
              </button>
              <button
                onclick={() => runBulkEgress("forward")}
                disabled={readOnly ||
                  !selectedIds.length ||
                  !forwardingEnabled ||
                  bulkBusy}
              >
                {"Forward selected"}
              </button>
              <button
                onclick={exportSelected}
                disabled={publicDemo || !selectedIds.length || bulkBusy}
              >
                {"Export selected"}
              </button>
              <button
                onclick={deleteSelected}
                disabled={readOnly || !selectedIds.length || bulkBusy}
                class="danger"
              >
                {bulkBusy ? "Working…" : "Delete selected"}
              </button>
              <button
                onclick={() => setSelectedIds([])}
                disabled={publicDemo || !selectedIds.length || bulkBusy}
              >
                {"Clear"}
              </button>
            </div>
            {#if bulkProgress.length}
              <div class="bulk-progress">
                <div>
                  <strong>
                    {"Bulk replay and forwarding progress"}
                  </strong>
                  <span>
                    {"Concurrency 3 · "}
                    {bulkProgress.filter((item) =>
                      ["complete", "failed"].includes(item.status),
                    ).length}
                    {"/"}
                    {bulkProgress.length}
                    {" finished"}
                  </span>
                </div>
                <table>
                  <thead>
                    <tr>
                      <th>{"Request"}</th>
                      <th>{"Operation"}</th>
                      <th>{"Status"}</th>
                      <th>{"Result"}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {#each bulkProgress as item, _index0}
                      <tr>
                        <td>
                          <code>
                            {item.method}
                            {item.path}
                          </code>
                        </td>
                        <td>{item.operation}</td>
                        <td class={[item.status].filter(Boolean).join(" ")}>
                          {item.status}
                        </td>
                        <td>{item.detail || "—"}</td>
                      </tr>
                    {/each}
                  </tbody>
                </table>
              </div>
            {/if}
          {/if}
        {/if}
        {#if actionMessage}
          <p role="status" class="notice">
            {actionMessage}
          </p>
        {/if}
        {#if binView === "rules"}
          <section class="rules-panel">
            <div class="rules-heading">
              <div>
                <h2>{"Conditional response rules"}</h2>
                <p>
                  {"Enabled rules run from top to bottom; the first match wins. All conditions within a rule must match."}
                </p>
              </div>
              <button disabled={readOnly} onclick={resetRuleForm}>
                {"New rule"}
              </button>
            </div>
            {#if rules.length}
              <ol class="rule-list">
                {#each rules as rule, index}
                  <li
                    class={[!rule.enabled ? "disabled" : ""]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <span class="rule-priority">{index + 1}</span>
                    <div>
                      <strong>{rule.name}</strong>
                      <small>
                        {rule.enabled ? "Enabled" : "Disabled"}
                        {" · "}
                        {rule.conditions.length}
                        {" condition"}
                        {rule.conditions.length === 1 ? "" : "s"}
                        {" · HTTP "}
                        {rule.responseStatus}
                        {rule.responseDelayMs
                          ? ` · ${rule.responseDelayMs} ms delay`
                          : ""}
                      </small>
                    </div>
                    <button
                      aria-label="Move rule up"
                      onclick={() => moveRule(index, -1)}
                      disabled={readOnly || index === 0}
                    >
                      {"↑"}
                    </button>
                    <button
                      aria-label="Move rule down"
                      onclick={() => moveRule(index, 1)}
                      disabled={readOnly || index === rules.length - 1}
                    >
                      {"↓"}
                    </button>
                    <button disabled={readOnly} onclick={() => editRule(rule)}>
                      {"Edit"}
                    </button>
                    <button
                      disabled={readOnly}
                      onclick={() => deleteRule(rule)}
                      class="danger"
                    >
                      {"Delete"}
                    </button>
                  </li>
                {/each}
              </ol>
            {:else}
              {" "}
              <p class="rule-empty">
                {"No response rules yet. The bin fallback response is used for every capture."}
              </p>
              {" "}
            {/if}
            <form
              onsubmit={(event) => {
                event.preventDefault();
                saveRule();
              }}
              class="rule-editor"
            >
              <h3>{editingRuleId ? "Edit rule" : "New rule"}</h3>
              <div class="rule-grid">
                <label>
                  {"Name"}
                  <input
                    disabled={readOnly}
                    maxLength={80}
                    required
                    placeholder="Successful checkout"
                    value={ruleName ?? ""}
                    oninput={(event) => {
                      setRuleName(event.currentTarget.value);
                    }}
                  />
                </label>
                <label class="rule-toggle">
                  <input
                    disabled={readOnly}
                    type="checkbox"
                    checked={ruleEnabled}
                    onchange={(event) => {
                      setRuleEnabled(event.currentTarget.checked);
                    }}
                  />
                  {" Enabled"}
                </label>
              </div>
              <label>
                {"Conditions (JSON; 1–5, all must match)"}
                <textarea
                  disabled={readOnly}
                  rows={7}
                  value={ruleConditions ?? ""}
                  oninput={(event) => {
                    setRuleConditions(event.currentTarget.value);
                  }}
                ></textarea>
              </label>
              <p class="rule-help">
                {"Sources: method, path, query, header, body. Operators: equals, exists, contains, glob. Query/header/body conditions require a key; body keys use dot paths."}
              </p>
              <div class="rule-grid three">
                <label>
                  {"Status"}
                  <input
                    disabled={readOnly}
                    type="number"
                    min="200"
                    max="599"
                    value={ruleStatus ?? ""}
                    oninput={(event) => {
                      setRuleStatus(Number(event.currentTarget.value));
                    }}
                  />
                </label>
                <label>
                  {"Delay (ms)"}
                  <input
                    disabled={readOnly}
                    type="number"
                    min="0"
                    max="5000"
                    value={ruleDelayMs ?? ""}
                    oninput={(event) => {
                      setRuleDelayMs(Number(event.currentTarget.value));
                    }}
                  />
                </label>
                <label>
                  {"Content type"}
                  <input
                    disabled={readOnly}
                    maxLength={500}
                    value={ruleContentType ?? ""}
                    oninput={(event) => {
                      setRuleContentType(event.currentTarget.value);
                    }}
                  />
                </label>
              </div>
              <label>
                {"Response headers (JSON)"}
                <textarea
                  disabled={readOnly}
                  rows={3}
                  value={ruleHeaders ?? ""}
                  oninput={(event) => {
                    setRuleHeaders(event.currentTarget.value);
                  }}
                ></textarea>
              </label>
              <label>
                {"Response body"}
                <textarea
                  disabled={readOnly}
                  rows={5}
                  value={ruleBody ?? ""}
                  oninput={(event) => {
                    setRuleBody(event.currentTarget.value);
                  }}
                ></textarea>
              </label>
              <div class="rule-editor-actions">
                <button disabled={readOnly} class="save">
                  {editingRuleId ? "Update rule" : "Create rule"}
                </button>
                {#if editingRuleId}
                  <button
                    disabled={readOnly}
                    type="button"
                    onclick={resetRuleForm}
                  >
                    {"Cancel"}
                  </button>
                {/if}
              </div>
            </form>
            <div class="rule-tester">
              <h3>{"Rule tester"}</h3>
              <textarea
                disabled={readOnly}
                rows={8}
                value={ruleTestInput ?? ""}
                oninput={(event) => {
                  setRuleTestInput(event.currentTarget.value);
                }}
              ></textarea>
              <button disabled={readOnly} onclick={testRules}>
                {"Test enabled rules"}
              </button>
            </div>
          </section>
        {/if}
        {#if binView === "histogram"}
          <RequestHistogram requests={interactions} {loading} {error}
          ></RequestHistogram>
        {/if}
        {#if binView === "audit"}
          <section class="rules-panel">
            <div class="rules-heading">
              <div>
                <h2>{"Mutation audit history"}</h2>
                <p>
                  {"The newest 500 events are retained. Sensitive request and configuration values are excluded."}
                </p>
              </div>
            </div>
            {#if auditEvents.length}
              <ol class="rule-list">
                {#each auditEvents as event, _index0}
                  <li>
                    <div>
                      <strong>{event.action}</strong>
                      <small>
                        {event.actorEmail || event.actorType}
                        {" · "}
                        {event.targetType}
                        {event.targetId ? ` ${event.targetId}` : ""}
                        {" · "}
                        {new Date(event.createdAt).toLocaleString()}
                      </small>
                      {#if Object.keys(event.metadata || {}).length}
                        <code>
                          {JSON.stringify(event.metadata)}
                        </code>
                      {/if}
                    </div>
                  </li>
                {/each}
              </ol>
            {:else}
              {" "}
              <p class="rule-empty">
                {"No mutation events have been recorded for this bin."}
              </p>
              {" "}
            {/if}
          </section>
        {/if}
        {#if binView === "config"}
          <div class="config-actions">
            <button disabled={publicDemo} onclick={exportConfig}>
              {"Export config"}
            </button>
            <label class="config-import">
              {"Import config"}
              <input
                disabled={readOnly}
                type="file"
                accept="application/json,.json"
                onchange={importConfig}
              />
            </label>
          </div>
          <form
            onsubmit={(event) => {
              event.preventDefault();
              saveSettings();
            }}
            class="response-settings"
          >
            <div>
              <label>
                {"Status"}
                <input
                  disabled={readOnly}
                  type="number"
                  min="100"
                  max="599"
                  value={responseStatus ?? ""}
                  oninput={(event) => {
                    setResponseStatus(Number(event.currentTarget.value));
                  }}
                />
              </label>
              <label>
                {"Content type "}
                <span class="field-limit">
                  {responseBytes(responseContentType)}
                  {"/500 bytes"}
                </span>
                <input
                  disabled={readOnly}
                  maxLength={500}
                  value={responseContentType ?? ""}
                  oninput={(event) => {
                    setResponseContentType(event.currentTarget.value);
                  }}
                />
              </label>
            </div>
            <label>
              {"Response headers (JSON) "}
              <span class="field-limit">
                {responseBytes(responseHeaders)}
                {"/500 bytes"}
              </span>
              <textarea
                disabled={readOnly}
                maxLength={500}
                rows={4}
                value={responseHeaders ?? ""}
                oninput={(event) => {
                  setResponseHeaders(event.currentTarget.value);
                }}
              ></textarea>
            </label>
            <label>
              {"Response body "}
              <span class="field-limit">
                {responseBytes(responseBody)}
                {"/500 bytes"}
              </span>
              <textarea
                disabled={readOnly}
                maxLength={500}
                rows={6}
                value={responseBody ?? ""}
                oninput={(event) => {
                  setResponseBody(event.currentTarget.value);
                }}
              ></textarea>
            </label>
            <fieldset class="forwarding-settings">
              <legend>{"Automatic forwarding"}</legend>
              <label class="forwarding-toggle">
                <input
                  disabled={readOnly}
                  type="checkbox"
                  checked={forwardingEnabled}
                  onchange={(event) => {
                    setForwardingEnabled(event.currentTarget.checked);
                  }}
                />
                {" Forward new captures after storing them"}
              </label>
              <label>
                {"Destination base URL"}
                <input
                  type="url"
                  maxLength={2000}
                  placeholder="https://api.example.com/webhooks"
                  disabled={readOnly || !forwardingEnabled}
                  value={forwardingUrl ?? ""}
                  oninput={(event) => {
                    setForwardingUrl(event.currentTarget.value);
                  }}
                />
              </label>
              <label>
                {"Auth headers to retain (comma-separated)"}
                <input
                  placeholder="stripe-signature, x-api-key"
                  disabled={readOnly || !forwardingEnabled}
                  value={forwardingAuthHeaders ?? ""}
                  oninput={(event) => {
                    setForwardingAuthHeaders(event.currentTarget.value);
                  }}
                />
              </label>
              <div class="forwarding-conditions">
                <h3>{"Forward only when"}</h3>
                <p>
                  {"All conditions must match. With no conditions, every new capture is forwarded. Up to five conditions are allowed."}
                </p>
                {#each forwardingConditions as condition, index}
                  <fieldset class="forwarding-condition">
                    <legend>
                      {"Condition "}
                      {index + 1}
                    </legend>
                    <label>
                      {"Request field"}
                      <select
                        disabled={readOnly || !forwardingEnabled}
                        value={condition.source ?? ""}
                        onchange={(event) => {
                          const value = event.currentTarget.value;
                          setForwardingConditions((previous) =>
                            previous.map((entry, i) =>
                              i === index ? { ...entry, source: value } : entry,
                            ),
                          );
                        }}
                      >
                        <option value="method">{"Method"}</option>
                        <option value="path">{"Path"}</option>
                        <option value="query">
                          {"Query parameter"}
                        </option>
                        <option value="header">{"Header"}</option>
                        <option value="body">
                          {"JSON / form field"}
                        </option>
                      </select>
                    </label>
                    {#if ["query", "header", "body"].includes(condition.source)}
                      <label>
                        {"Field name"}
                        <input
                          maxLength={500}
                          placeholder={condition.source === "body"
                            ? "data.status"
                            : condition.source === "header"
                              ? "x-event"
                              : "event"}
                          disabled={readOnly || !forwardingEnabled}
                          required
                          value={condition.key ?? ""}
                          oninput={(event) => {
                            const value = event.currentTarget.value;
                            setForwardingConditions((previous) =>
                              previous.map((entry, i) =>
                                i === index ? { ...entry, key: value } : entry,
                              ),
                            );
                          }}
                        />
                      </label>
                    {/if}
                    <label>
                      {"Match"}
                      <select
                        disabled={readOnly || !forwardingEnabled}
                        value={condition.operator ?? ""}
                        onchange={(event) => {
                          const value = event.currentTarget.value;
                          setForwardingConditions((previous) =>
                            previous.map((entry, i) =>
                              i === index
                                ? { ...entry, operator: value }
                                : entry,
                            ),
                          );
                        }}
                      >
                        <option value="equals">{"Equals"}</option>
                        <option value="exists">{"Exists"}</option>
                        <option value="contains">{"Contains"}</option>
                        <option value="glob">{"Glob (* and ?)"}</option>
                      </select>
                    </label>
                    {#if condition.operator !== "exists"}
                      <label>
                        {"Value"}
                        <input
                          maxLength={500}
                          placeholder={condition.source === "method"
                            ? "POST"
                            : condition.source === "path"
                              ? "/webhooks/*"
                              : "invoice.created"}
                          disabled={readOnly || !forwardingEnabled}
                          value={condition.value ?? ""}
                          oninput={(event) => {
                            const value = event.currentTarget.value;
                            setForwardingConditions((previous) =>
                              previous.map((entry, i) =>
                                i === index
                                  ? { ...entry, value: value }
                                  : entry,
                              ),
                            );
                          }}
                        />
                      </label>
                    {/if}
                    <button
                      type="button"
                      disabled={readOnly || !forwardingEnabled}
                      onclick={() =>
                        setForwardingConditions((previous) =>
                          previous.filter((_, i) => i !== index),
                        )}
                    >
                      {"Remove condition"}
                    </button>
                  </fieldset>
                {/each}
                <button
                  type="button"
                  disabled={readOnly ||
                    !forwardingEnabled ||
                    forwardingConditions.length >= 5}
                  onclick={() =>
                    setForwardingConditions((previous) => [
                      ...previous,
                      {
                        source: "method",
                        key: "",
                        operator: "equals",
                        value: "POST",
                      },
                    ])}
                >
                  {"Add condition"}
                </button>
                <p>
                  {"Methods use uppercase values; header names are case-insensitive. JSON fields use dot notation. Authorization and cookie headers cannot be matched. Compressed bodies cannot match body conditions. Manual and bulk forwarding ignore these automatic-forwarding conditions."}
                </p>
              </div>
              <p>
                {"The captured path and query are appended to this URL. Delivery is best-effort with a 10-second timeout and no retries. Capture responses do not wait for forwarding."}
              </p>
              <p>
                <strong>{"Authorization is always removed"}</strong>
                {" because it contains the Freebin API key. Other credential-like headers are stripped unless explicitly named above."}
              </p>
            </fieldset>
            <button disabled={readOnly || savingSettings} class="save">
              {savingSettings ? "Saving…" : "Save settings"}
            </button>
          </form>
        {/if}
        {#if binView === "delete"}
          <form
            class="delete-bin-panel"
            onsubmit={(event) => {
              event.preventDefault();
              void deleteBin();
            }}
          >
            <p>
              {"Deleting this bin removes every captured request. This cannot be undone."}
            </p>
            <label for="delete-bin-confirmation">
              {"Type "}
              <strong>{binName || "the bin name"}</strong>
              {" to confirm"}
            </label>
            <input
              id="delete-bin-confirmation"
              autocomplete="off"
              spellcheck={false}
              value={deleteConfirmation}
              disabled={readOnly || !binName || deletingBin}
              oninput={(event) =>
                setDeleteConfirmation(event.currentTarget.value)}
            />
            <button
              class="danger"
              disabled={readOnly ||
                !binName ||
                deleteConfirmation !== binName ||
                deletingBin}
            >
              {deletingBin ? "Deleting…" : "Delete bin"}
            </button>
          </form>
        {/if}
        {#if binView !== "requests"}{:else if loading}
          <p class="empty">{"Waiting for the edge…"}</p>
        {:else}
          {" "}
          {#if error}
            <p class="empty error">{error}</p>
          {:else}
            {" "}
            {#if !interactions.length}
              <div class="blank">
                <div class="pulse"></div>
                <h1>{"Your endpoint is listening"}</h1>
                <p>
                  Set <code>FREEBIN_API_KEY</code> in your terminal to{" "}
                  {publicDemo
                    ? "the public demo capture key"
                    : organizationBin
                      ? "your organization capture key"
                      : "your account API key"}
                  , then run:
                </p>
                <pre>
                            {"curl -X POST "}
                            {endpoint}
                            {" \\"}
                            <br />
                            {'  -H "authorization: Bearer $FREEBIN_API_KEY" \\'}
                            <br />
                            {'  -H "content-type: application/json" \\'}
                            <br />
                            {'  -d \'{"hello":"edge"}\''}
                          </pre>
              </div>
            {:else}
              <div bind:this={requestListElement} class="request-list">
                {#each pagedInteractions as item (item.id)}
                  <article
                    class={[
                      "request-item",
                      expandedId === item.id ? "expanded" : "",
                    ]
                      .filter(Boolean)
                      .join(" ")}
                  >
                    <input
                      disabled={publicDemo}
                      type="checkbox"
                      checked={selectedIds.includes(item.id)}
                      aria-label={`Select ${item.method} ${item.path}`}
                      class="select-request"
                      onchange={() => toggleSelection(item.id)}
                    />
                    <button
                      aria-expanded={expandedId === item.id}
                      aria-controls={`request-details-${item.id}`}
                      onclick={() => toggleDetails(item.id)}
                      class="request-row"
                    >
                      <span aria-hidden="true" class="chevron">
                        {"›"}
                      </span>
                      <span
                        class={["method " + item.method.toLowerCase()]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {item.method}
                      </span>
                      <span class="path">{item.path}</span>
                      <time>
                        {new Date(item.timestamp).toLocaleTimeString([], {
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </time>
                    </button>
                    {#if expandedId === item.id}
                      <div
                        id={`request-details-${item.id}`}
                        class="request-details"
                      >
                        <div class="detail-meta">
                          <span>{"Captured"}</span>
                          <time>
                            {new Date(item.timestamp).toLocaleString()}
                          </time>
                          {#if item.forwardStatus}
                            <span
                              class={["forward-status " + item.forwardStatus]
                                .filter(Boolean)
                                .join(" ")}
                            >
                              {"Forward "}
                              {item.forwardStatus}
                              {item.forwardStatusCode
                                ? ` · ${item.forwardStatusCode}`
                                : ""}
                              {item.forwardDurationMs !== null &&
                              item.forwardDurationMs !== undefined
                                ? ` · ${item.forwardDurationMs} ms`
                                : ""}
                            </span>
                          {/if}
                          {#if item.matchedRuleId}
                            <span class="matched-rule">
                              {"Rule · "}
                              {item.matchedRuleName || item.matchedRuleId}
                              {" · rev "}
                              {item.matchedRuleRevision}
                            </span>
                          {/if}
                        </div>
                        {#if item.forwardError}
                          <p class="forward-error">
                            {item.forwardError}
                          </p>
                        {/if}
                        <div class="detail-grid">
                          <section>
                            <h2>{"Headers"}</h2>
                            <pre>
                                            {JSON.stringify(
                                item.headers,
                                null,
                                2,
                              )}
                                          </pre>
                          </section>
                          <section>
                            <h2>{"Query parameters"}</h2>
                            <pre>
                                            {JSON.stringify(
                                item.query,
                                null,
                                2,
                              )}
                                          </pre>
                          </section>
                          <section class="body">
                            <RequestBody
                              readOnly={publicDemo}
                              body={item.body}
                              headers={item.headers}
                            ></RequestBody>
                          </section>
                        </div>
                        <section class="replay replay-editor">
                          <div class="replay-heading">
                            <div>
                              <h2>{"Edit and replay"}</h2>
                              <p>
                                {"The original capture remains unchanged. Authorization, cookies, API keys, signatures, and hop-by-hop headers are stripped."}
                              </p>
                            </div>
                            <button
                              disabled={readOnly}
                              onclick={() => initializeReplay(item)}
                            >
                              {"Restore capture"}
                            </button>
                          </div>
                          <div class="replay-target">
                            <label>
                              <span>
                                {"Destination HTTPS origin"}
                              </span>
                              <input
                                disabled={readOnly}
                                type="url"
                                placeholder="https://api.example.com"
                                value={replayUrl ?? ""}
                                oninput={(event) => {
                                  setReplayUrl(event.currentTarget.value);
                                }}
                              />
                            </label>
                            <label>
                              {"Method"}
                              <input
                                disabled={readOnly}
                                maxLength={32}
                                value={replayMethod ?? ""}
                                oninput={(event) => {
                                  setReplayMethod(event.currentTarget.value);
                                }}
                              />
                            </label>
                            <label>
                              {"Path"}
                              <input
                                disabled={readOnly}
                                placeholder="/webhooks"
                                value={replayPath ?? ""}
                                oninput={(event) => {
                                  setReplayPath(event.currentTarget.value);
                                }}
                              />
                            </label>
                          </div>
                          <div class="replay-fields">
                            <label>
                              {"Query (JSON)"}
                              <textarea
                                disabled={readOnly}
                                rows={6}
                                value={replayQuery ?? ""}
                                oninput={(event) => {
                                  setReplayQuery(event.currentTarget.value);
                                }}
                              ></textarea>
                            </label>
                            <label>
                              {"Headers (JSON)"}
                              <textarea
                                disabled={readOnly}
                                rows={6}
                                value={replayHeaders ?? ""}
                                oninput={(event) => {
                                  setReplayHeaders(event.currentTarget.value);
                                }}
                              ></textarea>
                            </label>
                            <label class="replay-body">
                              {"Body"}
                              <textarea
                                disabled={readOnly}
                                rows={7}
                                value={replayBody ?? ""}
                                oninput={(event) => {
                                  setReplayBody(event.currentTarget.value);
                                }}
                              ></textarea>
                            </label>
                          </div>
                          <div class="curl-preview">
                            <div>
                              <strong>{"Generated curl"}</strong>
                              <button disabled={publicDemo} onclick={copyCurl}>
                                {curlCopied ? "Copied!" : "Copy curl"}
                              </button>
                            </div>
                            <pre>{curlCommand()}</pre>
                          </div>
                          <div class="replay-actions">
                            <button
                              onclick={() => replay(item)}
                              disabled={readOnly || !replayUrl || replayBusy}
                            >
                              {replayBusy
                                ? "Replaying…"
                                : "Replay edited request"}
                            </button>
                            <button
                              disabled={publicDemo}
                              onclick={() => exportRequest(item)}
                            >
                              {"Export request"}
                            </button>
                            {#if !organizationBin}
                              <button
                                disabled={readOnly}
                                onclick={() => toggleRequestShare(item)}
                              >
                                {item.publicShareToken
                                  ? "Unshare request"
                                  : "Share request"}
                              </button>
                            {/if}
                            <button
                              disabled={readOnly}
                              onclick={() => deleteRequest(item)}
                              class="danger"
                            >
                              {"Delete request"}
                            </button>
                          </div>
                          {#if !organizationBin && item.publicShareToken}
                            <small class="share-url">
                              {"Shared at "}
                              <a
                                href={sharedRequestUrl(item)}
                                target="_blank"
                                rel="noreferrer"
                              >
                                {sharedRequestUrl(item)}
                              </a>
                            </small>
                          {/if}
                          <div class="replay-history">
                            <h2>
                              {"Automatic forwarding attempts "}
                              <span>
                                {forwardAttempts.length}
                              </span>
                            </h2>
                            {#if forwardAttempts.length}
                              <ol>
                                {#each forwardAttempts as attempt, _index0}
                                  <li>
                                    <span
                                      class={[
                                        attempt.status === "failed"
                                          ? "error"
                                          : "",
                                      ]
                                        .filter(Boolean)
                                        .join(" ")}
                                    >
                                      {"Attempt "}
                                      {attempt.attemptNumber}
                                      {" · "}
                                      {attempt.status === "delivered"
                                        ? `HTTP ${attempt.responseStatus}`
                                        : attempt.status}
                                    </span>
                                    <code>
                                      {attempt.targetUrl ||
                                        "Legacy destination unavailable"}
                                    </code>
                                    <small>
                                      {"Started "}
                                      {new Date(
                                        attempt.startedAt,
                                      ).toLocaleString()}
                                      {attempt.completedAt
                                        ? ` · completed ${new Date(attempt.completedAt).toLocaleString()}`
                                        : ""}
                                      {attempt.durationMs !== null
                                        ? ` · ${attempt.durationMs} ms`
                                        : ""}
                                    </small>
                                    {#if attempt.error}
                                      <p>
                                        {attempt.error}
                                      </p>
                                    {/if}
                                  </li>
                                {/each}
                              </ol>
                            {:else}
                              {" "}
                              <p>
                                {"No automatic forwarding attempts for this capture."}
                              </p>
                              {" "}
                            {/if}
                          </div>
                          <div class="replay-history">
                            <h2>
                              {"Replay attempts "}
                              <span>{replayAttempts.length}</span>
                            </h2>
                            {#if replayAttempts.length}
                              <ol>
                                {#each replayAttempts as attempt, _index0}
                                  <li>
                                    <span
                                      class={[attempt.error ? "error" : ""]
                                        .filter(Boolean)
                                        .join(" ")}
                                    >
                                      {attempt.operation === "forward"
                                        ? "Forward"
                                        : "Replay"}
                                      {" · "}
                                      {attempt.error
                                        ? "Failed"
                                        : `HTTP ${attempt.responseStatus}`}
                                    </span>
                                    <code>
                                      {attempt.method}{" "}
                                      {attempt.targetUrl}
                                    </code>
                                    <small>
                                      {attempt.durationMs}
                                      {" ms · "}
                                      {new Date(
                                        attempt.createdAt,
                                      ).toLocaleString()}
                                    </small>
                                    {#if attempt.error}
                                      <p>
                                        {attempt.error}
                                      </p>
                                    {/if}
                                  </li>
                                {/each}
                              </ol>
                            {:else}
                              {" "}
                              <p>
                                {"No replay or forwarding attempts for this capture."}
                              </p>
                              {" "}
                            {/if}
                          </div>
                        </section>
                      </div>
                    {/if}
                  </article>
                {/each}
                {#if !filteredInteractions.length}
                  <p class="empty">
                    {"No requests match these filters."}
                  </p>
                {/if}
              </div>
              {#if filteredInteractions.length}
                <nav aria-label="Request results pages" class="pagination">
                  <div class="page-summary">
                    <strong>
                      {"Page "}
                      {currentPage}
                      {" of "}
                      {totalPages}
                    </strong>
                    <span>
                      {"Showing "}
                      {firstResult}
                      {"–"}
                      {lastResult}
                      {" of "}
                      {filteredInteractions.length}
                      {" requests"}
                    </span>
                  </div>
                  {#if pageSize !== "all"}
                    <div class="page-links">
                      <a
                        aria-disabled={currentPage === 1}
                        href={stateUrl(currentPage - 1)}
                        onclick={(event) => {
                          event.preventDefault();
                          if (currentPage > 1) goToPage(currentPage - 1);
                        }}
                        class={[
                          "page-direction",
                          currentPage === 1 ? "disabled" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        {"← "}
                        <span>{"Previous"}</span>
                      </a>
                      {#each pageNumbers as page, _index0}
                        {#if page === "ellipsis"}
                          <span aria-hidden="true" class="page-ellipsis">
                            {"…"}
                          </span>
                        {:else}
                          <a
                            aria-label={`Page ${page}`}
                            aria-current={page === currentPage
                              ? "page"
                              : undefined}
                            href={stateUrl(page)}
                            onclick={(event) => {
                              event.preventDefault();
                              goToPage(page);
                            }}
                            class={[page === currentPage ? "current" : ""]
                              .filter(Boolean)
                              .join(" ")}
                          >
                            {page}
                          </a>
                        {/if}
                      {/each}
                      <a
                        aria-disabled={currentPage === totalPages}
                        href={stateUrl(currentPage + 1)}
                        onclick={(event) => {
                          event.preventDefault();
                          if (currentPage < totalPages)
                            goToPage(currentPage + 1);
                        }}
                        class={[
                          "page-direction",
                          currentPage === totalPages ? "disabled" : "",
                        ]
                          .filter(Boolean)
                          .join(" ")}
                      >
                        <span>{"Next"}</span>
                        {" →"}
                      </a>
                    </div>
                  {/if}
                </nav>
              {/if}
            {/if}{" "}
          {/if}{" "}
        {/if}
      </aside>
    </main>
  </div>
</div>
