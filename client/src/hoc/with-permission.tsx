import { PermissionType } from "@/constant";
import { useAuthContext } from "@/context/auth-provider";
import useWorkspaceId from "@/hooks/use-workspace-id";
import { Loader2 } from "lucide-react";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

const withPermission = <P extends object>(
  WrappedComponent: React.ComponentType<P>,
  requiredPermission: PermissionType
) => {
  const WithPermission = (props: P) => {
    const { user, hasPermission, isLoading, workspaceLoading } =
      useAuthContext();
    const navigate = useNavigate();
    const workspaceId = useWorkspaceId();

    const isPending = isLoading || workspaceLoading;

    useEffect(() => {
      if (isPending) return;
      if (!user || !hasPermission(requiredPermission)) {
        if (workspaceId) {
          navigate(`/workspace/${workspaceId}`, { replace: true });
        }
      }
    }, [isPending, user, hasPermission, requiredPermission, navigate, workspaceId]);

    if (isPending) {
      return (
        <div className="flex min-h-[240px] w-full items-center justify-center">
          <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" />
        </div>
      );
    }

    // Check if user has the required permission
    if (!user || !hasPermission(requiredPermission)) {
      return null;
    }
    // If the user has permission, render the wrapped component
    return <WrappedComponent {...props} />;
  };
  return WithPermission;
};

export default withPermission;
