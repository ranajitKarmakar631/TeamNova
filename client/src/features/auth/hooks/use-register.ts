import { useMutation, useQueryClient, UseMutationOptions } from "@tanstack/react-query";
import { registerApi } from "../api/auth.api";
import { registerType } from "../types/auth.types";
import { authKeys } from "../auth.keys";
import { CustomError } from "@/lib/api-error";

export const useRegisterMutation = (
  options?: UseMutationOptions<unknown, CustomError, registerType>
) => {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: registerApi,
    ...options,
    onSuccess: async (data, variables, context) => {
      await queryClient.refetchQueries({ queryKey: authKeys.authUser });
      options?.onSuccess?.(data, variables, context);
    },
  });
};

