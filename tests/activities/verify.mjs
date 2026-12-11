import assert from 'node:assert/strict';
import { mkdir } from 'node:fs/promises';
const { chromium } = await import(process.env.PLAYWRIGHT_MODULE_PATH || 'playwright');
const browser = await chromium.launch({
  headless: true,
  ...(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {})
});
const context = await browser.newContext({ viewport: { width: 1500, height: 1000 } }),
  page = await context.newPage(),
  errors = [];
page.on('pageerror', e => errors.push(e.message));
const out = process.env.ACTIVITY_SCREENSHOTS || '/tmp/activity-ui-check';
await mkdir(out, { recursive: true });
let role = 'operator',
  saved = null,
  published = 0,
  reviewed = 0;
const config = {
  id: 1,
  revision: 2,
  name: '校园邀请计划',
  kind: 'invite',
  title: '邀请同学，一起开启创作',
  description: '邀请好友注册并完成有效生成，双方获得字符奖励。',
  rules: '每个新用户限参与一次，奖励到账后 30 天有效。',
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
  sort_order: 0
};
const activities = [
  {
    id: 1,
    status: 'published',
    version: 1,
    revision: 2,
    config,
    spent_chars: 14000,
    participants: 3,
    updated_at: '2026-10-23T04:00:00Z'
  }
];
const record = {
  id: 1,
  activity_id: 1,
  activity_name: '加微信领字符',
  version: 1,
  user_id: 11,
  username: 'student@example.invalid',
  inviter_id: 0,
  inviter_name: '',
  channel_name: '微信公众号',
  status: 'pending',
  note: '微信昵称：校园写作者',
  reason: '',
  reward_chars: 5000,
  invitee_chars: 0,
  created_at: '2026-10-23T04:00:00Z',
  issued_at: ''
};
const empty = () => ({
  activities: [],
  channels: [],
  records: [],
  promoters: [],
  links: [],
  summary: {
    published: 1,
    participants: 3,
    pending: 1,
    issued: 2,
    failed: 0,
    granted_chars: 14000,
    remaining_chars: 986000
  },
  total: 0,
  message: ''
});
const reply = (route, data) =>
  route.fulfill({ contentType: 'application/json', body: JSON.stringify({ code: 0, data }) });
