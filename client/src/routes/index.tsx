import { Suspense, lazy } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";
import { NuqsAdapter } from "nuqs/adapters/react-router";
import { Loader } from "lucide-react";
import ProtectedRoute from "./protected.route";
import AuthRoute from "./auth.route";
import WorkspaceRedirect from "./workspace.redirect";
import {
  authenticationRoutePaths,
  baseRoutePaths,
  protectedRoutePaths,
} from "./common/routes";
import { PROTECTED_ROUTES } from "./common/routePaths";
import AppLayout from "@/layout/app.layout";
import BaseLayout from "@/layout/base.layout";
import ErrorBoundary from "@/components/error-boundary";

const NotFound = lazy(() => import("@/page/errors/NotFound"));
const AddWorkspace = lazy(() => import("@/components/add-workspace"));

function RouteLoadingFallback() {
  return (
    <div className="min-h-screen w-full flex items-center justify-center">
      <Loader className="w-7 h-7 animate-spin text-muted-foreground" />
    </div>
  );
}

function AppRoutes() {
  return (
    <BrowserRouter>
      <NuqsAdapter>
        <ErrorBoundary>
          <Suspense fallback={<RouteLoadingFallback />}>
            <Routes>
              {/* Base / Public layout routes */}
              <Route element={<BaseLayout />}>
                {baseRoutePaths.map((route) => (
                  <Route
                    key={route.path}
                    path={route.path}
                    element={route.element}
                  />
                ))}
              </Route>

              {/* Authentication routes */}
              <Route element={<AuthRoute />}>
                <Route element={<BaseLayout />}>
                  {authenticationRoutePaths.map((route) => (
                    <Route
                      key={route.path}
                      path={route.path}
                      element={route.element}
                    />
                  ))}
                </Route>
              </Route>

              {/* Protected routes */}
              <Route element={<ProtectedRoute />}>
                <Route path="/workspace" element={<WorkspaceRedirect />} />

                {/* Standalone create workspace page */}
                <Route element={<BaseLayout />}>
                  <Route
                    path={PROTECTED_ROUTES.CREATE_WORKSPACE}
                    element={<AddWorkspace />}
                  />
                </Route>

                {/* Workspace app layout routes */}
                <Route element={<AppLayout />}>
                  {protectedRoutePaths.map((route) => (
                    <Route
                      key={route.path}
                      path={route.path}
                      element={route.element}
                    />
                  ))}
                </Route>
              </Route>

              {/* Catch-all for undefined routes */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </Suspense>
        </ErrorBoundary>
      </NuqsAdapter>
    </BrowserRouter>
  );
}

export default AppRoutes;
