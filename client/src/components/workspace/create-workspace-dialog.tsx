import { Suspense, lazy } from "react";
import { Loader } from "lucide-react";
import useCreateWorkspaceDialog from "@/hooks/use-create-workspace-dialog";
import { Dialog, DialogContent, DialogTitle } from "@/components/ui/dialog";

const AddWorkspace = lazy(() => import("@/components/add-workspace"));

const CreateWorkspaceDialog = () => {
  const { open, onClose } = useCreateWorkspaceDialog();
  return (
    <Dialog modal={true} open={open} onOpenChange={onClose}>
      <DialogContent className="sm:max-w-2xl max-h-[90vh] overflow-y-auto scrollbar-no-track !p-0 border-0 rounded-2xl">
        <DialogTitle className="sr-only">Create Workspace</DialogTitle>
        {open && (
          <Suspense
            fallback={
              <div className="flex items-center justify-center p-12">
                <Loader className="w-6 h-6 animate-spin text-muted-foreground" />
              </div>
            }
          >
            <AddWorkspace onClose={onClose} onBack={onClose} isDialog={true} />
          </Suspense>
        )}
      </DialogContent>
    </Dialog>
  );
};

export default CreateWorkspaceDialog;
