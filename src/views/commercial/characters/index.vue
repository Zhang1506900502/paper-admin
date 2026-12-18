<script setup lang="ts">
// Route domain: commercial.
import { computed, h, reactive, ref, watch } from 'vue';
import type { DataTableColumns, FormInst } from 'naive-ui';
import { NButton, NSpace, NTag } from 'naive-ui';
import CodingQuotaModal from '@/components/coding/CodingQuotaModal.vue';
import type { CodingTargetUser } from '@/components/coding/CodingQuotaModal.vue';
import {
  fetchAdjustCharacterAccount,
  fetchCharacterAccountDetail,
  fetchCharacterAccounts,
  fetchCharacterGrants,
  fetchCharacterLedger,
  fetchCodingLedger,
  fetchLiteratureParseUsage,
  fetchMembershipPlans
} from '@/service/api';
import { useAuthStore } from '@/store/modules/auth';
defineOptions({ name: 'Characters' });
const authStore = useAuthStore();
const loading = ref(false),
  detailLoading = ref(false),
  saving = ref(false);
const items = ref<Api.Admin.QuotaUserItem[]>([]),
  total = ref(0),
  plans = ref<Api.Admin.MembershipPlan[]>([]);
const detail = ref<Api.Admin.CharacterAccountDetail | null>(null);
const detailVisible = ref(false),
  adjustVisible = ref(false),
  codingAdjustVisible = ref(false),
  codingTarget = ref<CodingTargetUser | null>(null),
  target = ref<Api.Admin.QuotaUserItem | null>(null),
  formRef = ref<FormInst | null>(null);
const filters = reactive({ page: 1, page_size: 20, keyword: '', plan_code: '', status: 0 });
const form = reactive({ change_chars: 0, reason: '' });
const number = (v: number) => new Intl.NumberFormat('zh-CN').format(v || 0);
const date = (v: string) => (v ? new Date(v).toLocaleString('zh-CN') : '-');
const canAdjust = () => authStore.userInfo.buttons.includes('quota:adjust');
const bizLabel: Record<string, string> = {
  activity: '活动奖励',
  generation: '内容生成',
  text_enhance: '文本处理',
  ai_chat: 'AI 对话',
  admin_adjust: '后台调整',
  refund: '退款',
  quota: '字符额度'
};
async function load() {
  loading.value = true;
  const { data } = await fetchCharacterAccounts({
    ...filters,
    keyword: filters.keyword.trim() || undefined,
    plan_code: filters.plan_code || undefined,
    status: filters.status || undefined
  });
  if (data) {
    items.value = data.items;
    total.value = data.total;
  }
  loading.value = false;
}
async function loadPlans() {
  const { data } = await fetchMembershipPlans();
  if (data) plans.value = data;
}
type DetailTab = 'grants' | 'ledger' | 'parse' | 'coding';
interface DetailListState<T> {
  items: T[];
  total: number;
  page: number;
  page_size: number;
  loading: boolean;
  loaded: boolean;
  failed: boolean;
  requestId: number;
}
function createListState<T>(): DetailListState<T> {
  return { items: [], total: 0, page: 1, page_size: 20, loading: false, loaded: false, failed: false, requestId: 0 };
}
const detailTab = ref<DetailTab>('grants');
const detailUserId = ref<number | null>(null);
const grants = reactive(createListState<Api.Admin.CharacterGrantItem>());
const ledger = reactive(createListState<Api.Admin.CharacterLedgerItem>());
const parseUsage = reactive(createListState<Api.Admin.LiteratureParseUsageItem>());
const codingLedger = reactive(createListState<Api.Admin.CodingLedgerItem>());
const detailLists = { grants, ledger, parse: parseUsage, coding: codingLedger };
const activeList = computed(() => detailLists[detailTab.value]);
let detailSession = 0;

watch(
  detailVisible,
  visible => {
    if (!visible) {
      detailSession += 1;
      detailUserId.value = null;
    }
  },
  { flush: 'sync' }
);

