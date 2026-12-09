// Apply Corridora's shared preference before paint, retaining existing Freebin choices.
try {
  const saved =
    localStorage.getItem("corridora.theme.v13") ??
    localStorage.getItem("freebin.theme");
  document.documentElement.dataset.theme =
    saved === "dark" ? "dark" : "classic";
} catch {
  document.documentElement.dataset.theme = "classic";
}
