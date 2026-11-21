import { useState } from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  Check,
  ChevronDown,
  ChevronRight,
  Loader,
  RefreshCw,
  Trash2,
  UserPlus,
  Users,
} from "lucide-react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/resuable/confirm-dialog";
import MemberDetailDrawer from "./member-detail-drawer";

import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { getAvatarColor, getAvatarFallbackText } from "@/lib/helper";
import { useAuthContext } from "@/context/auth-provider";
import useWorkspaceId from "@/hooks/use-workspace-id";
import { useQueryClient } from "@tanstack/react-query";
import {
  useChangeMemberRoleMutation,
  useDeleteWorkspaceMemberMutation,
  useWorkspaceMembersQuery,
} from "@/features/member";
import { toast } from "@/hooks/use-toast";
import { Permissions, WorkspaceRoles } from "@/constant";

const ROLE_DESCRIPTIONS: Record<string, string> = {
  [WorkspaceRoles.ADMIN]:
    "Can view, create, edit tasks, projects, members, teams and manage settings.",
  [WorkspaceRoles.MANAGER]:
    "Can view, create, and edit tasks, teams, and view projects and members.",
  [WorkspaceRoles.EMPLOYEE]:
    "Can view tasks, projects, teams, members, and edit assigned tasks.",
  MEMBER: "Can view and edit only tasks created by or assigned to them.",
};

const ROLE_ORDER: Record<string, number> = {
  [WorkspaceRoles.ADMIN]: 1,
  [WorkspaceRoles.MANAGER]: 2,
  [WorkspaceRoles.EMPLOYEE]: 3,
};

