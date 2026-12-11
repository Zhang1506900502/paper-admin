<script setup lang="ts">
import { computed, ref } from 'vue';
import { fetchAnalyticsReport } from '@/service/api/analytics';
import type { AnalyticsReport } from '@/service/api/analytics';
import { useEcharts } from '@/hooks/common/echarts';

defineOptions({ name: 'Analytics' });
const date = (value: Date) => new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Shanghai' }).format(value);
const startDate = ref<string | null>(date(new Date(Date.now() - 29 * 86400000)));
const endDate = ref<string | null>(date(new Date()));
const app = ref('');
const appOptions = [
  { label: '全部前端', value: '' },
  { label: '编辑器', value: 'editor' },
  { label: '官网', value: 'website' }
];
const loading = ref(false);
const error = ref('');
const report = ref<AnalyticsReport | null>(null);
const regionLevel = ref('province');
const regionOptions = [
  { label: '国家 / 地区', value: 'country' },
  { label: '省份', value: 'province' },
  { label: '城市', value: 'city' }
];
const regions = computed(() => report.value?.regions?.filter(row => row.level === regionLevel.value) || []);
const geoStatus: Record<string, string> = {
  not_collected: '历史未采集',
  unknown: '未识别',
  private: '内网 / 保留地址',
  unavailable: '解析暂不可用',
  invalid: '未获取有效 IP'
};
function regionName(row: AnalyticsReport['regions'][number]) {
  if (row.status !== 'resolved') return geoStatus[row.status] || '未识别';
  const parts = [row.country];
  if (row.level !== 'country') parts.push(row.province || '省份未识别');
  if (row.level === 'city') parts.push(row.city || '城市未识别');
  return parts.join(' / ');
}
const format = (n: number) => new Intl.NumberFormat('zh-CN').format(n);
const rate = (n: number, d: number) => (d ? `${((100 * n) / d).toFixed(1)}%` : '—');
const time = (value: string) =>
  value
    ? new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', dateStyle: 'short', timeStyle: 'medium' }).format(
        new Date(value)
      )
    : '尚未收到';