async function loadDetailList<T>(
  state: DetailListState<T>,
  fetchPage: (
    userId: number,
    params: { page: number; page_size: number }
  ) => Promise<{ data: { items: T[]; total: number } | null }>
) {
  const userId = detailUserId.value;
  if (userId === null || !detailVisible.value) return;
  const session = detailSession;
  const requestId = ++state.requestId;
  state.loading = true;
  state.loaded = false;
  state.failed = false;
  state.items = [];
  const isCurrent = () => session === detailSession && requestId === state.requestId && detailVisible.value;
  try {
    const { data } = await fetchPage(userId, { page: state.page, page_size: state.page_size });
    if (!isCurrent()) return;
    if (data) {
      state.items = data.items;
      state.total = data.total;
      state.loaded = true;
    } else {
      state.failed = true;
    }
  } catch {
    if (isCurrent()) state.failed = true;
  } finally {
    if (isCurrent()) state.loading = false;
  }
}

function loadDetailTab(tab: DetailTab) {
  if (tab === 'grants') return loadDetailList(grants, fetchCharacterGrants);
  if (tab === 'ledger') return loadDetailList(ledger, fetchCharacterLedger);
  if (tab === 'coding') return loadDetailList(codingLedger, fetchCodingLedger);
  return loadDetailList(parseUsage, fetchLiteratureParseUsage);
}
function switchDetailTab(tab: string | number) {
  if (tab !== 'grants' && tab !== 'ledger' && tab !== 'parse' && tab !== 'coding') return;
  detailTab.value = tab;
  if (!detailLists[tab].loaded && !detailLists[tab].loading) void loadDetailTab(tab);
}
function changeDetailPage(page: number) {
  activeList.value.page = page;
  void loadDetailTab(detailTab.value);
}
function changeDetailPageSize(pageSize: number) {
  activeList.value.page_size = pageSize;
  activeList.value.page = 1;
  void loadDetailTab(detailTab.value);
}
async function openDetail(row: Api.Admin.QuotaUserItem) {
  const session = ++detailSession;
  detail.value = null;
  detailUserId.value = row.id;
  detailTab.value = 'grants';
  for (const state of Object.values(detailLists)) {
    Object.assign(state, createListState(), { requestId: state.requestId + 1 });
  }
  detailVisible.value = true;
  detailLoading.value = true;
  const grantsRequest = loadDetailTab('grants');
  try {
    const { data } = await fetchCharacterAccountDetail(row.id);
    if (session === detailSession && detailVisible.value) detail.value = data;
  } catch {
    if (session === detailSession && detailVisible.value) detail.value = null;
  } finally {
    if (session === detailSession && detailVisible.value) detailLoading.value = false;
  }
  await grantsRequest;
}
function openAdjust(row: Api.Admin.QuotaUserItem) {
  target.value = row;
  form.change_chars = 0;
  form.reason = '';
  adjustVisible.value = true;
}
function openCodingAdjust(row: { id: number; user_id: string; username: string; nickname?: string }) {
  codingTarget.value = {
    id: row.id,
    user_id: row.user_id,
    username: row.username,
    nickname: row.nickname
  };
  codingAdjustVisible.value = true;
}
async function handleCodingUpdated() {
  await load();
  if (detailVisible.value && detailUserId.value !== null && detailUserId.value === codingTarget.value?.id) {
    const { data } = await fetchCharacterAccountDetail(detailUserId.value);
    if (data) detail.value = data;
    if (detailTab.value === 'coding' || codingLedger.loaded) {
      await loadDetailTab('coding');
    }
  }
}
async function adjust() {
  await formRef.value?.validate();
  if (!target.value) return;
  saving.value = true;
  const { error } = await fetchAdjustCharacterAccount(target.value.id, {
    change_chars: Number(form.change_chars),
    reason: form.reason.trim()
  });
  saving.value = false;
  if (!error) {
    window.$message?.success('字符资产已调整');
    adjustVisible.value = false;
    await load();
  }
}
const columns: DataTableColumns<Api.Admin.QuotaUserItem> = [
  {
    title: '用户',
    key: 'username',
    render: r =>
      h('div', { class: 'stack-cell' }, [
        h('strong', r.nickname || r.username),
        h('span', `${r.username} · ${r.user_id}`)
      ])
  },
  {
    title: '会员',
    key: 'plan_name',
    width: 110,
    render: r => h(NTag, { size: 'small', bordered: false }, { default: () => r.plan_name })
  },
  { title: '可用字符', key: 'balance', width: 130, render: r => h('strong', number(r.balance)) },
  {
    title: 'Coding 额度',
    key: 'coding_balance',
    width: 160,
    render: r => {
      if (!r.coding_initialized) {
        return h(NTag, { size: 'small', bordered: false, type: 'default' }, { default: () => '未开通' });
      }
      return h('div', { class: 'stack-cell' }, [
        h(
          NSpace,
          { size: 6, align: 'center' },
          {
            default: () => [
              h('strong', number(r.coding_balance)),
              r.coding_status === 'locked'
                ? h(NTag, { size: 'tiny', bordered: false, type: 'error' }, { default: () => '已锁定' })
                : null
            ]
          }
        ),
        h('span', r.coding_plan_name || 'LogicPaw Coding')
      ]);
    }
  },
  { title: '会员额度', key: 'membership_remaining', width: 120, render: r => number(r.membership_remaining) },
  { title: '加油包', key: 'fuel_pack_remaining', width: 120, render: r => number(r.fuel_pack_remaining) },
  { title: '生成消耗', key: 'total_consumed', width: 120, render: r => number(r.total_consumed) },
  {
    title: '文献解析',
    key: 'literature_parse_characters',
    width: 120,
    render: r => number(r.literature_parse_characters)
  },
  { title: '注册时间', key: 'created_at', width: 170, render: r => date(r.created_at) },
  {
    title: '操作',
    key: 'actions',
    width: 260,
    fixed: 'right',
    render: r =>
      h(
        NSpace,
        { size: 8 },
        {
          default: () => [
            h(NButton, { size: 'small', onClick: () => openDetail(r) }, { default: () => '资产详情' }),
            h(
              NButton,
              { size: 'small', type: 'primary', secondary: true, disabled: !canAdjust(), onClick: () => openAdjust(r) },
              { default: () => '调字符' }
            ),
            h(
              NButton,
              {
                size: 'small',
                type: 'info',
                secondary: true,
                disabled: !canAdjust(),
                onClick: () => openCodingAdjust(r)
              },
              { default: () => '调 Coding' }
            )
          ]
        }
      )
  }
];
const grantColumns: DataTableColumns<Api.Admin.CharacterGrantItem> = [
  { title: '来源', key: 'source_type', render: r => (r.source_type === 'promotion' ? '活动奖励' : r.source_type) },
  { title: '来源 ID', key: 'source_id', ellipsis: { tooltip: true } },
  { title: '发放', key: 'granted_chars', render: r => number(r.granted_chars) },
  { title: '剩余', key: 'remaining_chars', render: r => number(r.remaining_chars) },
  { title: '到期', key: 'expires_at', render: r => date(r.expires_at) }
];
const ledgerColumns: DataTableColumns<Api.Admin.CharacterLedgerItem> = [
  { title: '时间', key: 'created_at', width: 170, render: r => date(r.created_at) },
  { title: '业务', key: 'biz_type', width: 100, render: r => bizLabel[r.biz_type] || r.biz_type || '-' },
  {
    title: '变动',
    key: 'change_chars',
    width: 100,
    render: r => `${r.change_chars > 0 ? '+' : ''}${number(r.change_chars)}`
  },
  { title: '余额', key: 'balance_after', width: 100, render: r => number(r.balance_after) },
  { title: '业务 ID', key: 'biz_id', width: 150, ellipsis: { tooltip: true } },
  { title: '说明', key: 'description', minWidth: 170, ellipsis: { tooltip: true } }
];
const parseServices: Record<string, string> = {
  'literature-metadata': '题录补全',
  'literature-ingest-analysis': '知识分析',
  'literature-ingest-pages': '知识页整理'
};
const parseColumns: DataTableColumns<Api.Admin.LiteratureParseUsageItem> = [
  { title: '时间', key: 'created_at', width: 170, render: r => date(r.created_at) },
  { title: '文献', key: 'title', width: 200, ellipsis: { tooltip: true } },
  { title: '步骤', key: 'service_code', width: 110, render: r => parseServices[r.service_code] || r.service_code },
  { title: '模型', key: 'model', width: 160, ellipsis: { tooltip: true } },
  { title: '输入字符', key: 'input_characters', width: 100, render: r => number(r.input_characters) },
  { title: '输出字符', key: 'output_characters', width: 100, render: r => number(r.output_characters) },
  { title: '解析字符', key: 'total_characters', width: 110, render: r => number(r.total_characters) }
];
const codingActionLabels: Record<string, string> = {
  trial_grant: '首次体验发放',
  llm_completion: '模型推理扣费',
  image_generation: 'AI 生图扣费',
  admin_adjust: '后台人工调整',
  admin_grant: '后台人工发放'
};
const codingLedgerColumns: DataTableColumns<Api.Admin.CodingLedgerItem> = [
  { title: '时间', key: 'created_at', width: 170, render: r => date(r.created_at) },
  {
    title: '动作',
    key: 'action',
    width: 115,
    render: r => codingActionLabels[r.action] || r.action
  },
  {
    title: '额度变动',
    key: 'change_credits',
    width: 115,
    render: r =>
      h(
        NTag,
        { size: 'small', bordered: false, type: r.change_credits > 0 ? 'success' : 'warning' },
        { default: () => `${r.change_credits > 0 ? '+' : ''}${number(r.change_credits)}` }
      )
  },
  { title: '变动后余额', key: 'balance_after', width: 115, render: r => number(r.balance_after) },
  { title: '模型', key: 'model', width: 150, ellipsis: { tooltip: true }, render: r => r.model || '-' },
  {
    title: 'Token',
    key: 'total_tokens',
    width: 100,
    render: r => (r.total_tokens > 0 ? number(r.total_tokens) : '-')
  },
  { title: '说明', key: 'description', minWidth: 180, ellipsis: { tooltip: true } },
  { title: '单号', key: 'request_id', width: 150, ellipsis: { tooltip: true }, render: r => r.request_id || '-' }
];
Promise.all([load(), loadPlans()]);
</script>

