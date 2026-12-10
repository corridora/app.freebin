export type FreebinOrganization = {
  id: string;
  name: string;
  role: "tenant_admin" | "member";
};

export type AccountBin = {
  binId: string;
  name: string;
  isOwner: number | boolean;
  ownerEmail: string | null;
  interactionCount: number;
};

export type AccountKey = {
  id: string;
  name: string;
  prefix: string;
  createdAt: string;
};

export type AccountData = {
  user?: {
    id: string;
    email: string;
    storageUsedBytes?: number;
    storageLimitBytes?: number;
  } | null;
  bins?: AccountBin[];
  apiKeys?: AccountKey[];
  organizations?: FreebinOrganization[];
  organizationId?: string | null;
  canManage?: boolean;
  binLimit?: number;
  keyLimit?: number;
  storageUsedBytes?: number;
  storageLimitBytes?: number;
  siteOrigin?: string;
  accountManagementUrl?: string;
  returnTo?: string;
  authError?: string;
};
