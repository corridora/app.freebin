// Renew the document before 2027-11-01 and keep its contact monitored.
const securityDocument = [
  "Contact: mailto:security@corridora.com",
  "Expires: 2027-11-01T00:00:00Z",
  "Canonical: https://freebin.org/.well-known/security.txt",
  "Preferred-Languages: en",
  "",
].join("\n");

export function securityContactResponse(request) {
  if (new URL(request.url).pathname !== "/.well-known/security.txt") return null;
  if (!["GET", "HEAD"].includes(request.method)) {
    return new Response("Method not allowed", {
      status: 405,
      headers: { allow: "GET, HEAD", "cache-control": "no-store" },
    });
  }
  return new Response(request.method === "HEAD" ? null : securityDocument, {
    headers: {
      "content-type": "text/plain; charset=utf-8",
      "cache-control": "public, max-age=3600",
    },
  });
}
