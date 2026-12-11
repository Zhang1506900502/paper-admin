<script setup lang="ts">
import { computed, h, onMounted, reactive, ref } from 'vue';
import { NButton, NSpace, NTag } from 'naive-ui';
import type { DataTableColumns } from 'naive-ui';
import { useAuthStore } from '@/store/modules/auth';
import { toSafeHttpUrl } from '@/utils/safe-url';
import {
  fetchActivities,
  fetchActivityData,
  saveActivity,
  saveActivityChannel,
  setActivityStatus,
  reviewActivity
} from '@/service/api/activities';
import type {
  ActivityConfig,
  ActivityItem,
  ActivityChannel,
  ActivityRecord,
  ActivityPromoter,
  ActivitySummary
} from '@/service/api/activities';
const props = defineProps<{ section: 'overview' | 'list' | 'channels' | 'records' | 'promoters' }>();
const canWrite = computed(() => useAuthStore().userInfo.buttons.includes('activity:write'));
const canRead = computed(() => useAuthStore().userInfo.buttons.includes('activity:read'));
const titles = {
  overview: '活动总览',
  list: '活动列表',
  channels: '推广渠道',
  records: '参与与奖励记录',
  promoters: '推广员与推广大使'
};
const descriptions = {
  overview: '从有效参与到奖励到账，查看活动表现与待办。',
  list: '配置活动内容、参与规则与预算，发布后展示给用户。',
  channels: '管理关注入口、平台二维码与渠道排序。',
  records: '审核领取申请，追踪奖励进度与未到账原因。',
  promoters: '审核推广大使申请，管理推广资格与有效邀请。'
};
const activities = ref<ActivityItem[]>([]),
  channels = ref<ActivityChannel[]>([]),
  records = ref<ActivityRecord[]>([]),
  promoters = ref<ActivityPromoter[]>([]);
const summary = ref<ActivitySummary>({
  published: 0,
  participants: 0,
  pending: 0,
  issued: 0,
  failed: 0,
  granted_chars: 0,
  remaining_chars: 0
});
const loading = ref(false),
  saving = ref(false),
  failed = ref(false),
  total = ref(0);
const filters = reactive({ page: 1, page_size: 20, activity_id: 0, status: '' });
const num = (v: number) => Number(v || 0).toLocaleString('zh-CN');
const date = (v: string) =>
  v ? new Date(v).toLocaleString('zh-CN', { timeZone: 'Asia/Shanghai', hour12: false }) : '—';
const kinds: Record<string, string> = {
  wechat: '关注 / 加群福利',
  invite: '邀请好友',
  ambassador: '推广大使推广',
  limited: '限时领取'
};
const labels: Record<string, string> = {
  draft: '草稿',
  published: '已发布',
  paused: '已暂停',
  ended: '已结束',
  waiting: '待完成条件',
  pending: '待审核',
  ready: '待发放',
  issued: '已到账',
  failed: '发放失败',
  rejected: '未通过',
  expired: '已过期',
  approved: '已通过',
  disabled: '已停用'
};
const tagType = (v: string) =>
  ['published', 'issued', 'approved'].includes(v)
    ? ('success' as const)
    : ['failed', 'disabled', 'rejected'].includes(v)
      ? ('error' as const)
      : ['waiting', 'pending', 'ready', 'paused'].includes(v)
        ? ('warning' as const)
        : ('default' as const);
const tag = (v: string) =>
  h(NTag, { size: 'small', bordered: false, type: tagType(v) }, { default: () => labels[v] || v });