const labels: Record<string, string> = {
  draft: 'AI 初稿',
  editor: '文档编辑',
  reduce: '降重',
  review: 'AI 审稿',
  presentation: 'PPT',
  literature: '文献',
  translation: 'PDF 翻译',
  check: '查重检测',
  topic: '选题',
  drawing: '绘图',
  'graduation-thesis': '毕业论文',
  'literature-review': '文献综述',
  'course-paper': '课程论文',
  proposal: '开题报告'
};
// First production rollout; earlier traffic was never collected.
const collectionEnabledAt = '2026-10-20T08:27:27Z';
const collectionDay = date(new Date(collectionEnabledAt));
const behaviorUnavailable = computed(
  () => !report.value?.collection_started_at || (endDate.value || '') < collectionDay
);
const behaviorValue = (value: number) => (behaviorUnavailable.value ? '—' : format(value));
const cards = computed(() => {
  const s = report.value?.summary;
  return s
    ? [
        { label: '访客数', value: behaviorValue(s.visitors), note: '区间去重浏览器' },
        { label: '登录活跃用户', value: behaviorValue(s.active_users), note: '区间去重账号' },
        { label: '页面浏览', value: behaviorValue(s.page_views), note: '成功导航次数' },
        { label: '新增注册', value: format(s.new_users), note: '区间注册账号' },
        { label: '购买次数', value: format(s.purchases), note: '每次成功兑换计一次' },
        { label: '购买用户', value: format(s.buyers), note: '区间去重兑换账号' },
        { label: '本期复购买家', value: format(s.repeat_buyers), note: '本期有第二次及以上兑换' },
        {
          label: '累计复购率',
          value: rate(s.all_repeat_buyers, s.all_buyers),
          note: `${s.all_repeat_buyers} / ${s.all_buyers} 个累计买家`
        }
      ]
    : [];
});
const { domRef, updateOptions } = useEcharts(() => ({
  tooltip: { trigger: 'axis' as const },
  legend: { top: 0, data: ['访客', '活跃账号', '购买次数'] },
  grid: { left: 45, right: 45, top: 48, bottom: 32 },
  xAxis: { type: 'category' as const, data: [] as string[] },
  yAxis: [
    { type: 'value' as const, name: '人数', minInterval: 1 },
    { type: 'value' as const, name: '次数', minInterval: 1 }
  ],
  series: [
    { name: '访客', type: 'line' as const, data: [] as (number | null)[], color: '#5B63F6', smooth: false },
    { name: '活跃账号', type: 'line' as const, data: [] as (number | null)[], color: '#12A06A', smooth: false },
    { name: '购买次数', type: 'bar' as const, yAxisIndex: 1, data: [] as number[], color: '#D98B18' }
  ]
}));
const funnel = computed(() => {
  const f = report.value?.funnel;
  return f
    ? [
        { label: '会员中心曝光', count: f.viewed },
        { label: '曝光后点击购买', count: f.clicked },
        { label: '点击后匹配兑换', count: f.purchased }
      ]
    : [];
});
async function load() {
  if (loading.value) return;
  if (!startDate.value || !endDate.value) {
    error.value = '请选择完整日期区间';
    return;
  }
  loading.value = true;
  error.value = '';
  try {
    const result = await fetchAnalyticsReport({ start_date: startDate.value, end_date: endDate.value, app: app.value });
    if (!result.data) {
      error.value = '数据加载失败，请重试';
      return;
    }
    report.value = result.data;
    updateOptions(options => {
      const days = result.data!.daily;
      options.xAxis.data = days.map(d => d.date.slice(5));
      options.series[0].data = days.map(d =>
        !result.data!.collection_started_at || d.date < collectionDay ? null : d.visitors
      );
      options.series[1].data = days.map(d =>
        !result.data!.collection_started_at || d.date < collectionDay ? null : d.active_users
      );
      options.series[2].data = days.map(d => d.purchases);
      return options;
    });
  } catch {
    error.value = '数据加载失败，请稍后重试';
  } finally {
    loading.value = false;
  }
}
function recent(days: number) {
  endDate.value = date(new Date());
  startDate.value = date(new Date(Date.now() - (days - 1) * 86400000));
  void load();
}
void load();
</script>

