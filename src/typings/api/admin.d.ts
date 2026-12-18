declare namespace Api {
  namespace Admin {
    interface DashboardSummary {
      total_users: number;
      new_users_today: number;
      active_memberships: number;
      pending_orders: number;
      paid_revenue_cents: number;
      characters_granted: number;
      characters_consumed: number;
      characters_remaining: number;
      literature_parse_characters: number;
    }

    interface MembershipPlan {
      code: string;
      name: string;
      description: string;
      monthly_purchase_url: string;
      yearly_purchase_url: string;
      monthly_price_cents: number;
      yearly_price_cents: number;
      monthly_chars: number;
      yearly_chars: number;
      generation_concurrency: number;
      generation_starts_per_minute: number;
      generation_priority: number;
      max_collaborators: number;
      storage_quota_bytes: number;
      max_file_versions: number;
      max_upload_file_bytes: number;
      features: string[];
      badge: string;
      is_recommended: boolean;
      status: number;
      updated_at: string;
    }

    type UpdateMembershipPlanParams = Omit<MembershipPlan, 'code' | 'updated_at'>;

    interface FuelPack {
      code: string;
      name: string;
      description: string;
      characters: number;
      purchase_url: string;
      price_cents: number;
      validity_days: number;
      badge: string;
      status: number;
      updated_at: string;
    }

    type UpdateFuelPackParams = Omit<FuelPack, 'code' | 'updated_at'>;

    interface OrderItem {
      redemption_id: number;
      redeemed_at: string;
      user_id: number;
      external_user_id: string;
      order_no: string;
      username: string;
      nickname: string;
      product_type: string;
      product_code: string;
      product_name: string;
      billing_cycle: string;
      characters: number;
      amount_cents: number;
      status: string;
      payment_method: string;
      paid_at: string;
      created_at: string;
    }

    interface OrderListParams {
      page: number;
      page_size: number;
      status?: string;
      product_type?: string;
      keyword?: string;
    }

    interface OrderList {
      total: number;
      items: OrderItem[];
    }

    interface RedemptionCode {
      code: string;
      description: string;
      characters: number;
      plan_code: string;
      billing_cycle: string;
      validity_days: number;
      max_redemptions: number;
      redeemed_count: number;
      status: number;
      expires_at: string;
      created_at: string;
    }
    interface RedemptionCodeListParams {
      page: number;
      page_size: number;
    }
    interface RedemptionCodeList {
      total: number;
      items: RedemptionCode[];
    }
    interface RedemptionCodeParams {
      code?: string;
      description?: string;
      characters: number;
      plan_code?: string;
      billing_cycle?: string;
      validity_days: number;
      max_redemptions: number;
      expires_at?: string;
    }

    interface QuotaUserItem {
      id: number;
      user_id: string;
      username: string;
      nickname: string;
      plan_code: string;
      plan_name: string;
      membership_status: string;
      membership_expires_at: string;
      balance: number;
      membership_remaining: number;
      fuel_pack_remaining: number;
      total_consumed: number;
      literature_parse_characters: number;
      coding_initialized: boolean;
      coding_balance: number;
      coding_plan_name: string;
      coding_status: string;
      status: number;
      created_at: string;
    }

    interface QuotaUserListParams {
      page: number;
      page_size: number;
      keyword?: string;
      plan_code?: string;
      status?: number;
    }

    interface QuotaUserList {
      total: number;
      items: QuotaUserItem[];
    }
    interface AdjustQuotaParams {
      change_chars: number;
      reason: string;
    }

    interface CreateUserParams {
      username: string;
      password: string;
      nickname: string;
      email: string;
      phone: string;
      status: number;
      initial_characters: number;
      reason: string;
    }

    interface CreateUserResult {
      id: number;
      user_id: string;
      username: string;
      balance: number;
    }

    interface UserListParams {
      page: number;
      page_size: number;
      keyword?: string;
      status: number;
      plan_code?: string;
    }

    interface UserListItem {
      id: number;
      user_id: string;
      username: string;
      nickname: string;
      email: string;
      phone: string;
      status: number;
      plan_code: string;
      plan_name: string;
      balance: number;
      coding_initialized: boolean;
      coding_balance: number;
      coding_plan_name: string;
      coding_status: string;
      file_count: number;
      storage_used: number;
      knowledge_count: number;
      team_count: number;
      last_activity_at: string;
      created_at: string;
    }

    interface UserList {
      total: number;
      items: UserListItem[];
    }

    interface UserActivity {
      action: string;
      resource_type: string;
      resource_id: string;
      ip_address: string;
      created_at: string;
    }

    interface UserDetail {
      user: UserListItem;
      membership_status: string;
      membership_expires_at: string;
      membership_remaining: number;
      fuel_pack_remaining: number;
      total_granted: number;
      total_consumed: number;
      storage_quota: number;
      knowledge_quota: number;
      literature_count: number;
      generation_job_count: number;
      coding_total_granted: number;
      coding_total_consumed: number;
      coding_lock_reason: string;
      recent_activities: UserActivity[];
    }

    interface UpdateUserStatusParams {
      status: number;
      reason: string;
    }

    interface UpdateUserStatusResult {
      status: number;
      updated_at: string;
    }

    interface GrantUserMembershipParams {
      plan_code: string;
      billing_cycle: 'monthly' | 'yearly';
      reason: string;
    }

    interface GrantUserMembershipResult {
      order_no: string;
      plan_code: string;
      plan_name: string;
      billing_cycle: 'monthly' | 'yearly';
      characters: number;
      expires_at: string;
    }

    interface AuditLogListParams {
      page: number;
      page_size: number;
      admin_user_id?: number;
      action?: string;
      resource_type?: string;
      keyword?: string;
      start_time?: string;
      end_time?: string;
    }

    interface AuditLogItem {
      id: number;
      admin_user_id: number;
      username: string;
      nickname: string;
      role_code: string;
      action: string;
      resource_type: string;
      resource_id: string;
      details: string;
      ip_address: string;
      user_agent: string;
      created_at: string;
    }

    interface AuditLogList {
      total: number;
      items: AuditLogItem[];
    }

    interface AuditRetentionPartition {
      partition_name: string;
      range_start: string;
      range_end: string;
      status: 'hot' | 'archiving' | 'archived' | 'error';
      row_count: number;
      object_key: string;
      checksum_sha256: string;
      archived_at: string;
      last_error: string;
    }

    interface AuditRetentionRunItem {
      id: number;
      triggered_by: number;
      dry_run: boolean;
      status: 'running' | 'completed' | 'failed';
      cutoff_at: string;
      candidate_partitions: number;
      archived_partitions: number;
      archived_rows: number;
      error_message: string;
      started_at: string;
      finished_at: string;
    }

    interface AuditRetentionStatus {
      archive_enabled: boolean;
      hot_retention_days: number;
      max_partitions_per_run: number;
      total_rows: number;
      total_bytes: number;
      hot_partitions: number;
      archivable_partitions: number;
      archived_partitions: number;
      partitions: AuditRetentionPartition[];
      recent_runs: AuditRetentionRunItem[];
    }

    interface AuditRetentionArchivedPartition {
      partition_name: string;
      object_key: string;
      checksum_sha256: string;
      row_count: number;
      error: string;
    }

    interface AuditRetentionRunResult {
      run_id: number;
      dry_run: boolean;
      status: 'running' | 'completed' | 'failed';
      cutoff_at: string;
      candidate_partitions: number;
      archived_partitions: number;
      archived_rows: number;
      items: AuditRetentionArchivedPartition[];
      error_message: string;
    }

    interface AdminManagerListParams {
      page: number;
      page_size: number;
      keyword?: string;
      role_code?: string;
      status: number;
    }

    interface AdminManagerItem {
      user_id: number;
      external_id: string;
      username: string;
      nickname: string;
      email: string;
      phone: string;
      role_code: string;
      status: number;
      token_version: number;
      last_login_at: string;
      created_at: string;
    }

    interface AdminManagerList {
      total: number;
      items: AdminManagerItem[];
    }
    interface CreateAdminManagerParams {
      user_id: number;
      role_code: string;
      reason: string;
    }
    interface UpdateAdminManagerParams {
      role_code: string;
      status: number;
      reason: string;
    }

    interface OrderDetail {
      order: OrderItem;
      user_id: number;
      external_user_id: string;
      payment_no: string;
      payment_url: string;
      expires_at: string;
      updated_at: string;
      grant_remaining: number;
      grant_expires_at: string;
    }

    interface CharacterGrantItem {
      id: number;
      source_type: string;
      source_id: string;
      granted_chars: number;
      remaining_chars: number;
      expires_at: string;
      created_at: string;
    }

    interface CharacterAccountDetail {
      account: QuotaUserItem;
      total_granted: number;
      coding_total_granted: number;
      coding_total_consumed: number;
      coding_lock_reason: string;
    }

    interface CodingAccountSnapshot {
      user_id: number;
      external_user_id: string;
      username: string;
      nickname: string;
      initialized: boolean;
      plan_name: string;
      balance: number;
      total_granted: number;
      total_consumed: number;
      status: string;
      lock_reason: string;
      default_trial_credits: number;
      created_at: string;
      updated_at: string;
    }

    interface AdjustCodingQuotaParams {
      change_credits: number;
      plan_name?: string;
      reason: string;
    }

    interface AdjustCodingQuotaResult {
      initialized: boolean;
      plan_name: string;
      balance: number;
      total_granted: number;
      total_consumed: number;
      status: string;
      lock_reason: string;
      updated_at: string;
    }

    interface UpdateCodingAccountStatusParams {
      status: 'active' | 'locked';
      reason: string;
    }

    interface CodingLedgerItem {
      id: number;
      action: string;
      change_credits: number;
      balance_after: number;
      model: string;
      prompt_tokens: number;
      completion_tokens: number;
      total_tokens: number;
      request_id: string;
      description: string;
      created_at: string;
    }

    interface CodingLedger {
      total: number;
      items: CodingLedgerItem[];
    }

    interface LiteratureParseUsageItem {
      id: number;
      reference_id: number;
      title: string;
      service_code: string;
      model: string;
      input_characters: number;
      output_characters: number;
      total_characters: number;
      created_at: string;
    }

    interface CharacterLedgerItem {
      id: number;
      action: string;
      change_chars: number;
      balance_after: number;
      biz_type: string;
      biz_id: string;
      description: string;
      created_at: string;
    }

    interface CharacterLedger {
      total: number;
      items: CharacterLedgerItem[];
    }
    interface CharacterGrants {
      total: number;
      items: CharacterGrantItem[];
    }
    interface LiteratureParseUsage {
      total: number;
      items: LiteratureParseUsageItem[];
    }

    interface ResourceListParams {
      page: number;
      page_size: number;
      keyword?: string;
      status?: string;
      engine?: string;
      graph_type?: string;
    }

    interface GenerationCostUsage {
      cost_input_characters: number;
      cost_output_characters: number;
      cost_total_characters: number;
      cost_input_tokens: number;
      cost_output_tokens: number;
      model_call_count: number;
      incomplete_model_calls: number;
    }
    interface GenerationModelUsageItem {
      request_id: string;
      service_code: string;
      model: string;
      provider: string;
      call_kind: 'text' | 'image';
      status: 'running' | 'success' | 'failed' | 'canceled';
      input_characters: number;
      output_characters: number;
      total_characters: number;
      input_tokens: number;
      output_tokens: number;
      tokens_reported: boolean;
      character_basis: 'model_messages' | 'provider_payload' | 'image_prompt';
      started_at: string;
      updated_at: string;
    }

    interface GenerationJobRunItem extends GenerationCostUsage {
      model_usage: GenerationModelUsageItem[];
      attempt_no: number;
      run_id: string;
      workflow_id: string;
      execution_engine: 'mastra' | 'python_legacy';
      trigger_type: 'initial' | 'admin_rerun' | 'system_rerun' | 'admin_continue';
      continue_from_run_id: string;
      status: string;
      dispatch_attempts: number;
      last_error: string;
      started_at: string;
      completed_at: string;
      created_at: string;
      updated_at: string;
    }

    interface GenerationSemanticTraceOutlineItem {
      slug: string;
      title: string;
      applies_when?: string;
    }

    interface GenerationSemanticTraceSectionItem {
      section_id: string;
      section_number?: string;
      section_title: string;
      stage: string;
      section_role?: string;
      evidence_regime?: string;
      selected_slug: string;
      asset_title?: string;
      asset_type?: string;
      selection_reason?: string;
      candidate_count?: number;
      imitation_guard_passed?: boolean;
      repaired?: boolean;
      repair_attempts?: number;
      updated_at?: string;
    }

    interface GenerationSemanticTrace {
      title?: string;
      major?: string;
      discipline_code?: string;
      academic_level?: string;
      doc_type?: string;
      data_mode?: string;
      skill_version?: string;
      legacy_fallback?: boolean;
      outline_archetypes: GenerationSemanticTraceOutlineItem[];
      used_asset_slugs: string[];
      sections: GenerationSemanticTraceSectionItem[];
      updated_at: string;
    }

    interface GenerationJobItem extends GenerationCostUsage {
      file_id: string;
      file_name: string;
      file_type: string;
      job_id: string;
      user_id: number;
      username: string;
      nickname: string;
      graph_type: string;
      status: string;
      execution_engine: 'mastra' | 'python_legacy';
      workflow_id: string;
      external_run_id: string;
      retry_count: number;
      rerun_count: number;
      consumed_characters: number;
      last_error: string;
      payload: string;
      started_at: string;
      completed_at: string;
      created_at: string;
      updated_at: string;
      runs: GenerationJobRunItem[];
      semantic_trace?: GenerationSemanticTrace;
    }
    interface GenerationJobList {
      total: number;
      items: GenerationJobItem[];
    }
    interface TranslationJobItem {
      id: string;
      user_id: number;
      username: string;
      nickname: string;
      file_name: string;
      source_lang: string;
      target_lang: string;
      mode: string;
      engine: string;
      translate_images: boolean;
      domain: string;
      status: string;
      error_message: string;
      queued_at: string;
      started_at: string;
      completed_at: string;
      created_at: string;
      updated_at: string;
    }
    interface TranslationJobList {
      total: number;
      items: TranslationJobItem[];
    }
    interface GenerationJobRetryResult {
      execution_engine: 'mastra' | 'python_legacy';
      workflow_id: string;
      external_run_id: string;
      status: string;
      retry_count: number;
      rerun_count: number;
    }

    interface FileItem {
      id: number;
      file_id: string;
      file_name: string;
      file_size: number;
      file_type: string;
      path: string;
      status: number;
      user_id: number;
      username: string;
      nickname: string;
      version_count: number;
      share_count: number;
      created_at: string;
      updated_at: string;
    }
    interface FileList {
      total: number;
      items: FileItem[];
    }

    interface KnowledgeItem {
      id: number;
      knowledge_id: string;
      title: string;
      content: string;
      user_id: number;
      username: string;
      nickname: string;
      status: number;
      chunk_count: number;
      created_at: string;
      updated_at: string;
    }
    interface KnowledgeList {
      total: number;
      items: KnowledgeItem[];
    }

    interface LiteratureItem {
      id: number;
      literature_id: number;
      user_id: number;
      user_public_id: string;
      username: string;
      nickname: string;
      title: string;
      authors: string;
      journal: string;
      year: number;
      doi: string;
      type: string;
      abstract: string;
      notes: string;
      tags: string;
      starred: boolean;
      pdf_file_id: string;
      file_name: string;
      file_size: number;
      file_status: number;
      parse_status: string;
      parsed: boolean;
      metadata_status: string;
      knowledge_status: string;
      parse_error: string;
      metadata_error: string;
      knowledge_error: string;
      page_count: number;
      chunk_count: number;
      parse_updated_at: string;
      user_count: number;
      document_count: number;
      created_at: string;
      updated_at: string;
    }
    interface LiteratureList {
      total: number;
      items: LiteratureItem[];
    }
    interface LiteratureListParams {
      page: number;
      page_size: number;
      keyword?: string;
      status?: string;
      parse_status?: string;
      user?: string;
    }

    interface TeamItem {
      id: number;
      team_id: string;
      team_name: string;
      description: string;
      owner_id: number;
      owner_name: string;
      status: number;
      member_count: number;
      file_count: number;
      created_at: string;
      updated_at: string;
    }
    interface TeamList {
      total: number;
      items: TeamItem[];
    }

    interface RefundListParams {
      page: number;
      page_size: number;
      keyword?: string;
      status?: string;
    }
    interface RefundItem {
      id: number;
      refund_no: string;
      order_no: string;
      user_id: number;
      username: string;
      nickname: string;
      product_name: string;
      amount_cents: number;
      characters_to_revoke: number;
      grant_remaining: number;
      status: string;
      reason: string;
      review_note: string;
      provider_refund_no: string;
      requested_by: string;
      reviewed_by: string;
      requested_at: string;
      reviewed_at: string;
    }
    interface RefundList {
      total: number;
      items: RefundItem[];
    }
    interface ReviewRefundParams {
      decision: 'approved' | 'rejected';
      review_note: string;
      provider_refund_no: string;
    }

    interface TicketListParams {
      page: number;
      page_size: number;
      keyword?: string;
      status?: string;
      category?: string;
      priority?: string;
      assigned_admin_id?: number;
    }
    interface TicketItem {
      id: number;
      ticket_no: string;
      user_id: number;
      username: string;
      nickname: string;
      category: string;
      priority: string;
      status: string;
      subject: string;
      content: string;
      contact: string;
      attachment_urls: string[];
      assigned_admin_id: number;
      assigned_admin_name: string;
      created_at: string;
      updated_at: string;
      resolved_at: string;
    }
    interface TicketRecordItem {
      id: number;
      admin_user_id: number;
      admin_name: string;
      action: string;
      content: string;
      from_status: string;
      to_status: string;
      created_at: string;
    }
    interface TicketList {
      total: number;
      items: TicketItem[];
    }
    interface TicketDetail {
      ticket: TicketItem;
      records: TicketRecordItem[];
    }
    interface CreateTicketParams {
      user_id: number;
      category: string;
      priority: string;
      subject: string;
      content: string;
      contact: string;
      attachment_urls: string[];
    }
    interface UpdateTicketParams {
      status: string;
      priority: string;
      assigned_admin_id: number;
      note: string;
    }

    interface AnnouncementListParams {
      page: number;
      page_size: number;
      keyword?: string;
      status?: string;
      audience?: string;
    }
    interface AnnouncementItem {
      id: number;
      announcement_no: string;
      title: string;
      summary: string;
      content: string;
      audience: string;
      status: string;
      created_by: string;
      updated_by: string;
      published_at: string;
      withdrawn_at: string;
      created_at: string;
      updated_at: string;
    }
    interface AnnouncementList {
      total: number;
      items: AnnouncementItem[];
    }
    interface AnnouncementWriteParams {
      title: string;
      summary: string;
      content: string;
      audience: string;
    }

    interface ReportParams {
      start_date?: string;
      end_date?: string;
    }
    interface ReportSummary {
      new_users: number;
      paid_orders: number;
      revenue_cents: number;
      refunded_orders: number;
      refunded_amount_cents: number;
      characters_granted: number;
      characters_consumed: number;
      literature_parse_characters: number;
      generation_jobs: number;
      failed_generation_jobs: number;
    }
    interface DailyMetricItem {
      date: string;
      new_users: number;
      revenue_cents: number;
      refunded_amount_cents: number;
      characters_granted: number;
      characters_consumed: number;
      literature_parse_characters: number;
      generation_jobs: number;
      failed_generation_jobs: number;
    }
    interface ReportTrend {
      summary: ReportSummary;
      items: DailyMetricItem[];
    }

    interface SystemConfigItem {
      config_key: string;
      config_group: string;
      name: string;
      value: string;
      value_type: string;
      is_public: boolean;
      description: string;
      version: number;
      updated_by: string;
      updated_at: string;
      preview_url?: string;
    }
    interface SystemConfigList {
      items: SystemConfigItem[];
    }
    interface ServiceStatusItem {
      name: string;
      kind: string;
      target: string;
      status: string;
      latency_ms: number;
      message: string;
      checked_at: string;
    }
    interface ServiceStatus {
      overall: string;
      items: ServiceStatusItem[];
    }
  }
}
