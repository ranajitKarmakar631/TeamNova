import { Link, Outlet } from "react-router-dom";
import { SidebarProvider, SidebarInset } from "@/components/ui/sidebar";
import { AuthProvider, useAuthContext } from "@/context/auth-provider";
import { SocketProvider } from "@/context/socket-provider";
import Asidebar from "@/components/asidebar/asidebar";
import Header from "@/components/header";
import CreateWorkspaceDialog from "@/components/workspace/create-workspace-dialog";
import CreateProjectDialog from "@/components/workspace/project/create-project-dialog";
import useWorkspaceId from "@/hooks/use-workspace-id";
import { Button } from "@/components/ui/button";

const WorkspaceContent = () => {
  const workspaceId = useWorkspaceId();
  const { workspace, workspaceLoading, error, user } = useAuthContext();

  if (workspaceId && !workspaceLoading && !workspace && error) {
    const fallbackWorkspaceId =
      typeof user?.currentWorkspace === "string"
        ? user.currentWorkspace
        : user?.currentWorkspace?._id;
    const fallbackHref = fallbackWorkspaceId
      ? `/workspace/${fallbackWorkspaceId}`
      : "/";

    return (
      <div className="flex flex-col items-center justify-center min-h-[60vh] text-center px-4 space-y-3">
        <h1 className="text-2xl font-bold tracking-tight">Workspace not found</h1>
        <p className="text-sm text-muted-foreground max-w-md">
          This workspace does not exist or you do not have permission to access it.
        </p>
        <Button asChild>
          <Link to={fallbackHref}>Go to your workspace</Link>
        </Button>
      </div>
    );
  }

  return <Outlet />;
};

const AppLayout = () => {
  return (
    <AuthProvider>
      <SocketProvider>
        <SidebarProvider>
          <Asidebar />
          <SidebarInset className="min-w-0 overflow-x-hidden">
            <div className="w-full">
              <>
                <Header />
                <div className="px-1 lg:px-5 py-3">
                  <WorkspaceContent />
                </div>
              </>
              <CreateWorkspaceDialog />
              <CreateProjectDialog />
            </div>
          </SidebarInset>
        </SidebarProvider>
      </SocketProvider>
    </AuthProvider>
  );
};

export default AppLayout;