const activityOptions = computed(() => [
  { label: '全部活动', value: 0 },
  ...activities.value.map(a => ({ label: a.config.name, value: a.id }))
]);
const stateOptions = computed(() => [
  { label: '全部状态', value: '' },
  ...(props.section === 'promoters'
    ? ['pending', 'approved', 'rejected', 'disabled']
    : ['waiting', 'pending', 'ready', 'issued', 'failed', 'rejected', 'expired']
  ).map(value => ({ label: labels[value], value }))
]);
const filteredActivities = computed(() =>
  activities.value.filter(a => !filters.activity_id || a.id === filters.activity_id)
);
async function load(reset = false) {
  if (!canRead.value) return;
  if (reset) filters.page = 1;
  loading.value = true;
  failed.value = false;
  try {
    const [catalog, data] = await Promise.all([
      fetchActivities(),
      fetchActivityData(props.section === 'overview' || props.section === 'list' ? 'summary' : props.section, {
        ...filters
      })
    ]);
    if (catalog.data) activities.value = catalog.data.activities;
    if (data.data) {
      summary.value = data.data.summary;
      channels.value = data.data.channels;
      records.value = data.data.records;
      promoters.value = data.data.promoters;
      total.value = data.data.total;
    }
    failed.value = Boolean(catalog.error || data.error);
  } finally {
    loading.value = false;
  }
}
const defaults = (): ActivityConfig => ({
  id: 0,
  revision: 0,
  name: '',
  kind: 'wechat',
  title: '',
  description: '',
  rules: '',
  cover_url: '',
  qr_url: '',
  button_text: '查看活动',
  starts_at: '',
  ends_at: '',
  reward_chars: 5000,
  invitee_chars: 2000,
  validity_days: 30,
  budget_chars: 1000000,
  daily_limit: 10,
  completion_days: 7,
  promoter_only: false,
  home_hidden: false,
  floating_entry: false,
  ambassador_tasks: '',
  ambassador_audience: '',
  review_note: '',
  sort_order: 0
});
const form = reactive<ActivityConfig>(defaults()),
  editorOpen = ref(false),
  editorTab = ref('content'),
  preview = ref(false);
const isInvite = computed(() => ['invite', 'ambassador'].includes(form.kind));
const startTime = computed({
  get: () => (form.starts_at ? new Date(form.starts_at).getTime() : null),
  set: (v: number | null) => {
    form.starts_at = v ? new Date(v).toISOString() : '';
  }
});
const endTime = computed({
  get: () => (form.ends_at ? new Date(form.ends_at).getTime() : null),
  set: (v: number | null) => {
    form.ends_at = v ? new Date(v).toISOString() : '';
  }
});
function openEdit(a?: ActivityItem) {
  Object.assign(form, defaults(), a ? { ...a.config, id: a.id, revision: a.revision } : {});
  editorTab.value = 'content';
  editorOpen.value = true;
  preview.value = false;
}
function useAmbassadorTemplate() {
  Object.assign(form, defaults(), {
    kind: 'ambassador',
    name: '推广大使创作补给计划',
    title: '分享好工具，赚取你的创作额度',
    description:
      '面向愿意体验和分享逻辑猫的用户。审核通过后获取专属链接，通过有效邀请获得自己的创作额度，好友也能获得创作补给。',
    reward_chars: 5000,
    invitee_chars: 2000,
    promoter_only: true,
    floating_entry: true,
    button_text: '了解收益与申请条件',
    ambassador_audience: '愿意体验产品、分享真实使用心得，能联系到有写作需求用户的推广者。',
    ambassador_tasks:
      '体验工具，制作真实使用心得或教程；把专属链接分享给有需要的好友，解答基本使用问题。不代写、不夸大效果、不发送骚扰信息。',
    review_note: '请填写真实推广来源、可联系到你的微信或邮箱，以及计划如何推广。审核结果在活动中心展示。',
    rules:
      '审核通过后使用专属链接邀请新用户。新用户首次注册后在页面规定期限内且活动结束前完成一次成功生成，并产生正数字符结算，视为有效邀请。每天奖励人数上限按活动页规则及北京时间计算；总预算覆盖双方奖励，满足条件时需有剩余预算。同一新用户仅能参与一项拉新活动。奖励有效期以活动页列明天数为准，仅用于站内支持字符额度的功能，不可折现或提现。'
  });
}
async function save() {
  if (!form.name.trim() || !form.title.trim()) {
    window.$message?.warning('请填写活动名称和展示标题');
    return;
  }
  saving.value = true;
  try {
    const { error } = await saveActivity({ ...form, invitee_chars: isInvite.value ? form.invitee_chars : 0 });
    if (!error) {
      editorOpen.value = false;
      window.$message?.success('活动草稿已保存，发布后生效');
      await load();
    }
  } finally {
    saving.value = false;
  }
}
function changeStatus(a: ActivityItem, status: string) {
  window.$dialog?.warning({
    title: status === 'published' ? '发布活动' : status === 'paused' ? '暂停活动' : '结束活动',
    content:
      status === 'published'
        ? `将发布「${a.config.name}」第 ${a.version + 1} 版。每次奖励 ${num(a.config.reward_chars + (['invite', 'ambassador'].includes(a.config.kind) ? a.config.invitee_chars : 0))} 字符，总预算 ${num(a.config.budget_chars)} 字符。已参与用户继续按原规则处理。`
        : status === 'paused'
          ? '暂停后停止接受新参与，已成立的奖励继续发放。'
          : '结束后不可恢复，未达标邀请终止；已成立的奖励继续发放。',
    positiveText: '确认',
    negativeText: '取消',
    async onPositiveClick() {
      const { error } = await setActivityStatus(a.id, status, a.revision);
      if (!error) {
        window.$message?.success('活动状态已更新');
        await load();
      }
      return !error;
    }
  });
}
const channelOpen = ref(false),
  channelForm = reactive<ActivityChannel>({
    id: 0,
    name: '',
    url: '',
    qr_url: '',
    description: '',
    enabled: true,
    sort_order: 0
  });
