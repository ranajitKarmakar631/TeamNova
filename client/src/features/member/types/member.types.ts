export type RoleType = {
  _id: string;
  name: string;
};

export type ChangeWorkspaceMemberRoleType = {
  workspaceId: string;
  data: {
    roleId: string;
    memberId: string;
  };
};

export type AllMembersInWorkspaceResponseType = {
  message: string;
  members: {
    _id: string;
    userId: {
      _id: string;
      name: string;
      email: string;
      profilePicture: string | null;
    };
    workspaceId: string;
    role: {
      _id: string;
      name: string;
    };
    joinedAt: string;
    createdAt: string;
  }[];
  roles: RoleType[];
};

export type MemberProjectItem = {
  _id: string;
  name: string;
  emoji?: string;
  description?: string | null;
  role?: string;
  team?: { _id: string; name: string } | null;
  createdAt?: string;
};

export type MemberTeamItem = {
  _id: string;
  name: string;
  slug?: string;
  description?: string | null;
  status: string;
  role?: string;
  project?: {
    _id: string;
    name: string;
    emoji?: string;
  } | null;
  createdAt?: string;
};

export type MemberCompletedTaskItem = {
  _id: string;
  taskCode: string;
  title: string;
  description?: string | null;
  priority: string;
  status: string;
  dueDate?: string | null;
  project?: {
    _id: string;
    name: string;
    emoji?: string;
  } | null;
  team?: {
    _id: string;
    name: string;
  } | null;
  createdAt?: string;
  updatedAt?: string;
};

export type MemberDetailsResponseType = {
  message: string;
  member: {
    _id: string;
    user: {
      _id: string;
      name: string;
      email: string;
      profilePicture: string | null;
    };
    role: {
      _id: string;
      name: string;
    };
    joinedAt: string;
    createdAt?: string;
  };
  workspace: {
    _id: string;
    name: string;
    description?: string | null;
    owner?: {
      _id: string;
      name: string;
      email: string;
      profilePicture: string | null;
    } | null;
    createdAt?: string;
  };
  projects: {
    count: number;
    items: MemberProjectItem[];
  };
  teams: {
    count: number;
    items: MemberTeamItem[];
  };
  tasks: {
    completedCount: number;
    totalCount: number;
    inProgressCount: number;
    todoCount: number;
    completionRate: number;
    completedTasks: MemberCompletedTaskItem[];
  };
};

