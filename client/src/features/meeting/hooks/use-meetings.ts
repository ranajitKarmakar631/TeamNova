import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addParticipantsApi,
  cancelMeetingApi,
  completeMeetingApi,
  convertActionItemToTaskApi,
  createActionItemApi,
  createMeetingApi,
  createTopicApi,
  deleteTopicApi,
  finalizeAgendaApi,
  getAllMeetingsApi,
  getCalendarMeetingsApi,
  getMeetingActivitiesApi,
  getMeetingByIdApi,
  getMeetingStatsApi,
  recordAttendanceApi,
  removeParticipantApi,
  reorderTopicsApi,
  rescheduleMeetingApi,
  reviewTopicApi,
  rsvpMeetingApi,
  startMeetingApi,
  updateActionItemApi,
  updateMeetingApi,
  updateTopicApi,
  upsertMinutesApi,
} from "../api/meeting.api";
import { GetAllMeetingsQuery, IMeetingActionItem } from "../types/meeting.types";
import { meetingKeys } from "../meeting.keys";
import { taskKeys } from "@/features/task";
import { workspaceKeys } from "@/features/workspace";
import { toast } from "@/hooks/use-toast";

const showMeetingMutationError =
  (fallbackMessage: string) => (err: any) => {
    toast({
      title: "Error",
      description: err?.response?.data?.message || fallbackMessage,
      variant: "destructive",
    });
  };

export const useGetAllMeetingsQuery = (params: GetAllMeetingsQuery) => {
  return useQuery({
    queryKey: meetingKeys.list(params.workspaceId, params),
    queryFn: () => getAllMeetingsApi(params),
    enabled: !!params.workspaceId,
    staleTime: 10 * 1000,
  });
};

export const useGetMeetingStatsQuery = (workspaceId: string) => {
  return useQuery({
    queryKey: meetingKeys.stats(workspaceId),
    queryFn: () => getMeetingStatsApi(workspaceId),
    enabled: !!workspaceId,
    staleTime: 15 * 1000,
  });
};

export const useGetCalendarMeetingsQuery = (
  workspaceId: string,
  start: string,
  end: string,
  filterType?: string
) => {
  return useQuery({
    queryKey: meetingKeys.calendar(workspaceId, start, end, filterType),
    queryFn: () => getCalendarMeetingsApi(workspaceId, start, end, filterType),
    enabled: !!workspaceId && !!start && !!end,
    staleTime: 15 * 1000,
  });
};

export const useGetMeetingByIdQuery = (workspaceId: string, meetingId: string) => {
  return useQuery({
    queryKey: meetingKeys.detail(workspaceId, meetingId),
    queryFn: () => getMeetingByIdApi(workspaceId, meetingId),
    enabled: !!workspaceId && !!meetingId,
    staleTime: 10 * 1000,
  });
};

export const useGetMeetingActivitiesQuery = (workspaceId: string, meetingId: string) => {
  return useQuery({
    queryKey: meetingKeys.activities(workspaceId, meetingId),
    queryFn: () => getMeetingActivitiesApi(workspaceId, meetingId),
    enabled: !!workspaceId && !!meetingId,
  });
};

// Mutations
export const useCreateMeetingMutation = (workspaceId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => createMeetingApi({ workspaceId, data }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });
      queryClient.invalidateQueries({ queryKey: meetingKeys.stats(workspaceId) });
      queryClient.invalidateQueries({ queryKey: [...meetingKeys.all, "calendar", workspaceId] });
      toast({ title: "Success", description: "Meeting scheduled successfully!" });
    },
    onError: showMeetingMutationError("Failed to schedule meeting"),
  });
};

export const useUpdateMeetingMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => updateMeetingApi(workspaceId, meetingId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });
      queryClient.invalidateQueries({ queryKey: [...meetingKeys.all, "calendar", workspaceId] });
      toast({ title: "Success", description: "Meeting updated successfully!" });
    },
    onError: showMeetingMutationError("Failed to update meeting"),
  });
};

export const useRescheduleMeetingMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { startAt: string | Date; endAt: string | Date; timezone?: string }) =>
      rescheduleMeetingApi(workspaceId, meetingId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });
      queryClient.invalidateQueries({ queryKey: meetingKeys.stats(workspaceId) });
      queryClient.invalidateQueries({ queryKey: [...meetingKeys.all, "calendar", workspaceId] });
      toast({ title: "Success", description: "Meeting rescheduled successfully!" });
    },
    onError: showMeetingMutationError("Failed to reschedule meeting"),
  });
};

export const useCancelMeetingMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (cancelReason?: string) =>
      cancelMeetingApi(workspaceId, meetingId, cancelReason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });
      queryClient.invalidateQueries({ queryKey: meetingKeys.stats(workspaceId) });
      queryClient.invalidateQueries({ queryKey: [...meetingKeys.all, "calendar", workspaceId] });
      toast({ title: "Meeting Cancelled", description: "Meeting has been cancelled." });
    },
    onError: showMeetingMutationError("Failed to cancel meeting"),
  });
};