function editChannel(c?: ActivityChannel) {
  Object.assign(
    channelForm,
    { id: 0, name: '', url: '', qr_url: '', description: '', enabled: true, sort_order: 0 },
    c || {}
  );
  channelOpen.value = true;
}
async function saveChannel() {
  saving.value = true;
  try {
    const { error } = await saveActivityChannel({ ...channelForm });
    if (!error) {
      channelOpen.value = false;
      window.$message?.success('渠道已保存');
      await load();
    }
  } finally {
    saving.value = false;
  }
}
const reviewOpen = ref(false),
  review = reactive({ section: '', id: 0, status: '', reason: '', title: '' });
function openReview(section: string, id: number, status: string) {
  Object.assign(review, {
    section,
    id,
    status,
    reason: '',
    title:
      status === 'approved'
        ? '审核通过'
        : status === 'retry'
          ? '重试发放'
          : status === 'disabled'
            ? '停用推广资格'
            : '拒绝申请'
  });
  reviewOpen.value = true;
}
async function submitReview() {
  if (['rejected', 'disabled'].includes(review.status) && !review.reason.trim()) {
    window.$message?.warning('请填写处理原因');
    return;
  }
  saving.value = true;
  try {
    const { error } = await reviewActivity(review.section, review.id, review.status, review.reason);
    if (!error) {
      reviewOpen.value = false;
      window.$message?.success('处理成功');
      await load();
    }
  } finally {
    saving.value = false;
  }
}
const btn = (text: string, click: () => void) =>
  h(NButton, { size: 'small', disabled: !canWrite.value, onClick: click }, { default: () => text });
