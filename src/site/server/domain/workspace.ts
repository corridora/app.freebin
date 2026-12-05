import { HttpError } from "../http.ts";

export type WorkspaceOrganization = {
  id: string;
  name: string;
  role: "tenant_admin" | "member";
};

const organizationsByRequest = new WeakMap<Request, WorkspaceOrganization[]>();

export function isOrganizationId(value: unknown): value is string {
  return typeof value === "string" && /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(value);
}

export function setOrganizations(request: Request, organizations: WorkspaceOrganization[]) {
  organizationsByRequest.set(request, organizations);
}

export function getOrganizations(request: Request): WorkspaceOrganization[] {
  return organizationsByRequest.get(request) ?? [];
}

export function getOrganization(request: Request, id: string): WorkspaceOrganization | undefined {
  return getOrganizations(request).find((organization) => organization.id === id);
}

export function selectWorkspace(request: Request, value: unknown): WorkspaceOrganization | null {
  if (value === undefined || value === null) return null;
  if (!isOrganizationId(value)) throw new HttpError(400, "Choose a valid organization workspace.");
  const organization = getOrganization(request, value);
  if (!organization) throw new HttpError(403, "You do not have access to this organization workspace.");
  return organization;
}
