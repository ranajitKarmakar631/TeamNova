import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import SignIn from "@/page/auth/Sign-in";
import SignUp from "@/page/auth/Sign-up";
import GoogleOAuthFailure from "@/page/auth/GoogleOAuthFailure";
import InviteUser from "@/page/invite/InviteUser";
import AddWorkspace from "@/components/add-workspace/AddWorkspace";
import { isAuthRoute } from "@/routes/common/routePaths";

const mockLoginMutate = vi.fn();
const mockRegisterMutate = vi.fn();
const mockAcceptInviteMutate = vi.fn();
const mockJoinWorkspaceMutate = vi.fn();
const mockCreateWorkspaceMutate = vi.fn();

vi.mock("@/features/auth", () => ({
  useLoginMutation: () => ({ mutate: mockLoginMutate, isPending: false }),
  useRegisterMutation: () => ({ mutate: mockRegisterMutate, isPending: false }),
  useAuth: () => ({ data: undefined, isPending: false }),
}));

vi.mock("@/features/workspace", () => ({
  useInviteDetailsQuery: () => ({
    data: {
      workspaceName: "Acme Corp",
      inviterName: "Alice",
      roleName: "EMPLOYEE",
    },
    isPending: false,
    isError: false,
    error: null,
  }),
  useAcceptInviteMutation: () => ({
    mutate: mockAcceptInviteMutate,
    isPending: false,
  }),
  useJoinWorkspaceMutation: (opts?: { onSuccess?: (d: any) => void }) => ({
    mutate: (code: string) => {
      mockJoinWorkspaceMutate(code);
      opts?.onSuccess?.({ workspaceId: "ws-joined" });
    },
    isPending: false,
  }),
  useCreateWorkspaceMutation: () => ({
    mutate: mockCreateWorkspaceMutate,
    isPending: false,
  }),
}));

function renderWithProviders(ui: React.ReactElement, initialEntries = ["/"]) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter initialEntries={initialEntries}>{ui}</MemoryRouter>
    </QueryClientProvider>
  );
}

describe("Authentication & Routing UI", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it("isAuthRoute recognizes /sign-in, /sign-up, /login, and OAuth callback", () => {
    expect(isAuthRoute("/sign-in")).toBe(true);
    expect(isAuthRoute("/sign-up")).toBe(true);
    expect(isAuthRoute("/login")).toBe(true);
    expect(isAuthRoute("/google/oauth/callback")).toBe(true);
    expect(isAuthRoute("/workspace/123")).toBe(false);
  });

  it("SignIn validates required fields and submits valid credentials", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignIn />);

    const submitBtn = screen.getByRole("button", { name: /login/i });
    await user.click(submitBtn);

    await waitFor(() => {
      expect(screen.getByText(/invalid email address/i)).toBeInTheDocument();
    });
    expect(mockLoginMutate).not.toHaveBeenCalled();

    await user.type(screen.getByPlaceholderText(/m@example\.com/i), "alice@acme.com");
    await user.type(screen.getByLabelText(/password/i), "Secret123!");
    await user.click(submitBtn);

    await waitFor(() => {
      expect(mockLoginMutate).toHaveBeenCalledTimes(1);
    });
    expect(mockLoginMutate.mock.calls[0][0]).toEqual({
      email: "alice@acme.com",
      password: "Secret123!",
    });
  });

  it("SignUp renders corrected John Doe placeholder and validates inputs", async () => {
    const user = userEvent.setup();
    renderWithProviders(<SignUp />);

    expect(screen.getByPlaceholderText("John Doe")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /sign up/i }));
    await waitFor(() => {
      expect(screen.getByText(/name is required/i)).toBeInTheDocument();
    });
    expect(mockRegisterMutate).not.toHaveBeenCalled();
  });

  it("GoogleOAuthFailure navigates to /sign-in when Back to Login is clicked", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/google/oauth/failure" element={<GoogleOAuthFailure />} />
        <Route path="/sign-in" element={<div>Sign In Target</div>} />
      </Routes>,
      ["/google/oauth/failure"]
    );

    await user.click(screen.getByRole("button", { name: /back to login/i }));
    expect(screen.getByText("Sign In Target")).toBeInTheDocument();
  });

  it("InviteUser links unauthenticated Login button to /sign-in with returnUrl", () => {
    renderWithProviders(
      <Routes>
        <Route path="/invite/workspace/:inviteCode/join" element={<InviteUser />} />
      </Routes>,
      ["/invite/workspace/abc123/join"]
    );

    const loginLink = screen.getByRole("link", { name: /login/i });
    expect(loginLink).toHaveAttribute(
      "href",
      expect.stringContaining("/sign-in?returnUrl=")
    );
  });

  it("AddWorkspace onboarding allows joining an existing workspace via invite link", async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/workspace/create/new" element={<AddWorkspace />} />
        <Route path="/workspace/:workspaceId" element={<div>Joined Workspace View</div>} />
      </Routes>,
      ["/workspace/create/new"]
    );

    await user.click(screen.getByRole("tab", { name: /join with invite link/i }));
    await user.type(
      screen.getByLabelText(/invite link or code/i),
      "http://localhost:3000/invite/workspace/tok123/join"
    );
    await user.click(screen.getByRole("button", { name: /join workspace/i }));

    expect(mockJoinWorkspaceMutate).toHaveBeenCalledWith("tok123");
    expect(screen.getByText("Joined Workspace View")).toBeInTheDocument();
  });
});