<template>
  <div class="analytics-page">
    <NCard :bordered="false">
      <div class="heading">
        <div>
          <span class="eyebrow">PRODUCT ANALYTICS</span>
          <h1>数据分析</h1>
          <p>从访问、使用到再次购买，观察用户的完整路径。</p>
        </div>
        <NTag type="success" :bordered="false">兑换成功视为付款</NTag>
      </div>
      <div class="filters">
        <NDatePicker
          v-model:formatted-value="startDate"
          value-format="yyyy-MM-dd"
          type="date"
          :clearable="false"
          aria-label="开始日期"
        />
        <span>至</span>
        <NDatePicker
          v-model:formatted-value="endDate"
          value-format="yyyy-MM-dd"
          type="date"
          :clearable="false"
          aria-label="结束日期"
        />
        <NSelect v-model:value="app" :options="appOptions" class="app-filter" aria-label="前端应用" />
        <NButton type="primary" :loading="loading" @click="load">查询</NButton>
        <NButton quaternary @click="recent(7)">近 7 天</NButton>
        <NButton quaternary @click="recent(30)">近 30 天</NButton>
        <NButton quaternary @click="recent(90)">近 90 天</NButton>
      </div>
      <p class="help">
        按北京时间统计；端筛选仅影响行为数据，注册与购买覆盖全站。复购分组按首购日期筛选，观察截止当前查询时间。
      </p>
    </NCard>
    <NAlert v-if="error" type="error" title="查询未完成">
      {{ error }}
      <template v-if="report">，下方保留上次查询结果。</template>
    </NAlert>
    <template v-if="report">
      <NAlert type="info" :bordered="false" title="行为数据从 10 月 20 日 16:27（北京时间）开始采集">
        上线前的访问与活跃无法回溯，显示为「—」或图表空缺。{{
          report.summary.total_events
            ? '当前区间已有行为数据。'
            : '所选区间尚无行为数据，访问官网或编辑器后约 5 秒上报，点击查询更新。'
        }}注册与购买来自历史业务记录，可正常回溯。
      </NAlert>
      <NGrid cols="1 s:2 m:4" responsive="screen" :x-gap="12" :y-gap="12">
        <NGi v-for="card in cards" :key="card.label">
          <NCard :bordered="false" class="metric">
            <span>{{ card.label }}</span>
            <strong>{{ card.value }}</strong>
            <small>{{ card.note }}</small>
          </NCard>
        </NGi>
      </NGrid>
      <NCard :bordered="false" title="访问与购买趋势">
        <div ref="domRef" class="trend" />
        <p class="help">空缺表示当时尚未采集；开始采集后的 0 才表示没有访问。购买次数按历史成功兑换统计。</p>
      </NCard>
      <NCard :bordered="false">
        <NTabs type="line" animated>
          <NTabPane name="conversion" tab="转化与功能">
            <h2>会员购买路径 · 7 天关联窗口</h2>
            <div class="funnel">
              <div v-for="(step, index) in funnel" :key="step.label" class="funnel-step">
                <span>{{ index + 1 }} / {{ step.label }}</span>
                <strong>{{ format(step.count) }}</strong>
                <div class="track">
                  <i :style="{ width: `${report.funnel.viewed ? (100 * step.count) / report.funnel.viewed : 0}%` }" />
                </div>
                <small>{{ index ? `占曝光 ${rate(step.count, report.funnel.viewed)}` : '进入路径的去重会话' }}</small>
              </div>
            </div>
            <p class="help">
              同会话按曝光→点击顺序关联，再匹配同账号、同商品和周期的兑换。结果表示关联转化；{{
                report.funnel.observing
              }}
              个会话尚未满 7 天，后续可能继续转化。直接兑换单独计入购买总数。
            </p>
            <h2>功能使用与任务结果</h2>
            <NEmpty v-if="!report.features.length" description="暂无功能数据" />
            <NTable v-else :single-line="false" size="small" class="data-table">
              <thead>
                <tr>
                  <th>功能</th>
                  <th>访问浏览器</th>
                  <th>提交次数</th>
                  <th>业务任务</th>
                  <th>成功</th>
                  <th>失败</th>
                  <th>进行中</th>
                  <th>终态成功率</th>
                  <th>平均耗时</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in report.features" :key="row.feature">
                  <td>{{ labels[row.feature] || row.feature }}</td>
                  <td>{{ row.visitors }}</td>
                  <td>{{ row.submissions }}</td>
                  <td>{{ row.tasks }}</td>
                  <td>{{ row.succeeded }}</td>
                  <td>{{ row.failed }}</td>
                  <td>{{ row.pending }}</td>
                  <td>{{ rate(row.succeeded, row.succeeded + row.failed) }}</td>
                  <td>{{ row.succeeded ? `${row.average_seconds.toFixed(0)} 秒` : '—' }}</td>
                </tr>
              </tbody>
            </NTable>
            <p class="help">
              任务结果来自服务端生成/翻译记录；取消不计成功率。其他功能先记录页面访问，未接入业务任务的列显示
              0。提交埋点可能漏报，不能替代业务任务数。
            </p>
            <h2>访问来源</h2>
            <NEmpty v-if="!report.channels.length" description="尚未采集访问来源" />
            <NTable v-else size="small" class="data-table">
              <thead>
                <tr>
                  <th>渠道</th>
                  <th>访客</th>
                  <th>浏览次数</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in report.channels" :key="row.channel">
                  <td>{{ row.channel === 'direct' ? '直接访问 / 未识别' : row.channel }}</td>
                  <td>{{ row.visitors }}</td>
                  <td>{{ row.page_views }}</td>
                </tr>
              </tbody>
            </NTable>
          </NTabPane>
          <NTabPane name="geography" tab="IP 归属地">
            <h2>访客地域分布</h2>
            <p class="help">
              跟随上方日期和官网 / 编辑器筛选。归属地反映访问出口 IP 的大致位置，使用代理或 VPN 时可能与实际所在地不同。
            </p>
            <NGrid
              v-if="report.geography"
              cols="1 s:2 m:4"
              responsive="screen"
              :x-gap="12"
              :y-gap="12"
              class="geo-metrics"
            >
              <NGi>
                <div class="metric">
                  <span>独立 IP</span>
                  <strong>{{ format(report.geography.unique_ips) }}</strong>
                  <small>区间去重，来自页面浏览</small>
                </div>
              </NGi>
              <NGi>
                <div class="metric">
                  <span>已解析浏览量</span>
                  <strong>{{ format(report.geography.located_page_views) }}</strong>
                  <small>占全部浏览 {{ rate(report.geography.located_page_views, report.summary.page_views) }}</small>
                </div>
              </NGi>
              <NGi>
                <div class="metric">
                  <span>未识别浏览量</span>
                  <strong>{{ format(report.geography.unknown_page_views) }}</strong>
                  <small>含内网、解析失败和无有效 IP</small>
                </div>
              </NGi>
              <NGi>
                <div class="metric">
                  <span>历史未采集浏览量</span>
                  <strong>{{ format(report.geography.not_collected_page_views) }}</strong>
                  <small>上线前没有记录 IP，无法回溯</small>
                </div>
              </NGi>
            </NGrid>
            <NRadioGroup v-model:value="regionLevel" :disabled="loading" size="small" aria-label="地域统计层级">
              <NRadioButton v-for="option in regionOptions" :key="option.value" :value="option.value">
                {{ option.label }}
              </NRadioButton>
            </NRadioGroup>
            <NEmpty v-if="!regions.length" description="所选期间暂无地域访问数据" />
            <NTable v-else size="small" class="data-table">
              <thead>
                <tr>
                  <th>归属地</th>
                  <th>访客</th>
                  <th>浏览次数</th>
                  <th>浏览占比</th>
                  <th>独立 IP</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in regions"
                  :key="`${row.country_code}-${row.country}-${row.province}-${row.city}-${row.status}`"
                >
                  <td>{{ regionName(row) }}</td>
                  <td>{{ format(row.visitors) }}</td>
                  <td>{{ format(row.page_views) }}</td>
                  <td>{{ rate(row.page_views, report.summary.page_views) }}</td>
                  <td>{{ format(row.unique_ips) }}</td>
                </tr>
              </tbody>
            </NTable>
            <p class="help">
              每个层级按访客数展示前 50 项；访客按浏览器、独立 IP
              按地址分别去重，同一访客跨地域访问会出现在多个地域，地域人数不可直接相加。历史未采集与未识别单独列出，不推算归属地。
            </p>
          </NTabPane>
          <NTabPane name="repurchase" tab="复购分析">
            <NAlert type="info" :bordered="false">
              每条成功兑换记录计一次购买，按站内兑换账号识别买家。同账号兑换多个码计多次购买；金额未知，不推算收入。此页使用当前经营口径。
            </NAlert>
            <h2>首购后复购率</h2>
            <div class="cohorts">
              <div v-for="row in report.cohorts" :key="row.days" class="cohort">
                <span>{{ row.days }} 天内再次购买</span>
                <strong>{{ rate(row.repurchased, row.eligible) }}</strong>
                <p>{{ row.repurchased }} 人复购 / {{ row.eligible }} 人已满观察期</p>
                <small>{{ row.observing }} 人观察中 · 区间首购买家 {{ row.first_buyers }} 人</small>
              </div>
            </div>
            <p class="help">
              只计算观察期完整的首购买家；未满观察期的账号不进入分子或分母。分母为 0
              时显示「—」。首购与二购均按兑换成功时间确定。
            </p>
            <h2>商品购买与同商品复购</h2>
            <NEmpty v-if="!report.products.length" description="所选期间暂无购买记录" />
            <NTable v-else size="small" class="data-table">
              <thead>
                <tr>
                  <th>商品</th>
                  <th>类型 / 周期</th>
                  <th>购买次数</th>
                  <th>买家</th>
                  <th>同商品复购买家</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in report.products" :key="`${row.product_code}-${row.billing_cycle}`">
                  <td>{{ row.product_name }}</td>
                  <td>
                    {{ row.product_type === 'membership' ? '会员' : '加油包'
                    }}{{
                      row.billing_cycle === 'monthly' ? ' / 月付' : row.billing_cycle === 'yearly' ? ' / 年付' : ''
                    }}
                  </td>
                  <td>{{ row.purchases }}</td>
                  <td>{{ row.buyers }}</td>
                  <td>{{ row.repeat_buyers }}</td>
                </tr>
              </tbody>
            </NTable>
            <p class="help">
              同商品复购买家：本期购买该商品时，已有同商品历史购买；套餐及月/年周期分别统计。该人数不是固定观察期复购率。
            </p>
            <h2>首次 → 第二次购买</h2>
            <NEmpty v-if="!report.transitions.length" description="尚无第二次购买记录" />
            <NTable v-else size="small" class="data-table">
              <thead>
                <tr>
                  <th>首购商品</th>
                  <th>二购商品</th>
                  <th>用户数</th>
                  <th>平均间隔</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in report.transitions" :key="`${row.from_product}-${row.to_product}`">
                  <td>{{ row.from_product.replace('/monthly', '/月付').replace('/yearly', '/年付') }}</td>
                  <td>{{ row.to_product.replace('/monthly', '/月付').replace('/yearly', '/年付') }}</td>
                  <td>{{ row.users }}</td>
                  <td>{{ row.average_days.toFixed(1) }} 天</td>
                </tr>
              </tbody>
            </NTable>
          </NTabPane>
          <NTabPane name="retention" tab="用户留存">
            <h2>首次观测活跃后的回访</h2>
            <p class="help">
              按账号首次被埋点观测到的有效活跃日分组，查看第 1 / 7 / 30
              个自然日是否回访。上线前行为未知；后台任务自动完成不代表用户回访。仅完整观察日计入分母。
            </p>
            <NEmpty v-if="!report.retention.length" description="尚无登录用户活跃记录，上线后开始积累" />
            <NTable v-else size="small" class="data-table">
              <thead>
                <tr>
                  <th>首次活跃日</th>
                  <th>用户数</th>
                  <th>D1 留存</th>
                  <th>D7 留存</th>
                  <th>D30 留存</th>
                </tr>
              </thead>
              <tbody>
                <tr v-for="row in report.retention" :key="row.date">
                  <td>{{ row.date }}</td>
                  <td>{{ row.users }}</td>
                  <td :class="{ heat: row.eligible_d1 }">
                    {{
                      row.eligible_d1
                        ? `${rate(row.retained_d1, row.eligible_d1)} (${row.retained_d1}/${row.eligible_d1})`
                        : '观察中'
                    }}
                  </td>
                  <td :class="{ heat: row.eligible_d7 }">
                    {{
                      row.eligible_d7
                        ? `${rate(row.retained_d7, row.eligible_d7)} (${row.retained_d7}/${row.eligible_d7})`
                        : '观察中'
                    }}
                  </td>
                  <td :class="{ heat: row.eligible_d30 }">
                    {{
                      row.eligible_d30
                        ? `${rate(row.retained_d30, row.eligible_d30)} (${row.retained_d30}/${row.eligible_d30})`
                        : '观察中'
                    }}
                  </td>
                </tr>
              </tbody>
            </NTable>
          </NTabPane>
          <NTabPane name="quality" tab="数据说明">
            <NDescriptions label-placement="top" :column="2" bordered>
              <NDescriptionsItem label="查询快照（北京时间）">{{ time(report.as_of) }}</NDescriptionsItem>
              <NDescriptionsItem label="当前筛选事件数">{{ format(report.summary.total_events) }}</NDescriptionsItem>
              <NDescriptionsItem label="首次收到行为数据">{{ time(report.collection_started_at) }}</NDescriptionsItem>
              <NDescriptionsItem label="最近收到行为数据">{{ time(report.last_received_at) }}</NDescriptionsItem>
            </NDescriptions>
            <ul class="notes">
              <li>业务购买数据实时查询兑换表，行为数据正常约 5 秒批量上报。</li>
              <li>访客按匿名浏览器去重，活跃和复购按账号去重；区间人数不会简单相加每日人数。</li>
              <li>访问来源使用受限 UTM 来源或来源站点域名，不采集完整 URL、正文、兑换码和令牌。</li>
              <li>开发预览默认不上报。服务端仅接受白名单事件，重复事件 ID 不重复入库。</li>
              <li>本期复购买家、累计复购率和固定天数复购率各自对应不同人群，需结合分母比较。</li>
              <li>购买次数按兑换事实计算，不代表外部平台独立交易笔数；实际金额继续以外部平台为准。</li>
            </ul>
          </NTabPane>
        </NTabs>
      </NCard>
    </template>
    <NEmpty v-else-if="!loading && !error" description="暂无数据" />
  </div>
