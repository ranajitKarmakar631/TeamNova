import { useMutation, useQueryClient, UseMutationOptions } from "@tanstack/react-query";
import { changeWorkspaceMemberRoleApi } from "../api/member.api";
import {
  AllMembersInWorkspaceResponseType,
  ChangeWorkspaceMemberRoleType,
} from "../types/member.types";
import { memberKeys } from "../member.keys";
import { CustomError } from "@/lib/api-error";

export const useChangeMemberRoleMutation = (
  options?: UseMutationOptions<{ message: string }, CustomError, ChangeWorkspaceMemberRoleType>
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: changeWorkspaceMemberRoleApi,
    ...options,
    onSuccess: (data, variables, context) => {
      const membersKey = memberKeys.workspaceMembers(variables.workspaceId);
      const cached = queryClient.getQueryData<AllMembersInWorkspaceResponseType>(membersKey);
      const nextRole = cached?.roles.find((r) => r._id === variables.data.roleId);

      if (cached && nextRole) {
        queryClient.setQueryData<AllMembersInWorkspaceResponseType>(membersKey, {
          ...cached,
          members: cached.members.map((member) =>
            member.userId._id === variables.data.memberId ||
            member._id === variables.data.memberId
              ? { ...member, role: nextRole }
              : member
          ),
        });
      } else {
        queryClient.invalidateQueries({ queryKey: membersKey });
      }

      options?.onSuccess?.(data, variables, context);
    },
  });
};

