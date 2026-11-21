import { useQuery, UseQueryOptions } from "@tanstack/react-query";
import { getMemberDetailsApi } from "../api/member.api";
import { MemberDetailsResponseType } from "../types/member.types";
import { memberKeys } from "../member.keys";
import { CustomError } from "@/lib/api-error";

export const useMemberDetailsQuery = (
  workspaceId: string,
  memberId: string | null,
  options?: Omit<
    UseQueryOptions<MemberDetailsResponseType, CustomError>,
    "queryKey" | "queryFn"
  >
) => {
  return useQuery<MemberDetailsResponseType, CustomError>({
    queryKey: memberKeys.memberDetails(workspaceId, memberId || ""),
    queryFn: () =>
      getMemberDetailsApi({
        workspaceId,
        memberId: memberId!,
      }),
    enabled: Boolean(workspaceId && memberId),
    staleTime: 15 * 1000,
    ...options,
  });
};

export default useMemberDetailsQuery;
