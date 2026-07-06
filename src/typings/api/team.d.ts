declare namespace Api {
  namespace Team {
    interface TeamInfo {
      team_id: string;
      team_name: string;
      description: string;
      owner_id: number;
      member_count: number;
      create_time: string;
    }

    interface TeamMember {
      user_id: number;
      username: string;
      nickname: string;
      role: 'owner' | 'admin' | 'member';
      avatar: string;
      status: number;
      join_time: string;
    }

    interface CreateTeamParams {
      team_name: string;
      description?: string;
    }

    interface InviteMemberParams {
      team_id: string;
      username: string;
      role?: string;
    }
  }
}