<template>
  <NSpace vertical :size="16">
    <NCard :bordered="false" class="page-intro">
      <div>
        <p>CHARACTER ASSETS</p>
        <h1>字符资产</h1>
        <span>查看每一批字符的来源、余额、到期时间和消费流水。</span>
      </div>
      <div class="headline">
        <strong>{{ number(total) }}</strong>
        <span>个字符账户</span>
      </div>
    </NCard>
    <NCard :bordered="false">
      <div class="filter-bar">
        <NInput
          v-model:value="filters.keyword"
          clearable
          placeholder="用户名、昵称或用户 ID"
          style="width: 260px"
          @keyup.enter="
            filters.page = 1;
            load();
          "
        />
        <NSelect
          v-model:value="filters.plan_code"
          clearable
          placeholder="全部套餐"
          style="width: 150px"
          :options="[{ label: '体验版', value: 'trial' }, ...plans.map(p => ({ label: p.name, value: p.code }))]"
        />
        <NButton
          type="primary"
          @click="
            filters.page = 1;
            load();
          "
        >
          查询
        </NButton>
      </div>
      <NDataTable :columns="columns" :data="items" :loading="loading" :scroll-x="1460" size="small" />
      <NPagination
        v-model:page="filters.page"
        :page-size="filters.page_size"
        :item-count="total"
        class="pagination"
        @update:page="load"
      />
    </NCard>
    <NModal
      v-model:show="detailVisible"
      preset="card"
      title="字符资产档案"
      class="asset-detail-modal"
      style="width: min(1100px, calc(100vw - 32px))"
      content-style="max-height: calc(90vh - 100px); overflow-y: auto"
    >
      <NSpin :show="detailLoading">
        <div class="detail-content">
          <template v-if="detail">
            <div class="account-head">
              <div>
                <span>{{ detail.account.user_id }}</span>
                <h2>{{ detail.account.nickname || detail.account.username }}</h2>
              </div>
              <strong>
                {{ number(detail.account.balance) }}
                <small>可用字符</small>
              </strong>
            </div>
            <div class="metrics">
              <div>
                <span>累计发放</span>
                <strong>{{ number(detail.total_granted) }}</strong>
              </div>
              <div>
                <span>生成消耗</span>
                <strong>{{ number(detail.account.total_consumed) }}</strong>
              </div>
              <div>
                <span>文献解析（不扣余额）</span>
                <strong>{{ number(detail.account.literature_parse_characters) }}</strong>
              </div>
              <div>
                <span>会员剩余</span>
                <strong>{{ number(detail.account.membership_remaining) }}</strong>
              </div>
              <div>
                <span>加油包剩余</span>
                <strong>{{ number(detail.account.fuel_pack_remaining) }}</strong>
              </div>
            </div>
            <div class="coding-strip">
              <div class="coding-strip-info">
                <span>LogicCoding 独立额度（内测）</span>
                <strong>
                  {{ detail.account.coding_initialized ? number(detail.account.coding_balance) : '未开通' }}
                  <NTag
                    size="tiny"
                    :bordered="false"
                    :type="!detail.account.coding_initialized ? 'default' : detail.account.coding_status === 'locked' ? 'error' : 'success'"
                    class="ml-6px"
                  >
                    {{
                      !detail.account.coding_initialized
                        ? '首次登录送 5 万'
                        : detail.account.coding_status === 'locked'
                          ? '已锁定'
                          : detail.account.coding_plan_name || '正常'
                    }}
                  </NTag>
                </strong>
                <small>
                  累计发放 {{ number(detail.coding_total_granted) }} · 累计消耗 {{ number(detail.coding_total_consumed) }}
                  <template v-if="detail.coding_lock_reason"> · 锁定原因：{{ detail.coding_lock_reason }}</template>
                </small>
              </div>
              <NButton
                size="small"
                type="info"
                secondary
                :disabled="!canAdjust()"
                @click="openCodingAdjust(detail.account)"
              >
                配置 Coding 额度
              </NButton>
            </div>
            <NTabs :value="detailTab" type="line" @update:value="switchDetailTab">
              <NTabPane name="grants" tab="发放批次">
                <NDataTable
                  remote
                  size="small"
                  :loading="grants.loading"
                  :data="grants.items"
                  :columns="grantColumns"
                  :row-key="(row: Api.Admin.CharacterGrantItem) => row.id"
                  :scroll-x="800"
                  :max-height="380"
                />
              </NTabPane>
              <NTabPane name="ledger" tab="变动流水">
                <NDataTable
                  remote
                  size="small"
                  :loading="ledger.loading"
                  :data="ledger.items"
                  :columns="ledgerColumns"
                  :row-key="(row: Api.Admin.CharacterLedgerItem) => row.id"
                  :scroll-x="900"
                  :max-height="380"
                />
              </NTabPane>
              <NTabPane name="parse" tab="文献解析用量">
                <p class="parse-note">解析模型调用按页展示，输入与输出单独统计，不扣生成余额。</p>
                <NDataTable
                  remote
                  size="small"
                  :loading="parseUsage.loading"
                  :data="parseUsage.items"
                  :columns="parseColumns"
                  :row-key="(row: Api.Admin.LiteratureParseUsageItem) => row.id"
                  :scroll-x="1000"
                  :max-height="380"
                />
              </NTabPane>
              <NTabPane name="coding" tab="Coding 流水">
                <p class="parse-note">独立于论文写作字符，仅记录 LogicCoding 的额度发放、后台调整、模型推理与 AI 生图扣费。</p>
                <NDataTable
                  remote
                  size="small"
                  :loading="codingLedger.loading"
                  :data="codingLedger.items"
                  :columns="codingLedgerColumns"
                  :row-key="(row: Api.Admin.CodingLedgerItem) => row.id"
                  :scroll-x="1100"
                  :max-height="380"
                />
              </NTabPane>
            </NTabs>
            <NAlert v-if="activeList.failed" type="error" :bordered="false" class="mt-12px">
              <NSpace align="center" justify="space-between">
                <span>列表加载失败，请重试。</span>
                <NButton size="small" @click="loadDetailTab(detailTab)">重试</NButton>
              </NSpace>
            </NAlert>
            <div class="detail-pagination">
              <span class="parse-note">共 {{ number(activeList.total) }} 条</span>
              <NPagination
                :page="activeList.page"
                :page-size="activeList.page_size"
                :item-count="activeList.total"
                :page-sizes="[20, 50, 100]"
                :page-slot="5"
                :disabled="activeList.loading"
                show-size-picker
                @update:page="changeDetailPage"
                @update:page-size="changeDetailPageSize"
              />
            </div>
          </template>
          <NEmpty v-else-if="!detailLoading" description="详情加载失败，请关闭后重试" />
        </div>
      </NSpin>
    </NModal>
    <NModal v-model:show="adjustVisible" preset="card" title="调整字符资产" style="width: 520px">
      <NAlert type="warning" :bordered="false" class="mb-16px">
        正数为补发，负数为扣减；操作会同时写入字符流水和管理员审计。
      </NAlert>
      <NForm ref="formRef" :model="form" label-placement="top">
        <NFormItem label="用户">
          {{ target?.nickname || target?.username }} · 当前 {{ number(target?.balance || 0) }}
        </NFormItem>
        <NFormItem
          label="变动字符"
          path="change_chars"
          :rule="{ validator: (_r: any, v: number) => v !== 0, message: '调整字符不能为 0' }"
        >
          <NInputNumber v-model:value="form.change_chars" :min="-10000000" :max="10000000" />
        </NFormItem>
        <NFormItem
          label="调整原因"
          path="reason"
          :rule="{ required: true, min: 4, message: '请填写不少于 4 个字的原因' }"
        >
          <NInput v-model:value="form.reason" type="textarea" :rows="3" />
        </NFormItem>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="adjustVisible = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="adjust">确认调整</NButton>
        </NSpace>
      </template>
    </NModal>
    <CodingQuotaModal
      v-model:show="codingAdjustVisible"
      :user="codingTarget"
      @updated="handleCodingUpdated"
    />
  </NSpace>