export const useStartMeetingMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => startMeetingApi(workspaceId, meetingId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });
      queryClient.invalidateQueries({ queryKey: [...meetingKeys.all, "calendar", workspaceId] });
      toast({ title: "Meeting Started", description: "Meeting status changed to In Progress." });
    },
    onError: showMeetingMutationError("Failed to start meeting"),
  });
};

export const useCompleteMeetingMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => completeMeetingApi(workspaceId, meetingId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.lists() });
      queryClient.invalidateQueries({ queryKey: meetingKeys.stats(workspaceId) });
      queryClient.invalidateQueries({ queryKey: [...meetingKeys.all, "calendar", workspaceId] });
      toast({ title: "Meeting Completed", description: "Meeting has been marked as completed." });
    },
    onError: showMeetingMutationError("Failed to complete meeting"),
  });
};

export const useAddParticipantsMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { userIds: string[]; role?: string }) =>
      addParticipantsApi(workspaceId, meetingId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      toast({ title: "Success", description: "Participants added successfully!" });
    },
    onError: showMeetingMutationError("Failed to add participants"),
  });
};

export const useRemoveParticipantMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (targetUserId: string) =>
      removeParticipantApi(workspaceId, meetingId, targetUserId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      toast({ title: "Success", description: "Participant removed." });
    },
    onError: showMeetingMutationError("Failed to remove participant"),
  });
};

export const useRsvpMeetingMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { status: any; declineReason?: string | null }) =>
      rsvpMeetingApi(workspaceId, meetingId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      queryClient.invalidateQueries({ queryKey: meetingKeys.stats(workspaceId) });
      toast({ title: "RSVP Updated", description: "Your response has been saved." });
    },
    onError: showMeetingMutationError("Failed to update RSVP"),
  });
};

export const useRecordAttendanceMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { attendanceStatus: any }) =>
      recordAttendanceApi(workspaceId, meetingId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
    },
    onError: showMeetingMutationError("Failed to record attendance"),
  });
};

export const useCreateTopicMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => createTopicApi(workspaceId, meetingId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      toast({ title: "Success", description: "Discussion topic added." });
    },
    onError: showMeetingMutationError("Failed to add topic"),
  });
};

export const useUpdateTopicMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ topicId, data }: { topicId: string; data: any }) =>
      updateTopicApi(workspaceId, meetingId, topicId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
    },
    onError: showMeetingMutationError("Failed to update topic"),
  });
};

export const useReorderTopicsMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (topicIds: string[]) =>
      reorderTopicsApi(workspaceId, meetingId, topicIds),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
    },
    onError: showMeetingMutationError("Failed to reorder topics"),
  });
};

export const useReviewTopicMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ topicId, status }: { topicId: string; status: "APPROVED" | "REJECTED" }) =>
      reviewTopicApi(workspaceId, meetingId, topicId, status),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      toast({ title: "Success", description: "Topic reviewed." });
    },
    onError: showMeetingMutationError("Failed to review topic"),
  });
};

export const useDeleteTopicMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (topicId: string) => deleteTopicApi(workspaceId, meetingId, topicId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      toast({ title: "Success", description: "Topic deleted." });
    },
    onError: showMeetingMutationError("Failed to delete topic"),
  });
};

export const useFinalizeAgendaMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: () => finalizeAgendaApi(workspaceId, meetingId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      toast({ title: "Agenda Finalized", description: "The agenda is now locked for modifications." });
    },
    onError: showMeetingMutationError("Failed to finalize agenda"),
  });
};

export const useUpsertMinutesMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: { summary?: string; decisions?: string[]; unresolvedIssues?: string[] }) =>
      upsertMinutesApi(workspaceId, meetingId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      toast({ title: "Success", description: "Meeting minutes saved." });
    },
    onError: showMeetingMutationError("Failed to save meeting minutes"),
  });
};

export const useCreateActionItemMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (data: any) => createActionItemApi(workspaceId, meetingId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      toast({ title: "Success", description: "Action item created." });
    },
    onError: showMeetingMutationError("Failed to create action item"),
  });
};

export const useUpdateActionItemMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ actionItemId, data }: { actionItemId: string; data: Partial<IMeetingActionItem> }) =>
      updateActionItemApi(workspaceId, meetingId, actionItemId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
    },
    onError: showMeetingMutationError("Failed to update action item"),
  });
};

export const useConvertActionItemToTaskMutation = (workspaceId: string, meetingId: string) => {
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ actionItemId, data }: { actionItemId: string; data: any }) =>
      convertActionItemToTaskApi(workspaceId, meetingId, actionItemId, data),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: meetingKeys.detail(workspaceId, meetingId) });
      queryClient.invalidateQueries({ queryKey: taskKeys.allTasksInWorkspace(workspaceId) });
      queryClient.invalidateQueries({ queryKey: workspaceKeys.analytics(workspaceId) });
      queryClient.invalidateQueries({ queryKey: ["project-analytics"] });
      queryClient.invalidateQueries({ queryKey: ["project-overview"] });
      toast({ title: "Converted to Task", description: "Project task has been created successfully!" });
    },
    onError: showMeetingMutationError("Failed to convert action item to task"),
  });
};
