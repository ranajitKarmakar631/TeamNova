import { Loader } from "lucide-react";
import { Link, useNavigate, useParams } from "react-router-dom";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import Logo from "@/components/logo";
import { Button } from "@/components/ui/button";
import { BASE_ROUTE } from "@/routes/common/routePaths";
import { useAuth } from "@/features/auth";
import {
  useInviteDetailsQuery,
  useJoinWorkspaceMutation,
} from "@/features/workspace";
import { toast } from "@/hooks/use-toast";

const InviteUser = () => {
  const navigate = useNavigate();

  const param = useParams();
  const inviteCode = param.inviteCode as string;

  const { data: authData, isPending: isAuthPending } = useAuth();
  const user = authData?.user;

  const {
    data: inviteDetails,
    isPending: isInvitePending,
    isError: isInviteError,
    error: inviteError,
  } = useInviteDetailsQuery(inviteCode);

  const { mutate, isPending: isLoading } = useJoinWorkspaceMutation();

  const returnUrl = encodeURIComponent(
    `${BASE_ROUTE.INVITE_URL.replace(":inviteCode", inviteCode)}`
  );

  const handleSubmit = (e: { preventDefault: () => void }) => {
    e.preventDefault();
    mutate(inviteCode, {
      onSuccess: (data) => {
        navigate(`/workspace/${data.workspaceId}`);
      },
      onError: (error) => {
        toast({
          title: "Error",
          description: error.message,
          variant: "destructive",
        });
      },
    });
  };

  const inviterName = inviteDetails?.inviter?.name;
  const roleName = inviteDetails?.role;

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-6 md:p-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <Link
          to="/"
          className="flex items-center gap-2 self-center font-medium"
        >
          <Logo asLink={false} />
          TaskNova
        </Link>
        <div className="flex flex-col gap-6">
          <Card>
            <CardHeader className="text-center">
              <CardTitle className="text-xl">
                {inviteDetails?.workspace?.name
                  ? `Join ${inviteDetails.workspace.name}`
                  : "You're invited to join a TaskNova Workspace!"}
              </CardTitle>
              <CardDescription>
                {inviterName
                  ? `${inviterName} has invited you to join this workspace${
                      roleName ? ` as ${roleName}` : ""
                    }.`
                  : "You need to be logged into your TaskNova account to join this Workspace."}
              </CardDescription>
            </CardHeader>
            <CardContent>
              {isAuthPending || isInvitePending ? (
                <Loader className="!w-11 !h-11 animate-spin place-self-center flex" />
              ) : isInviteError ? (
                <div className="text-center space-y-4 py-3">
                  <p className="text-sm text-destructive">
                    {(inviteError as { message?: string })?.message ||
                      "This invitation link is invalid, expired, or has been revoked."}
                  </p>
                  <Link to="/sign-in" className="inline-block w-full">
                    <Button variant="outline" className="w-full">
                      Return to Sign In
                    </Button>
                  </Link>
                </div>
              ) : (
                <div>
                  {user ? (
                    <div className="flex items-center justify-center my-3">
                      <form onSubmit={handleSubmit}>
                        <Button
                          type="submit"
                          disabled={isLoading}
                          className="!bg-green-500 !text-white text-[23px] !h-auto"
                        >
                          {isLoading && (
                            <Loader className="!w-6 !h-6 animate-spin" />
                          )}
                          Join the Workspace
                        </Button>
                      </form>
                    </div>
                  ) : (
                    <div className="flex flex-col md:flex-row items-center gap-2">
                      <Link
                        className="flex-1 w-full text-base"
                        to={`/sign-up?returnUrl=${returnUrl}`}
                      >
                        <Button className="w-full">Signup</Button>
                      </Link>
                      <Link
                        className="flex-1 w-full text-base"
                        to={`/sign-in?returnUrl=${returnUrl}`}
                      >
                        <Button variant="secondary" className="w-full border">
                          Login
                        </Button>
                      </Link>
                    </div>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};

export default InviteUser;