await page.addInitScript(() => localStorage.setItem('LOGICCAT_ADMIN_token', JSON.stringify('activity-ui-test')));
await page.route('**/api/admin/v1/**', async route => {
  const raw = new URL(route.request().url()).pathname,
    path = raw.slice(raw.indexOf('/api/admin/v1')),
    method = route.request().method(),
    data = empty();
  if (path === '/api/admin/v1/auth/info')
    return reply(route, {
      user_id: 'ui-admin',
      username: '活动运营',
      roles: ['R_ADMIN'],
      buttons:
        role === 'operator'
          ? ['activity:read', 'activity:write', 'activity:publish', 'promotion:review', 'reward:approve']
          : ['orders:read'],
      role_code: role
    });
  if (path === '/api/admin/v1/activities' && method === 'GET')
    return reply(route, { ...data, activities, total: activities.length });
  if (path === '/api/admin/v1/activities' && method === 'POST') {
    saved = route.request().postDataJSON();
    return reply(route, data);
  }
  if (path.endsWith('/status')) {
    assert.equal(route.request().postDataJSON().revision, 2);
    published++;
    return reply(route, data);
  }
  if (path.endsWith('/records')) return reply(route, { ...data, records: [record], total: 1 });
  if (path.endsWith('/review')) {
    reviewed++;
    assert.equal(route.request().postDataJSON().status, 'approved');
    record.status = 'ready';
    return reply(route, data);
  }
  if (path.endsWith('/channels'))
    return reply(route, {
      ...data,
      channels: [
        {
          id: 1,
          name: '微信公众号',
          url: 'https://example.invalid',
          qr_url: '',
          description: '活动资讯与使用交流',
          enabled: true,
          sort_order: 0
        }
      ]
    });
  return reply(route, data);
});
try {
  const base = process.env.ACTIVITY_ADMIN_URL || 'http://127.0.0.1:5193';
  await page.goto(`${base}/activities/list`);
  await page.getByRole('heading', { name: '活动列表', exact: true }).waitFor();
  await page.getByRole('button', { name: '配置 / 预览', exact: true }).click();
  await page.getByText('展示内容', { exact: true }).waitFor();
  const titleInput = page.locator('.n-form-item').filter({ hasText: '展示标题' }).locator('input');
  await titleInput.fill('秋季校园邀请计划');
  assert.equal(await titleInput.inputValue(), '秋季校园邀请计划');
  await page.getByText('规则与预算', { exact: true }).click();
  await page.getByText('新用户奖励字符', { exact: true }).waitFor();
  await page.getByText('用户端预览', { exact: true }).click();
  await page.getByRole('heading', { name: '秋季校园邀请计划', exact: true }).waitFor();
  await page.screenshot({ path: `${out}/admin-activity-preview.png` });
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await page.getByText('活动草稿已保存，发布后生效', { exact: true }).waitFor();
  assert.equal(saved.title, '秋季校园邀请计划');
  assert.equal(saved.revision, 2);
  await page.getByRole('button', { name: '发布新版本', exact: true }).click();
  await page.getByRole('button', { name: '确认', exact: true }).click();
  await page.getByText('活动状态已更新', { exact: true }).waitFor();
  assert.equal(published, 1);
  await page.screenshot({ path: `${out}/admin-activity-list.png` });
  await page.goto(`${base}/activities/records`);
  await page.getByRole('button', { name: '通过并发奖', exact: true }).waitFor();
  await page.getByRole('button', { name: '通过并发奖', exact: true }).click();
  await page.getByRole('button', { name: '确认处理', exact: true }).click();
  await page.getByText('处理成功', { exact: true }).waitFor();
  assert.equal(reviewed, 1);
  await page.goto(`${base}/activities/channels`);
  await page.getByRole('heading', { name: '推广渠道', exact: true }).waitFor();
  await page.getByRole('button', { name: '编辑渠道', exact: true }).click();
  await page.locator('.n-form-item').filter({ hasText: '渠道名称' }).locator('input').fill('校园公众号');
  await page.getByRole('button', { name: '取消', exact: true }).click();
  await page.goto(`${base}/activities/overview`);
  await page.getByRole('heading', { name: '活动总览', exact: true }).waitFor();
  await page.screenshot({ path: `${out}/admin-overview.png` });
  await page.goto(`${base}/activities/list`);
  await page.getByRole('button', { name: '创建活动', exact: true }).click();
  await page.getByRole('button', { name: '使用推广大使招募模板', exact: true }).click();
  await page
    .locator('.n-form-item')
    .filter({ hasText: '适合谁申请' })
    .locator('textarea')
    .fill('真实体验产品的在校学生');
  await page.getByText('用户端预览', { exact: true }).click();
  await page.getByRole('heading', { name: '分享好工具，赚取你的创作额度', exact: true }).waitFor();
  await page.getByText('示例：10 位有效邀请 × 5,000 = 50,000 字符；不代表保底收益。', { exact: true }).waitFor();
  await page.screenshot({ path: `${out}/admin-recruitment-preview.png` });
  await page.getByRole('button', { name: '保存草稿', exact: true }).click();
  await page.getByText('活动草稿已保存，发布后生效', { exact: true }).waitFor();
  assert.equal(saved.kind, 'ambassador');
  assert.equal(saved.reward_chars, 5000);
  assert.equal(saved.invitee_chars, 2000);
  assert.equal(saved.floating_entry, true);
  assert.equal(saved.home_hidden, false);
  assert.equal(saved.ambassador_audience, '真实体验产品的在校学生');
  role = 'finance';
  await page.reload();
  await page.getByText('活动管理', { exact: true }).waitFor({ state: 'hidden' });
  assert.equal(errors.length, 0, errors.join('\n'));
  console.log(
    'Activity admin: menu, editable input, preview, draft, publishing, review and finance permissions passed.'
  );
} finally {
  await context.close();
  await browser.close();
}
