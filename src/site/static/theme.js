// Apply the saved palette before the page paints. Storage is optional.
try {
  document.documentElement.dataset.theme =
    localStorage.getItem("freebin.theme") === "dark" ? "dark" : "classic";
} catch {
  document.documentElement.dataset.theme = "classic";
}