</template>

<style scoped>
.geo-metrics {
  margin: 20px 0 24px;
}
.geo-metrics + .n-radio-group {
  margin-bottom: 16px;
}
.analytics-page {
  display: flex;
  flex-direction: column;
  gap: 16px;
  width: 100%;
  min-width: 0;
  box-sizing: border-box;
}
.analytics-page > :deep(*) {
  min-width: 0;
}
.analytics-page :deep(.n-card__content) {
  min-width: 0;
}
.analytics-page :deep(.n-tabs-pane-wrapper) {
  min-width: 0;
}
.analytics-page :deep(.n-grid) {
  min-width: 0;
}
.heading {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 20px;
}
.eyebrow {
  font-size: 10px;
  letter-spacing: 0.14em;
  font-weight: 700;
  color: rgb(var(--primary-500-color));
}
h1 {
  font-size: 24px;
  margin: 5px 0 6px;
}
h2 {
  font-size: 16px;
  margin: 24px 0 14px;
}
.heading p,
.help,
.cohort p,
.notes {
  color: var(--n-text-color-3);
  font-size: 12px;
  line-height: 1.8;
}
.heading p {
  margin: 0;
}
.filters {
  display: flex;
  align-items: center;
  flex-wrap: wrap;
  gap: 10px;
  margin-top: 20px;
}
.app-filter {
  width: 145px;
}
.help {
  margin: 12px 0 0;
}
.metric span,
.metric small {
  display: block;
  color: var(--n-text-color-3);
  font-size: 12px;
}
.metric strong {
  display: block;
  font-size: 27px;
  line-height: 1.3;
  margin: 10px 0;
  font-variant-numeric: tabular-nums;
}
.trend {
  height: 340px;
}
.funnel,
.cohorts {
  display: grid;
  grid-template-columns: repeat(3, minmax(0, 1fr));
  gap: 16px;
}
.funnel-step,
.cohort {
  border: 1px solid var(--n-border-color);
  border-radius: 8px;
  padding: 20px;
}
.funnel-step > span,
.cohort > span {
  font-size: 13px;
}
.funnel-step strong,
.cohort strong {
  display: block;
  font-size: 30px;
  margin: 12px 0;
}
.funnel-step small,
.cohort small {
  color: var(--n-text-color-3);
  font-size: 11px;
}
.track {
  height: 6px;
  border-radius: 3px;
  background: var(--n-border-color);
  margin: 16px 0;
}
.track i {
  display: block;
  height: 100%;
  background: #5b63f6;
  border-radius: 3px;
}
.cohort strong {
  color: #12a06a;
}
.cohort p {
  margin: 0 0 6px;
}
.data-table {
  display: block;
  width: 100%;
  max-width: 100%;
  overflow-x: auto;
}
.data-table th,
.data-table td {
  white-space: nowrap;
}
.heat {
  background: rgba(18, 160, 106, 0.08);
  font-variant-numeric: tabular-nums;
}
.notes {
  padding-left: 20px;
}
.notes li {
  margin: 10px 0;
}
@media (max-width: 720px) {
  .heading {
    align-items: flex-start;
    flex-direction: column;
  }
  .funnel,
  .cohorts {
    grid-template-columns: 1fr;
  }
  .trend {
    height: 270px;
  }
  .filters :deep(.n-date-picker) {
    max-width: 160px;
  }
}
</style>
