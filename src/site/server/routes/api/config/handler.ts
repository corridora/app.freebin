import type {
  RequestHandler,
  PageServerLoad,
  LayoutServerLoad,
  Actions,
} from "../../../context.ts";
import { json } from "../../../domain/db.ts";
import { requestExperiment } from "../../../domain/experiment.ts";
import { rumConfig } from "../../../telemetry-config.js";
import {
  deploymentEnvironment,
  serviceVersion,
} from "../../../domain/telemetry.ts";

export const GET: RequestHandler = async ({ platform, request }) =>
  json({
    experiment: requestExperiment(
      request,
      platform.env.EXPERIMENT_ROUTER_TRUSTED?.toLowerCase() === "true",
    ),
    ...rumConfig(platform?.env),
    deploymentEnvironment: deploymentEnvironment(platform?.env),
    appVersion: serviceVersion(platform?.env) || null,
    signupsEnabled: ["1", "true", "yes", "on"].includes(
      (platform?.env.SIGNUPS_ENABLED || "").toLowerCase(),
    ),
  });
