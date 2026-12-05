import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Permissions } from "@/constant";
import withPermission from "@/hoc/with-permission";
import { ProjectTableRowActions } from "@/components/workspace/project/table/project-row-actions";
import { DataTableRowActions } from "@/components/workspace/task/table/table-row-actions";
import LogoutDialog from "@/components/asidebar/logout-dialog";

const mockHasPermission = vi.fn();
const mockAuthState = {
  user: { _id: "u1", name: "Alice" },
  isLoading: false,
  workspaceLoading: false,
  hasPermission: mockHasPermission,
};

vi.mock("@/context/auth-provider", () => ({
  useAuthContext: () => mockAuthState,
}));

vi.mock("@/hooks/use-workspace-id", () => ({
  default: () => "ws-1",
}));

const mockLogoutMutate = vi.fn();
vi.mock("@/features/auth", () => ({
  useLogoutMutation: (opts: { onSuccess?: () => void }) => ({
    mutate: () => {
      mockLogoutMutate();
      opts?.onSuccess?.();
    },
    isPending: false,
  }),
}));

vi.mock("@/features/project", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/project")>();
  return {
    ...actual,
    useDeleteProjectMutation: () => ({ mutate: vi.fn(), isPending: false }),
  };
});

vi.mock("@/features/task", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/features/task")>();
  return {
    ...actual,
    useDeleteTaskMutation: () => ({ mutate: vi.fn(), isPending: false }),
  };
});

vi.mock("@/components/workspace/project/edit-project-dialog", () => ({
  default: () => null,
}));

vi.mock("@/components/workspace/task/edit-task-dialog", () => ({
  default: () => null,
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

describe("Permission Guards & Destructive Action Dialogs", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockAuthState.isLoading = false;
    mockAuthState.workspaceLoading = false;
  });

  it("withPermission renders protected content when permitted and hides when denied", () => {
    const Protected = () => <div>Secret Settings</div>;
    const Guarded = withPermission(Protected, Permissions.MANAGE_WORKSPACE_SETTINGS);

    mockHasPermission.mockReturnValue(true);
    const { rerender } = renderWithProviders(<Guarded />);
    expect(screen.getByText("Secret Settings")).toBeInTheDocument();

    mockHasPermission.mockReturnValue(false);
    rerender(
      <QueryClientProvider client={new QueryClient()}>
        <MemoryRouter>
          <Guarded />
        </MemoryRouter>
      </QueryClientProvider>
    );
    expect(screen.queryByText("Secret Settings")).not.toBeInTheDocument();
  });

  it("ProjectTableRowActions hides Edit/Delete for users without permissions and shows ConfirmDialog when permitted", async () => {
    const user = userEvent.setup();
    const row = {
      original: {
        _id: "proj-1",
        name: "Alpha",
        emoji: "🚀",
        description: "",
      },
    } as any;

    mockHasPermission.mockReturnValue(false);
    const { unmount } = renderWithProviders(<ProjectTableRowActions row={row} />);
    await user.click(screen.getByRole("button", { name: /open menu/i }));
    expect(screen.getByText(/view details/i)).toBeInTheDocument();
    expect(screen.queryByText(/edit project/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/delete project/i)).not.toBeInTheDocument();
    unmount();

    mockHasPermission.mockImplementation(
      (p) => p === Permissions.DELETE_PROJECT || p === Permissions.EDIT_PROJECT
    );
    renderWithProviders(<ProjectTableRowActions row={row} />);
    await user.click(screen.getByRole("button", { name: /open menu/i }));
    await user.click(screen.getByText(/delete project/i));
    expect(screen.getByText(/are you sure you want to delete/i)).toBeInTheDocument();
  });

  it("DataTableRowActions hides menu completely when user lacks EDIT_TASK and DELETE_TASK", () => {
    mockHasPermission.mockReturnValue(false);
    const row = {
      original: { _id: "task-1", taskCode: "TSK-1", title: "Test" },
    } as any;

    const { container } = renderWithProviders(<DataTableRowActions row={row} />);
    expect(container.firstChild).toBeNull();
  });

  it("LogoutDialog renders outline Cancel button and invokes logout mutation", async () => {
    const user = userEvent.setup();
    const setIsOpen = vi.fn();
    renderWithProviders(<LogoutDialog isOpen={true} setIsOpen={setIsOpen} />);

    const cancelBtn = screen.getByRole("button", { name: /cancel/i });
    expect(cancelBtn.className).toContain("border");

    await user.click(screen.getByRole("button", { name: /sign out/i }));
    expect(mockLogoutMutate).toHaveBeenCalledTimes(1);
    expect(setIsOpen).toHaveBeenCalledWith(false);
  });
});