const activityColumns: DataTableColumns<ActivityItem> = [
  {
    title: '活动',
    key: 'name',
    minWidth: 230,
    render: a =>
      h('div', { class: 'cell-stack' }, [
        h('strong', a.config.name),
        h('span', `${kinds[a.config.kind]} · 已发布 v${a.version}`)
      ])
  },
  { title: '状态', key: 'status', width: 100, render: a => tag(a.status) },
  { title: '每次奖励', key: 'reward', width: 140, render: a => `${num(a.config.reward_chars)} 字符` },
  { title: '参与', key: 'participants', width: 85, render: a => num(a.participants) },
  { title: '已预留 / 已发放', key: 'spent_chars', width: 155, render: a => num(a.spent_chars) },
  { title: '草稿预算', key: 'budget', width: 140, render: a => num(a.config.budget_chars) },
  {
    title: '操作',
    key: 'actions',
    width: 260,
    render: a =>
      h(
        NSpace,
        { size: 6 },
        {
          default: () => [
            btn('配置 / 预览', () => openEdit(a)),
            ...(a.status !== 'ended'
              ? [
                  btn(a.version ? '发布新版本' : '发布', () => changeStatus(a, 'published')),
                  ...(a.status === 'published' ? [btn('暂停', () => changeStatus(a, 'paused'))] : []),
                  btn('结束', () => changeStatus(a, 'ended'))
                ]
              : [])
          ]
        }
      )
  }
];
const recordColumns: DataTableColumns<ActivityRecord> = [
  {
    title: '参与用户 / 活动',
    key: 'username',
    minWidth: 240,
    render: a =>
      h('div', { class: 'cell-stack' }, [
        h('strong', `${a.username} · #${a.user_id}`),
        h('span', `${a.activity_name} · v${a.version} · 记录 #${a.id}`)
      ])
  },
  {
    title: '来源',
    key: 'source',
    minWidth: 160,
    render: a => (a.inviter_name ? `邀请人：${a.inviter_name}` : a.channel_name || '站内活动')
  },
  { title: '状态', key: 'status', width: 120, render: a => tag(a.status) },
  {
    title: '奖励字符',
    key: 'reward',
    width: 155,
    render: a => (a.inviter_id ? `${num(a.reward_chars)} / ${num(a.invitee_chars)}` : num(a.reward_chars))
  },
  { title: '说明 / 处理原因', key: 'reason', minWidth: 230, render: a => a.reason || a.note || '—' },
  {
    title: '申请 / 到账时间',
    key: 'created_at',
    width: 185,
    render: a => h('div', { class: 'cell-stack' }, [h('span', date(a.created_at)), h('span', date(a.issued_at))])
  },
  {
    title: '操作',
    key: 'actions',
    width: 180,
    render: a =>
      h(
        NSpace,
        { size: 6 },
        {
          default: () =>
            a.status === 'pending'
              ? [
                  btn('通过并发奖', () => openReview('records', a.id, 'approved')),
                  btn('拒绝', () => openReview('records', a.id, 'rejected'))
                ]
              : a.status === 'failed'
                ? [btn('重试发放', () => openReview('records', a.id, 'retry'))]
                : []
        }
      )
  }
];
const promoterColumns: DataTableColumns<ActivityPromoter> = [
  {
    title: '申请人',
    key: 'username',
    minWidth: 190,
    render: a => h('div', { class: 'cell-stack' }, [h('strong', a.username), h('span', `用户 #${a.user_id}`)])
  },
  {
    title: '推广来源 / 联系方式',
    key: 'school',
    minWidth: 200,
    render: a => h('div', { class: 'cell-stack' }, [h('span', a.school), h('span', a.contact)])
  },
  { title: '申请说明', key: 'introduction', minWidth: 180 },
  { title: '状态', key: 'status', width: 110, render: a => tag(a.status) },
  { title: '邀请 / 有效转化', key: 'invited', width: 140, render: a => `${num(a.invited)} / ${num(a.converted)}` },
  { title: '处理原因', key: 'reason', minWidth: 150 },
  {
    title: '操作',
    key: 'actions',
    width: 185,
    render: a =>
      h(
        NSpace,
        { size: 6 },
        {
          default: () =>
            a.status === 'pending'
              ? [
                  btn('通过', () => openReview('promoters', a.id, 'approved')),
                  btn('拒绝', () => openReview('promoters', a.id, 'rejected'))
                ]
              : a.status === 'approved'
                ? [btn('停用', () => openReview('promoters', a.id, 'disabled'))]
                : a.status === 'disabled'
                  ? [btn('恢复资格', () => openReview('promoters', a.id, 'approved'))]
                  : []
        }
      )
  }
];
onMounted(() => load());
</script>

