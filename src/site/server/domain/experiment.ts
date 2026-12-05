export type Experiment = {
  id: string;
  arm: "control" | "candidate";
  unit: string;
};

export function requestExperiment(
  request: Request,
  trusted: boolean,
): Experiment | null {
  if (!trusted) return null;
  const id = request.headers.get("x-freebin-experiment-id") || "";
  const arm = request.headers.get("x-freebin-experiment-arm");
  const unit = request.headers.get("x-freebin-experiment-unit") || "";
  if (
    !/^[a-z0-9][a-z0-9-]{0,63}$/.test(id) ||
    (arm !== "control" && arm !== "candidate") ||
    !/^[0-9a-f-]{36}$/.test(unit)
  )
    return null;
  return { id, arm, unit };
}

export function experimentAttributes(experiment: Experiment | null) {
  return experiment
    ? {
        "experiment.id": experiment.id,
        "experiment.arm": experiment.arm,
        "experiment.unit": experiment.unit,
      }
    : {};
}
