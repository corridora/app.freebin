import type { RequestHandler } from "../../../../context.ts";
import { json } from "../../../../domain/db.ts";

export const POST: RequestHandler = async () =>
  json(
    {
      error:
        "Accounts are managed by Corridora. Continue with Corridora to create or use your account.",
      loginUrl: "/account",
    },
    { status: 409 },
  );
