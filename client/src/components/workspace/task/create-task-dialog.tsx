import React, { useState } from "react";
import { Plus } from "lucide-react";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import CreateTaskForm from "./create-task-form";
import { TaskStatusEnumType } from "@/constant";

interface CreateTaskDialogProps {
  projectId?: string;
  defaultStatus?: TaskStatusEnumType;
  trigger?: React.ReactNode;
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

const CreateTaskDialog = (props: CreateTaskDialogProps) => {
  const [internalOpen, setInternalOpen] = useState(false);
  const isControlled = props.open !== undefined;
  const isOpen = isControlled ? Boolean(props.open) : internalOpen;

  const handleOpenChange = (nextOpen: boolean) => {
    if (!isControlled) {
      setInternalOpen(nextOpen);
    }
    props.onOpenChange?.(nextOpen);
  };

  const onClose = () => {
    handleOpenChange(false);
  };

  return (
    <div>
      <Dialog modal={true} open={isOpen} onOpenChange={handleOpenChange}>
        {props.trigger ? (
          isControlled ? null : (
            <DialogTrigger asChild>{props.trigger}</DialogTrigger>
          )
        ) : !isControlled ? (
          <DialogTrigger asChild>
            <Button className="h-9 gap-1.5 font-medium shadow-sm">
              <Plus className="h-4 w-4" />
              New Task
            </Button>
          </DialogTrigger>
        ) : null}
        <DialogContent className="sm:max-w-lg max-h-auto my-5 border-0">
          <DialogTitle className="sr-only">Create Task</DialogTitle>
          <CreateTaskForm
            projectId={props.projectId}
            defaultStatus={props.defaultStatus}
            onClose={onClose}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default CreateTaskDialog;