const AllMembers = () => {
  const { user, hasPermission } = useAuthContext();
  const canChangeMemberRole = hasPermission(Permissions.CHANGE_MEMBER_ROLE);
  const canRemoveMember = hasPermission(Permissions.REMOVE_MEMBER);
  const canInviteMember = hasPermission(Permissions.INVITE_MEMBER);

  const queryClient = useQueryClient();
  const workspaceId = useWorkspaceId();

  const [openPopoverId, setOpenPopoverId] = useState<string | null>(null);
  const [updatingMemberId, setUpdatingMemberId] = useState<string | null>(null);
  const [memberToDelete, setMemberToDelete] = useState<{ id: string; name: string } | null>(null);
  const [selectedMemberId, setSelectedMemberId] = useState<string | null>(null);

  const { data, isPending, isError, error, refetch } = useWorkspaceMembersQuery(workspaceId);
  const members = data?.members || [];
  const roles = data?.roles || [];

  const { mutate: deleteMemberMutate, isPending: isDeletingMember } =
    useDeleteWorkspaceMemberMutation({
      onSuccess: () => {
        toast({
          title: "Success",
          description: "Member removed from workspace successfully",
          variant: "success",
        });
        setMemberToDelete(null);
      },
      onError: (error: any) => {
        toast({
          title: "Error",
          description:
            error?.response?.data?.message ||
            error.message ||
            "Failed to remove member",
          variant: "destructive",
        });
      },
    });

  const handleConfirmRemove = () => {
    if (!memberToDelete) return;
    deleteMemberMutate({
      workspaceId,
      memberId: memberToDelete.id,
    });
  };

  // Filter selectable roles according to the Workspace model
  const selectableRoles = roles
    ?.filter((role) => {
      if (role.name === WorkspaceRoles.OWNER || role.name === "OWNER") {
        return false;
      }
      return (
        role.name === WorkspaceRoles.ADMIN ||
        role.name === WorkspaceRoles.MANAGER ||
        role.name === WorkspaceRoles.EMPLOYEE ||
        (role.name === "MEMBER" &&
          !roles.some((r) => r.name === WorkspaceRoles.EMPLOYEE))
      );
    })
    .sort((a, b) => {
      const orderA = ROLE_ORDER[a.name] ?? 99;
      const orderB = ROLE_ORDER[b.name] ?? 99;
      return orderA - orderB;
    });

  const { mutate } = useChangeMemberRoleMutation();

  const handleSelect = (roleId: string, memberUserId: string) => {
    if (!roleId || !memberUserId) return;
    setOpenPopoverId(null);
    setUpdatingMemberId(memberUserId);

    const payload = {
      workspaceId,
      data: {
        roleId,
        memberId: memberUserId,
      },
    };

    mutate(payload, {
      onSuccess: () => {
        setUpdatingMemberId(null);
        queryClient.invalidateQueries({
          queryKey: ["members", workspaceId],
        });
        toast({
          title: "Success",
          description: "Member's role changed successfully",
          variant: "success",
        });
      },
      onError: (error: any) => {
        setUpdatingMemberId(null);
        toast({
          title: "Error",
          description:
            error?.response?.data?.message ||
            error.message ||
            "Failed to change member role",
          variant: "destructive",
        });
      },
    });
  };

  if (isPending) {
    return (
      <div className="flex flex-col items-center justify-center py-12">
        <Loader className="w-8 h-8 animate-spin text-muted-foreground" />
        <p className="text-xs text-muted-foreground mt-2">Loading workspace members...</p>
      </div>
    );
  }

  if (isError) {
    return (
      <div className="text-center py-10 px-4 rounded-xl border border-destructive/20 bg-destructive/5 space-y-3">
        <AlertCircle className="w-8 h-8 text-destructive mx-auto" />
        <h4 className="text-sm font-semibold text-foreground">Failed to load members</h4>
        <p className="text-xs text-muted-foreground max-w-md mx-auto">
          {(error as any)?.response?.data?.message || (error as any)?.message || "Could not retrieve workspace members. Please try again."}
        </p>
        <Button
          variant="outline"
          size="sm"
          onClick={() => refetch()}
          className="gap-1.5 text-xs h-8"
        >
          <RefreshCw className="w-3.5 h-3.5" />
          <span>Retry</span>
        </Button>
      </div>
    );
  }

  if (!members || members.length === 0) {
    return (
      <div className="text-center py-12 px-4 rounded-xl border border-dashed bg-muted/20 space-y-3">
        <Users className="w-10 h-10 text-muted-foreground/40 mx-auto" />
        <h4 className="text-sm font-semibold text-foreground">No Workspace Members</h4>
        <p className="text-xs text-muted-foreground max-w-sm mx-auto">
          There are no other members in this workspace yet. Invite teammates to collaborate.
        </p>
        {canInviteMember && (
          <Button asChild size="sm" className="gap-1.5 text-xs h-8">
            <Link to={`/workspace/${workspaceId}/send-invite`}>
              <UserPlus className="w-3.5 h-3.5" />
              <span>Invite Members</span>
            </Link>
          </Button>
        )}
      </div>
    );
  }

  return (
    <div className="grid gap-6 pt-2">
      {members?.map((member) => {
        const memberUserId =
          typeof member.userId === "object" && member.userId !== null
            ? member.userId._id
            : (member.userId || member._id);
        const name =
          (typeof member.userId === "object" && member.userId !== null
            ? member.userId.name
            : "") || "Unknown Member";
        const email =
          (typeof member.userId === "object" && member.userId !== null
            ? member.userId.email
            : "") || "";
        const profilePicture =
          typeof member.userId === "object" && member.userId !== null
            ? member.userId.profilePicture || ""
            : "";
        const initials = getAvatarFallbackText(name);
        const avatarColor = getAvatarColor(name);

        const currentRoleName =
          (typeof member.role === "object" && member.role !== null
            ? member.role.name
            : member.role)?.toUpperCase() || "EMPLOYEE";
        const isOwner =
          currentRoleName === "OWNER" ||
          currentRoleName === WorkspaceRoles.OWNER;
        const isSelf = memberUserId === user?._id;
        const canEditMember = canChangeMemberRole && !isSelf && !isOwner;
        const isMemberUpdating = updatingMemberId === memberUserId;

        return (
          <div
            key={member._id || memberUserId}
            className="flex items-center justify-between space-x-4 p-2.5 -mx-2.5 rounded-xl hover:bg-muted/50 transition-colors cursor-pointer group"
            onClick={() => setSelectedMemberId(member._id || memberUserId)}
          >
            <div className="flex items-center space-x-3.5 min-w-0 flex-1">
              <Avatar className="h-9 w-9 shrink-0 border">
                <AvatarImage
                  src={profilePicture}
                  alt={name}
                />
                <AvatarFallback className={avatarColor}>
                  {initials}
                </AvatarFallback>
              </Avatar>
              <div className="min-w-0 flex-1">
                <p className="text-sm font-medium leading-none group-hover:text-primary transition-colors truncate">
                  {name}
                </p>
                <p className="text-xs text-muted-foreground truncate mt-1">
                  {email}
                </p>
              </div>
            </div>

            <div
              className="flex items-center gap-2 shrink-0"
              onClick={(e) => e.stopPropagation()}
            >
              <Popover
                open={openPopoverId === member._id}
                onOpenChange={(open) =>
                  setOpenPopoverId(open ? member._id : null)
                }
              >
                <PopoverTrigger asChild>
                  <Button
                    variant="outline"
                    size="sm"
                    className="min-w-24 capitalize disabled:opacity-95 disabled:pointer-events-none"
                    disabled={isMemberUpdating || !canEditMember}
                  >
                    {isMemberUpdating ? (
                      <Loader className="w-4 h-4 animate-spin text-muted-foreground" />
                    ) : (
                      <>
                        {member.role?.name?.toLowerCase() || "employee"}
                        {canEditMember && (
                          <ChevronDown className="w-4 h-4 ml-1 text-muted-foreground" />
                        )}
                      </>
                    )}
                  </Button>
                </PopoverTrigger>

                {canEditMember && (
                  <PopoverContent className="p-0 w-72" align="end">
                    <Command>
                      <CommandInput
                        placeholder="Select new role..."
                        disabled={isMemberUpdating}
                        className="disabled:pointer-events-none"
                      />
                      <CommandList>
                        {isMemberUpdating ? (
                          <Loader className="w-8 h-8 animate-spin place-self-center flex my-4" />
                        ) : (
                          <>
                            <CommandEmpty>No roles found.</CommandEmpty>
                            <CommandGroup>
                              {selectableRoles?.map((role) => {
                                const isSelected =
                                  role._id === member.role?._id ||
                                  role.name?.toUpperCase() === currentRoleName;

                                return (
                                  <CommandItem
                                    key={role._id}
                                    disabled={isMemberUpdating}
                                    className="disabled:pointer-events-none gap-1 mb-1 flex items-start justify-between px-3 py-2 cursor-pointer"
                                    onSelect={() => {
                                      if (isSelected) {
                                        setOpenPopoverId(null);
                                        return;
                                      }
                                      handleSelect(role._id, memberUserId);
                                    }}
                                  >
                                    <div className="flex flex-col items-start pr-2">
                                      <p className="capitalize font-medium text-sm">
                                        {role.name?.toLowerCase()}
                                      </p>
                                      <p className="text-xs text-muted-foreground leading-snug">
                                        {ROLE_DESCRIPTIONS[role.name] ||
                                          "Workspace member role"}
                                      </p>
                                    </div>
                                    {isSelected && (
                                      <Check className="w-4 h-4 text-primary shrink-0 mt-0.5" />
                                    )}
                                  </CommandItem>
                                );
                              })}
                            </CommandGroup>
                          </>
                        )}
                      </CommandList>
                    </Command>
                  </PopoverContent>
                )}
              </Popover>

              {canRemoveMember && !isSelf && !isOwner && (
                <Button
                  variant="ghost"
                  size="sm"
                  className="text-destructive hover:bg-destructive/10 hover:text-destructive h-8 w-8 p-0"
                  title="Remove member"
                  onClick={() =>
                    setMemberToDelete({
                      id: member._id || memberUserId,
                      name,
                    })
                  }
                >
                  <Trash2 className="h-4 w-4" />
                  <span className="sr-only">Remove member</span>
                </Button>
              )}

              <Button
                variant="ghost"
                size="sm"
                className="h-8 w-8 p-0 text-muted-foreground/60 hover:text-foreground"
                title="View details"
                onClick={(e) => {
                  e.stopPropagation();
                  setSelectedMemberId(member._id || memberUserId);
                }}
              >
                <ChevronRight className="h-4 w-4" />
                <span className="sr-only">View member details</span>
              </Button>
            </div>
          </div>
        );
      })}

      <MemberDetailDrawer
        workspaceId={workspaceId}
        memberId={selectedMemberId}
        open={Boolean(selectedMemberId)}
        onOpenChange={(open) => {
          if (!open) setSelectedMemberId(null);
        }}
      />

      <ConfirmDialog
        isOpen={Boolean(memberToDelete)}
        isLoading={isDeletingMember}
        onClose={() => setMemberToDelete(null)}
        onConfirm={handleConfirmRemove}
        title={`Remove ${memberToDelete?.name} from Workspace`}
        description="Are you sure you want to remove this member? They will lose access to all projects, teams, and tasks in this workspace."
        confirmText="Remove"
        cancelText="Cancel"
      />
    </div>
  );
};

export default AllMembers;
