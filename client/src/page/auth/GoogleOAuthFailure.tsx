import Logo from "@/components/logo";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Link, useNavigate } from "react-router-dom";

const GoogleOAuthFailure = () => {
  const navigate = useNavigate();

  return (
    <div className="flex min-h-svh flex-col items-center justify-center gap-6 bg-muted p-6 md:p-10">
      <div className="flex w-full max-w-sm flex-col gap-6">
        <Link
          to="/"
          className="flex items-center gap-2 self-center font-medium"
        >
          <Logo asLink={false} />
          TaskNova
        </Link>
        <div className="flex flex-col gap-6"></div>
      </div>
      <Card className="w-full max-w-sm">
        <CardContent className="pt-6 text-center space-y-4">
          <h1 className="text-lg font-semibold">Authentication Failed</h1>
          <p className="text-sm text-muted-foreground">
            We couldn&apos;t sign you in with Google. Please try again.
          </p>

          <Button onClick={() => navigate("/sign-in")} className="w-full">
            Back to Login
          </Button>
        </CardContent>
      </Card>
    </div>
  );
};

export default GoogleOAuthFailure;
