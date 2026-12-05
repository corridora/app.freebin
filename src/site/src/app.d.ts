import type { PageContext } from "../server/page-context";
declare global {
  namespace App {
    interface Locals {
      freebin: PageContext;
    }
  }
}
export {};
