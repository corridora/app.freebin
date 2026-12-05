import * as route0 from "./routes/api/v1/bins/[id]/interactions/[requestId]/export/handler.ts";
import * as route1 from "./routes/api/v1/bins/[id]/interactions/[requestId]/forwarding/handler.ts";
import * as route2 from "./routes/api/v1/bins/[id]/interactions/[requestId]/replay/handler.ts";
import * as route3 from "./routes/api/v1/bins/[id]/interactions/[requestId]/share/handler.ts";
import * as route4 from "./routes/api/v1/bins/[id]/rules/test/handler.ts";
import * as route5 from "./routes/api/v1/bins/[id]/audit/handler.ts";
import * as route6 from "./routes/api/v1/bins/[id]/collaborators/handler.ts";
import * as route7 from "./routes/api/v1/bins/[id]/config/handler.ts";
import * as route8 from "./routes/api/v1/bins/[id]/export/handler.ts";
import * as route9 from "./routes/api/v1/bins/[id]/interactions/handler.ts";
import * as route10 from "./routes/api/v1/bins/[id]/interactions/[requestId]/handler.ts";
import * as route11 from "./routes/api/v1/bins/[id]/rules/handler.ts";
import * as route12 from "./routes/api/v1/bins/[id]/rules/[ruleId]/handler.ts";
import * as route13 from "./routes/api/v1/bins/[id]/share/handler.ts";
import * as route14 from "./routes/api/v1/bins/[id]/stream/handler.ts";
import * as route15 from "./routes/api/account/token/handler.ts";
import * as route16 from "./routes/api/auth/login/handler.ts";
import * as route17 from "./routes/api/auth/logout/handler.ts";
import * as route18 from "./routes/api/auth/register/handler.ts";
import * as authCallback from "./routes/api/auth/callback/handler.ts";
import * as binMove from "./routes/api/v1/bins/[id]/move/handler.ts";
import * as route19 from "./routes/api/v1/bins/handler.ts";
import * as route20 from "./routes/api/v1/bins/[id]/handler.ts";
import * as route21 from "./routes/api/config/handler.ts";
import * as route22 from "./routes/api/me/handler.ts";
import * as route23 from "./routes/b/[id]/[...path]/handler.ts";
import * as route24 from "./routes/mcp/handler.ts";
export const routes = [
  {
    path: "/api/v1/bins/[id]/interactions/[requestId]/export",
    handlers: route0,
  },
  {
    path: "/api/v1/bins/[id]/interactions/[requestId]/forwarding",
    handlers: route1,
  },
  {
    path: "/api/v1/bins/[id]/interactions/[requestId]/replay",
    handlers: route2,
  },
  {
    path: "/api/v1/bins/[id]/interactions/[requestId]/share",
    handlers: route3,
  },
  { path: "/api/v1/bins/[id]/rules/test", handlers: route4 },
  { path: "/api/v1/bins/[id]/audit", handlers: route5 },
  { path: "/api/v1/bins/[id]/move", handlers: binMove },
  { path: "/api/v1/bins/[id]/collaborators", handlers: route6 },
  { path: "/api/v1/bins/[id]/config", handlers: route7 },
  { path: "/api/v1/bins/[id]/export", handlers: route8 },
  { path: "/api/v1/bins/[id]/interactions", handlers: route9 },
  { path: "/api/v1/bins/[id]/interactions/[requestId]", handlers: route10 },
  { path: "/api/v1/bins/[id]/rules", handlers: route11 },
  { path: "/api/v1/bins/[id]/rules/[ruleId]", handlers: route12 },
  { path: "/api/v1/bins/[id]/share", handlers: route13 },
  { path: "/api/v1/bins/[id]/stream", handlers: route14 },
  { path: "/api/account/token", handlers: route15 },
  { path: "/api/auth/login", handlers: route16 },
  { path: "/api/auth/logout", handlers: route17 },
  { path: "/api/auth/register", handlers: route18 },
  { path: "/api/auth/callback", handlers: authCallback },
  { path: "/api/v1/bins", handlers: route19 },
  { path: "/api/v1/bins/[id]", handlers: route20 },
  { path: "/api/config", handlers: route21 },
  { path: "/api/me", handlers: route22 },
  { path: "/b/[id]/[...path]", handlers: route23 },
  { path: "/mcp", handlers: route24 },
];