</template>

<style scoped>
.detail-content {
  min-height: 220px;
}
.detail-pagination {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  flex-wrap: wrap;
  margin-top: 16px;
}
.detail-pagination .parse-note {
  margin: 0;
}
.parse-note {
  margin: 0 0 12px;
  color: var(--n-text-color-3);
  font-size: 12px;
}
.page-intro :deep(.n-card__content) {
  display: flex;
  align-items: center;
  justify-content: space-between;
  padding: 22px 24px;
}
.page-intro p {
  margin: 0 0 4px;
  color: rgb(var(--primary-500-color));
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.16em;
}
.page-intro h1 {
  margin: 0;
  font-size: 24px;
}
.page-intro span,
.headline span {
  color: var(--n-text-color-3);
  font-size: 12px;
}
.headline {
  text-align: right;
}
.headline strong {
  display: block;
  font-size: 26px;
}
.filter-bar {
  display: flex;
  gap: 10px;
  flex-wrap: wrap;
  margin-bottom: 16px;
}
.pagination {
  justify-content: flex-end;
  margin-top: 16px;
}
:deep(.stack-cell) {
  display: flex;
  flex-direction: column;
  gap: 2px;
}
:deep(.stack-cell span) {
  color: var(--n-text-color-3);
  font-size: 10px;
}
.account-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 18px;
}
.account-head span {
  color: var(--n-text-color-3);
  font-size: 10px;
}
.account-head h2 {
  margin: 3px 0 0;
}
.account-head > strong {
  font-size: 24px;
}
.account-head small {
  color: var(--n-text-color-3);
  font-size: 10px;
}
.metrics {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(130px, 1fr));
  margin-bottom: 22px;
  border: 1px solid var(--n-border-color);
  border-radius: 10px;
  overflow: hidden;
}
.metrics div {
  padding: 12px;
  border-right: 1px solid var(--n-border-color);
}
.metrics div:last-child {
  border: 0;
}
.metrics span {
  display: block;
  color: var(--n-text-color-3);
  font-size: 9px;
}
.metrics strong {
  font-size: 15px;
}
.coding-strip {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  margin-bottom: 18px;
  padding: 12px 14px;
  border: 1px solid var(--n-border-color);
  border-radius: 10px;
  background: var(--n-color-embedded);
}
.coding-strip-info {
  display: flex;
  flex-direction: column;
  gap: 4px;
}
.coding-strip-info span,
.coding-strip-info small {
  color: var(--n-text-color-3);
  font-size: 11px;
}
.coding-strip-info strong {
  font-size: 16px;
  font-variant-numeric: tabular-nums;
}
</style>
