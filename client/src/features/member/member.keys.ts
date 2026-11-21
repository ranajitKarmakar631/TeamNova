export const memberKeys = {
  all: ["members"] as const,
  workspaceMembers: (workspaceId: string) => ["members", workspaceId] as const,
  memberDetails: (workspaceId: string, memberId: string) =>
    ["members", workspaceId, "details", memberId] as const,
};

