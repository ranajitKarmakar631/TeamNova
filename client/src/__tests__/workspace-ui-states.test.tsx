import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import NotificationBell from "@/components/notification/notification-bell";
import EditWorkspaceForm from "@/components/workspace/edit-workspace-form";

const mockToast = vi.fn();
vi.mock("@/hooks/use-toast", () => ({
  toast: (...args: unknown[]) => mockToast(...args),
}));

vi.mock("@/hooks/use-workspace-id", () => ({
  default: () => "ws-1",
}));

vi.mock("@/context/socket-provider", () => ({
  useSocketContext: () => ({
    socket: null,
    isConnected: true,
    unreadByWorkspace: { "ws-1": 2 },
  }),
}));

const mockNotificationQuery = vi.fn();
const mockClearAllMutate = vi.fn();

vi.mock("@/features/notification", () => ({
  useGetUnreadNotificationCountQuery: () => ({ data: { unreadCount: 2 } }),
  useGetNotificationsQuery: (...args: unknown[]) => mockNotificationQuery(...args),
  useMarkNotificationAsReadMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useMarkAllNotificationsAsReadMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useDeleteNotificationMutation: () => ({ mutate: vi.fn(), isPending: false }),
  useClearAllNotificationsMutation: () => ({ mutate: mockClearAllMutate, isPending: false }),
}));

const mockEditWorkspaceMutate = vi.fn();
vi.mock("@/features/workspace", () => ({
  useEditWorkspaceMutation: () => ({
    mutate: (
      payload: unknown,
      opts?: { onSuccess?: () => void }
    ) => {
      mockEditWorkspaceMutate(payload);
      opts?.onSuccess?.();
    },
    isPending: false,
  }),
}));

vi.mock("@/context/auth-provider", () => ({
  useAuthContext: () => ({
    workspace: { _id: "ws-1", name: "Acme", description: "Old desc" },
    hasPermission: () => true,
  }),
}));

function renderWithProviders(ui: React.ReactElement) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Workspace UI States, Feedback & Confirmations", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockNotificationQuery.mockReturnValue({
      data: {
        notifications: [
          {
            _id: "n1",
            title: "Task assigned",
            message: "You were assigned to TSK-1",
            isRead: false,
            priority: "NORMAL",
            createdAt: new Date().toISOString(),
          },
        ],
      },
      isLoading: false,
      isError: false,
    });
  });

  it("NotificationBell defers full list fetch until opened and confirms before clearing all", async () => {
    const user = userEvent.setup();
    renderWithProviders(<NotificationBell />);

    // Initially closed: enabled should be false
    expect(mockNotificationQuery).toHaveBeenCalledWith(
      expect.objectContaining({ workspaceId: "ws-1" }),
      { enabled: false }
    );

    await user.click(screen.getByRole("button", { name: /open notifications/i }));

    expect(mockNotificationQuery).toHaveBeenLastCalledWith(
      expect.objectContaining({ workspaceId: "ws-1" }),
      { enabled: true }
    );

    // Click Clear All -> must show confirmation dialog instead of deleting immediately
    await user.click(screen.getByTitle(/clear all notifications/i));
    expect(mockClearAllMutate).not.toHaveBeenCalled();
    expect(screen.getByText(/are you sure you want to delete all notifications/i)).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /^clear all$/i }));
    expect(mockClearAllMutate).toHaveBeenCalledTimes(1);
  });

  it("NotificationBell renders error state when notification query fails", async () => {
    const user = userEvent.setup();
    mockNotificationQuery.mockReturnValue({
      data: undefined,
      isLoading: false,
      isError: true,
    });

    renderWithProviders(<NotificationBell />);
    await user.click(screen.getByRole("button", { name: /open notifications/i }));
    expect(screen.getByText(/failed to load notifications/i)).toBeInTheDocument();
  });

  it("EditWorkspaceForm shows success toast feedback after saving workspace settings", async () => {
    const user = userEvent.setup();
    renderWithProviders(<EditWorkspaceForm />);

    const nameInput = screen.getByPlaceholderText(/taco's co\./i);
    await user.clear(nameInput);
    await user.type(nameInput, "Acme Updated");

    await user.click(screen.getByRole("button", { name: /update workspace/i }));

    await waitFor(() => {
      expect(mockEditWorkspaceMutate).toHaveBeenCalledTimes(1);
      expect(mockToast).toHaveBeenCalledWith(
        expect.objectContaining({ title: "Workspace updated" })
      );
    });
  });
});
