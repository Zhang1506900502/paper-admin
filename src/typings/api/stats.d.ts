declare namespace Api {
  namespace Stats {
    interface UserStats {
      starred_count: number;
      shared_count: number;
      my_files_count: number;
      team_files_count: number;
      trash_count: number;
      recent_count: number;
      tags_count: number;
      knowledge_count: number;
      used_storage: number;
      total_storage: number;
      usage_percent: number;
    }
  }
}
