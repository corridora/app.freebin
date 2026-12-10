import type { PageServerLoad } from "./$types";
import {
  CAPTURE_RATE_LIMIT_RPS,
  DEFAULT_STORAGE_LIMIT_BYTES,
} from "@/server/domain/limits";

export const load: PageServerLoad = () => ({
  dataCapMb: DEFAULT_STORAGE_LIMIT_BYTES / (1024 * 1024),
  requestsPerSecond: CAPTURE_RATE_LIMIT_RPS,
});
