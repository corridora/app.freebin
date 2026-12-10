import * as page0 from "./pages/layout.ts";
import * as page1 from "./pages/home.ts";
import * as page2 from "./pages/account.ts";
import * as page3 from "./pages/admin.ts";
import * as page4 from "./pages/bin/[id].ts";
import * as page5 from "./pages/demo.ts";
import * as page6 from "./pages/oauth/authorize.ts";
import * as page7 from "./pages/shared/bin/[token].ts";
import * as page8 from "./pages/shared/request/[token].ts";
import * as management from "./pages/manage.ts";
export const pages = [
  { path: "/", loader: page1.load },
  { path: "/account", loader: page2.load },
  { path: "/manage", loader: management.load },
  { path: "/admin", loader: page3.load },
  { path: "/bin/[id]", loader: page4.load },
  { path: "/demo", loader: page5.load },
  { path: "/oauth/authorize", loader: page6.load },
  { path: "/shared/bin/[token]", loader: page7.load },
  { path: "/shared/request/[token]", loader: page8.load },
];
export const layoutLoader = page0.load;
export const consentActions = page6.actions;