<template>
  <div class="activity-console">
    <header class="console-heading">
      <div>
        <span class="section-label">活动管理</span>
        <h1>{{ titles[section] }}</h1>
        <p>{{ descriptions[section] }}</p>
      </div>
      <NSpace>
        <NButton :loading="loading" @click="load()">刷新</NButton>
        <NButton v-if="section === 'list' && canWrite" type="primary" @click="openEdit()">创建活动</NButton>
        <NButton v-if="section === 'channels' && canWrite" type="primary" @click="editChannel()">新增渠道</NButton>
      </NSpace>
    </header>
    <NAlert v-if="!canRead" type="warning">当前角色没有活动管理权限，请联系管理员。</NAlert>
    <template v-else>
      <NAlert v-if="failed" type="error" class="mb-16px">活动数据加载失败，请检查服务状态后点击刷新。</NAlert>
      <NCard v-if="section === 'overview'" :bordered="false" class="overview-panel">
        <div class="metric-grid">
          <div
            v-for="m in [
              { label: '已发布活动', value: summary.published },
              { label: '累计参与', value: summary.participants },
              { label: '待审核', value: summary.pending },
              { label: '奖励已到账', value: summary.issued },
              { label: '发放失败', value: summary.failed }
            ]"
            :key="m.label"
          >
            <span>{{ m.label }}</span>
            <strong>{{ num(m.value) }}</strong>
          </div>
        </div>
        <div class="reward-strip">
          <div>
            <span>已发放字符</span>
            <strong>{{ num(summary.granted_chars) }}</strong>
          </div>
          <div>
            <span>剩余可分配字符</span>
            <strong>{{ num(summary.remaining_chars) }}</strong>
          </div>
          <p>按服务端参与与发奖事实统计。字符数量单独核算。</p>
        </div>
      </NCard>
      <NCard v-if="section === 'overview' || section === 'list'" :bordered="false" title="活动档案">
        <NDataTable
          :columns="activityColumns"
          :data="filteredActivities"
          :loading="loading"
          :scroll-x="1120"
          :row-key="(a: ActivityItem) => a.id"
        />
        <p class="table-note">配置编辑保存为草稿，点击发布后生效。状态显示“已发布”时，仍受活动起止时间约束。</p>
      </NCard>
      <template v-if="section === 'channels'">
        <div class="channel-grid">
          <NCard v-for="c in channels" :key="c.id" :bordered="false">
            <div class="channel-heading">
              <h2>{{ c.name }}</h2>
              <NTag :type="c.enabled ? 'success' : 'default'" size="small">{{ c.enabled ? '展示中' : '已停用' }}</NTag>
            </div>
            <NImage v-if="c.qr_url" :src="c.qr_url" :width="128" :height="128" object-fit="contain" />
            <div v-else class="qr-placeholder">主页链接入口</div>
            <p>{{ c.description || '关注平台，了解最新活动' }}</p>
            <a v-if="toSafeHttpUrl(c.url)" :href="toSafeHttpUrl(c.url)" target="_blank" rel="noopener noreferrer">
              查看主页 ↗
            </a>
            <p class="table-note">
              参与 {{ num(c.participants || 0) }} · 已到账 {{ num(c.converted || 0) }} · 发放
              {{ num(c.granted_chars || 0) }} 字符
            </p>
            <p class="table-note">推广落地路径：/activities?channel={{ c.id }}</p>
            <div class="channel-footer">
              <span>排序 {{ c.sort_order }}</span>
              <NButton v-if="canWrite" size="small" @click="editChannel(c)">编辑渠道</NButton>
            </div>
          </NCard>
        </div>
        <NEmpty
          v-if="!channels.length && !loading"
          description="还没有推广渠道，添加公众号、B站或社群入口后即可在首页展示。"
        />
      </template>
      <NCard v-if="section === 'records' || section === 'promoters'" :bordered="false">
        <NSpace class="mb-20px">
          <NSelect
            v-if="section === 'records'"
            v-model:value="filters.activity_id"
            :options="activityOptions"
            style="width: 220px"
            @update:value="load(true)"
          />
          <NSelect
            v-model:value="filters.status"
            :options="stateOptions"
            style="width: 160px"
            @update:value="load(true)"
          />
        </NSpace>
        <NDataTable
          v-if="section === 'records'"
          :columns="recordColumns"
          :data="records"
          :loading="loading"
          :scroll-x="1350"
          :row-key="(a: ActivityRecord) => a.id"
        />
        <NDataTable
          v-else
          :columns="promoterColumns"
          :data="promoters"
          :loading="loading"
          :scroll-x="1200"
          :row-key="(a: ActivityPromoter) => a.id"
        />
        <div class="pagination">
          <span>共 {{ num(total) }} 条 · 时间为北京时间</span>
          <NPagination
            v-model:page="filters.page"
            v-model:page-size="filters.page_size"
            :item-count="total"
            :page-sizes="[20, 50, 100]"
            show-size-picker
            @update:page="load()"
            @update:page-size="load(true)"
          />
        </div>
        <p v-if="section === 'records'" class="table-note">
          邀请活动奖励显示“邀请人 / 新用户”。待完成条件的记录由服务端核验有效生成，审核按钮仅处理人工领取申请。
        </p>
      </NCard>
    </template>
    <NDrawer v-model:show="editorOpen" :width="780" :auto-focus="false">
      <NDrawerContent :title="form.id ? '活动配置' : '创建活动'" closable>
        <NAlert type="info" class="mb-16px">
          保存仅更新草稿。发布时生成规则版本，历史参与和已成立奖励继续按原规则处理。
        </NAlert>
        <NTabs v-model:value="editorTab" type="line">
          <NTabPane name="content" tab="展示内容">
            <NForm label-placement="top">
              <NAlert v-if="!form.id" type="info" class="mb-16px">
                <p>推广大使建议方案：每位有效邀请 5,000 字符，好友 2,000 字符。请确认预算和规则后发布。</p>
                <NButton size="small" @click="useAmbassadorTemplate">使用推广大使招募模板</NButton>
              </NAlert>
              <div class="form-grid">
                <NFormItem label="活动名称（后台）" required>
                  <NInput v-model:value="form.name" :maxlength="100" />
                </NFormItem>
                <NFormItem label="活动类型" required>
                  <NSelect
                    v-model:value="form.kind"
                    :disabled="!!form.id"
                    :options="Object.entries(kinds).map(([value, label]) => ({ value, label }))"
                  />
                </NFormItem>
              </div>
              <NFormItem label="展示标题" required>
                <NInput v-model:value="form.title" :maxlength="100" placeholder="例如：邀请好友，领取写作额度" />
              </NFormItem>
              <NFormItem label="活动简介">
                <NInput v-model:value="form.description" type="textarea" :maxlength="1000" />
              </NFormItem>
              <NFormItem label="封面图片地址">
                <NInput v-model:value="form.cover_url" placeholder="https://…（大使活动留空使用内置招募海报）" />
              </NFormItem>
              <NFormItem v-if="form.kind === 'wechat'" label="活动二维码地址">
                <NInput v-model:value="form.qr_url" placeholder="https://…（留空兼容原首页微信二维码）" />
              </NFormItem>
              <div class="form-grid">
                <NFormItem label="按钮文案"><NInput v-model:value="form.button_text" :maxlength="30" /></NFormItem>
                <NFormItem label="展示排序（越小越靠前）"><NInputNumber v-model:value="form.sort_order" /></NFormItem>
              </div>
              <div class="form-grid">
                <NFormItem label="首页招募 / 活动区展示">
                  <NSwitch :value="!form.home_hidden" @update:value="(v: boolean) => (form.home_hidden = !v)" />
                </NFormItem>
                <NFormItem v-if="form.kind === 'ambassador'" label="桌面侧边常驻入口">
                  <NSwitch v-model:value="form.floating_entry" />
                </NFormItem>
              </div>
              <p class="table-note">
                仅展示已发布且在有效期内的活动。首页优先展示排序最靠前的大使活动；侧边入口可关闭，窄屏自动隐藏。
              </p>
              <template v-if="form.kind === 'ambassador'">
                <NFormItem label="适合谁申请">
                  <NInput
                    v-model:value="form.ambassador_audience"
                    type="textarea"
                    :maxlength="500"
                    placeholder="说明面向人群、适合的推广渠道与申请条件"
                  />
                </NFormItem>
                <NFormItem label="大使需要做什么">
                  <NInput
                    v-model:value="form.ambassador_tasks"
                    type="textarea"
                    :maxlength="1000"
                    placeholder="写清实际任务与推广要求"
                  />
                </NFormItem>
                <NFormItem label="审核与联系说明">
                  <NInput
                    v-model:value="form.review_note"
                    type="textarea"
                    :maxlength="500"
                    placeholder="说明审核方式、预计时间或联系渠道，仅承诺能履行的安排"
                  />
                </NFormItem>
              </template>
              <NFormItem label="活动规则说明">
                <NInput
                  v-model:value="form.rules"
                  type="textarea"
                  :maxlength="3000"
                  :autosize="{ minRows: 4, maxRows: 8 }"
                  placeholder="说明参与资格、完成步骤、领取次数与奖励有效期"
                />
              </NFormItem>
            </NForm>
          </NTabPane>
          <NTabPane name="rules" tab="规则与预算">
            <NForm label-placement="top">
              <div class="form-grid">
                <NFormItem label="开始时间（北京时间）">
                  <NDatePicker v-model:value="startTime" type="datetime" clearable />
                </NFormItem>
                <NFormItem label="结束时间（北京时间）">
                  <NDatePicker v-model:value="endTime" type="datetime" clearable />
                </NFormItem>
              </div>
              <NAlert :type="isInvite ? 'info' : 'default'" class="mb-20px">
                {{
                  isInvite
                    ? '新用户通过专属链接注册，在规定天数及活动结束前完成一次成功生成并产生字符结算后，发放双方奖励。每位新用户仅归属一个拉新活动。'
                    : form.kind === 'limited'
                      ? '登录用户直接领取，每个账号在本活动限领一次。'
                      : '用户提交申请，运营确认关注或加群后审核发奖，每个账号在本活动限领一次。'
                }}
              </NAlert>
              <div class="form-grid">
                <NFormItem :label="isInvite ? '邀请人奖励字符' : '每人奖励字符'" required>
                  <NInputNumber v-model:value="form.reward_chars" :min="1" :max="10000000" :precision="0" />
                </NFormItem>
                <NFormItem v-if="isInvite" label="新用户奖励字符">
                  <NInputNumber v-model:value="form.invitee_chars" :min="0" :max="10000000" :precision="0" />
                </NFormItem>
                <NFormItem label="奖励有效天数">
                  <NInputNumber v-model:value="form.validity_days" :min="1" :max="3650" :precision="0" />
                </NFormItem>
                <NFormItem label="活动总预算（字符）" required>
                  <NInputNumber v-model:value="form.budget_chars" :min="1" :max="1000000000000" :precision="0" />
                </NFormItem>
              </div>
              <div v-if="isInvite" class="form-grid">
                <NFormItem label="新用户完成条件期限（天）">
                  <NInputNumber v-model:value="form.completion_days" :min="1" :max="30" :precision="0" />
                </NFormItem>
                <NFormItem label="每位推广员每日奖励人数">
                  <NInputNumber v-model:value="form.daily_limit" :min="1" :max="1000" :precision="0" />
                </NFormItem>
                <NFormItem label="仅限审核通过的推广员">
                  <NSwitch v-model:value="form.promoter_only" :disabled="form.kind === 'ambassador'" />
                  <span class="ml-8px">
                    {{ form.kind === 'ambassador' ? '推广大使活动始终要求审核通过' : '普通邀请活动可向所有用户开放' }}
                  </span>
                </NFormItem>
              </div>
            </NForm>
          </NTabPane>
          <NTabPane name="preview" tab="用户端预览">
            <div class="activity-preview">
              <img v-if="form.cover_url" :src="form.cover_url" alt="活动封面" />
              <span class="section-label">{{ kinds[form.kind] }}</span>
              <h2>{{ form.title || '活动标题' }}</h2>
              <p>{{ form.description }}</p>
              <div class="preview-reward">
                {{ num(form.reward_chars) }}
                <small>字符奖励</small>
              </div>
              <NImage v-if="form.qr_url" :src="form.qr_url" :width="140" />
              <p class="rules-text">{{ form.rules }}</p>
              <template v-if="form.kind === 'ambassador'">
                <p>好友获得 {{ num(form.invitee_chars) }} 字符 · 每次有效邀请获得 {{ num(form.reward_chars) }} 字符</p>
                <p>
                  示例：10 位有效邀请 × {{ num(form.reward_chars) }} =
                  {{ num(10 * form.reward_chars) }} 字符；不代表保底收益。
                </p>
                <p>每天最多奖励 {{ form.daily_limit }} 位，到账后 {{ form.validity_days }} 天有效，不可折现或提现。</p>
                <h3>适合谁申请</h3>
                <p>{{ form.ambassador_audience }}</p>
                <h3>需要做什么</h3>
                <p>{{ form.ambassador_tasks }}</p>
                <h3>审核说明</h3>
                <p>{{ form.review_note }}</p>
              </template>
              <NButton type="primary">{{ form.button_text || '查看活动' }}</NButton>
            </div>
          </NTabPane>
        </NTabs>
        <template #footer>
          <NSpace>
            <NButton @click="editorOpen = false">关闭</NButton>
            <NButton v-if="canWrite" type="primary" :loading="saving" @click="save">保存草稿</NButton>
          </NSpace>
        </template>
      </NDrawerContent>
    </NDrawer>
    <NModal v-model:show="channelOpen" preset="card" title="推广渠道" style="width: min(580px, 95vw)">
      <NForm label-placement="top">
        <NFormItem label="渠道名称" required>
          <NInput v-model:value="channelForm.name" :maxlength="60" placeholder="例如：微信公众号" />
        </NFormItem>
        <NFormItem label="渠道说明"><NInput v-model:value="channelForm.description" :maxlength="300" /></NFormItem>
        <NFormItem label="主页链接"><NInput v-model:value="channelForm.url" placeholder="https://…" /></NFormItem>
        <NFormItem label="二维码图片地址">
          <NInput v-model:value="channelForm.qr_url" placeholder="https://…" />
        </NFormItem>
        <div class="form-grid">
          <NFormItem label="展示排序"><NInputNumber v-model:value="channelForm.sort_order" /></NFormItem>
          <NFormItem label="在首页展示"><NSwitch v-model:value="channelForm.enabled" /></NFormItem>
        </div>
      </NForm>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="channelOpen = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="saveChannel">保存渠道</NButton>
        </NSpace>
      </template>
    </NModal>
    <NModal v-model:show="reviewOpen" preset="card" :title="review.title" style="width: min(520px, 95vw)">
      <p v-if="review.section === 'records' && review.status === 'approved'">
        请确认已核实用户完成活动条件。通过后将按参与时规则预留预算并发放字符。
      </p>
      <NFormItem :label="['rejected', 'disabled'].includes(review.status) ? '处理原因（必填）' : '备注（可选）'">
        <NInput v-model:value="review.reason" type="textarea" :maxlength="300" />
      </NFormItem>
      <template #footer>
        <NSpace justify="end">
          <NButton @click="reviewOpen = false">取消</NButton>
          <NButton type="primary" :loading="saving" @click="submitReview">确认处理</NButton>
        </NSpace>
      </template>
    </NModal>
  </div>
</template>

<style scoped>
.activity-console {
  display: flex;
  flex-direction: column;
  gap: 20px;
  padding: 6px 0 20px;
}
.console-heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
  padding: 12px 4px;
}
.section-label {
  font-size: 12px;
  letter-spacing: 1px;
  color: #6975c7;
  font-weight: 600;
}
.console-heading h1 {
  font-size: 25px;
  line-height: 1.4;
  margin: 5px 0;
  font-weight: 650;
}
.console-heading p,
.table-note {
  margin: 5px 0;
  color: #7b8494;
  font-size: 13px;
  line-height: 1.7;
}
.metric-grid {
  display: grid;
  grid-template-columns: repeat(5, 1fr);
  gap: 24px;
  padding: 8px 0 24px;
}
.metric-grid > div {
  display: flex;
  flex-direction: column;
  gap: 12px;
  border-left: 2px solid #737eae25;
  padding-left: 18px;
}
.metric-grid span,
.reward-strip span {
  font-size: 13px;
  color: #7b8494;
}
.metric-grid strong {
  font-size: 32px;
  font-weight: 600;
  font-variant-numeric: tabular-nums;
}
.reward-strip {
  display: flex;
  gap: 44px;
  align-items: center;
  border-top: 1px solid #737eae20;
  padding-top: 20px;
}
.reward-strip > div {
  display: flex;
  flex-direction: column;
  gap: 8px;
}
.reward-strip strong {
  font-size: 23px;
  color: #4b66b3;
  font-variant-numeric: tabular-nums;
}
.reward-strip p {
  margin-left: auto;
  color: #7b8494;
  font-size: 12px;
}
.channel-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(250px, 1fr));
  gap: 18px;
}
.channel-heading,
.channel-footer {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
}
.channel-heading h2 {
  font-size: 17px;
  margin: 0 0 20px;
}
.channel-footer {
  border-top: 1px solid #737eae20;
  padding-top: 16px;
  margin-top: 20px;
}
.channel-footer span {
  font-size: 12px;
  color: #7b8494;
}
.channel-grid p {
  color: #7b8494;
  min-height: 22px;
}
.channel-grid a {
  color: #526ac1;
}
.qr-placeholder {
  width: 128px;
  height: 128px;
  display: grid;
  place-items: center;
  background: #737eae0c;
  color: #7b8494;
  border: 1px dashed #737eae35;
  border-radius: 8px;
}
.pagination {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
  margin-top: 22px;
}
.pagination > span {
  font-size: 12px;
  color: #7b8494;
}
.form-grid {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0 20px;
}
.form-grid :deep(.n-input-number),
.form-grid :deep(.n-date-picker) {
  width: 100%;
}
.activity-preview {
  background: #f6f8fc;
  color: #25334a;
  padding: 30px;
  border: 1px solid #e4e9f1;
  border-radius: 16px;
}
.activity-preview > img {
  width: 100%;
  max-height: 220px;
  object-fit: cover;
  border-radius: 10px;
  margin-bottom: 22px;
}
.activity-preview h2 {
  font-size: 26px;
  margin: 10px 0;
}
.activity-preview p {
  line-height: 1.8;
  color: #68758a;
}
.preview-reward {
  margin: 24px 0;
  font-size: 40px;
  color: #426546;
  font-weight: 650;
  font-variant-numeric: tabular-nums;
}
.preview-reward small {
  font-size: 14px;
  font-weight: 400;
}
.rules-text {
  white-space: pre-wrap;
}
:deep(.cell-stack) {
  display: flex;
  flex-direction: column;
  gap: 5px;
}
:deep(.cell-stack > span) {
  font-size: 12px;
  color: #7b8494;
}
@media (max-width: 800px) {
  .metric-grid {
    grid-template-columns: repeat(2, 1fr);
  }
  .console-heading,
  .reward-strip,
  .pagination {
    align-items: flex-start;
    flex-direction: column;
  }
  .form-grid {
    grid-template-columns: 1fr;
  }
  .reward-strip {
    gap: 20px;
  }
}
</style>
