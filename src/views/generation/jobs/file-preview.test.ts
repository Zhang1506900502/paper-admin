import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { transpileModule, ScriptTarget, ModuleKind } from 'typescript';
import { h, reactive, ref } from 'vue';
import { parse } from 'vue/compiler-sfc';
import { sanitizeDownloadBlob, sanitizePreviewBlob } from '../../../utils/safe-url';

const { descriptor } = parse(readFileSync(new URL('./index.vue', import.meta.url), 'utf8'));
const source = transpileModule(descriptor.scriptSetup!.content.replace(/^import .*$/gm, ''), {
  compilerOptions: { target: ScriptTarget.ES2022, module: ModuleKind.ESNext }
}).outputText;

function fixture(readFile: (id: string, kind: string, signal?: AbortSignal) => Promise<unknown>) {
  const revoked: string[] = [];
  let created = 0;
  const dependencies = {
    h,
    reactive,
    ref,
    watch() {},
    onBeforeUnmount() {},
    defineOptions() {},
    NButton: 'button',
    NSpace: 'div',
    NTag: 'span',
    useAuthStore: () => ({ userInfo: { buttons: ['job:read'] } }),
    fetchGenerationJobs: async () => ({ data: { items: [], total: 0 } }),
    fetchGenerationJobFile: readFile,
    sanitizePreviewBlob,
    sanitizeDownloadBlob,
    URL: { createObjectURL: () => `blob:preview-${++created}`, revokeObjectURL: (url: string) => revoked.push(url) }
  };
  const component = new Function(
    ...Object.keys(dependencies),
    `${source}\nreturn { openPreview, clearPreview, canPreview, previewUrl, previewKind, previewText, previewError, previewLoading, previewVisible }`
  )(...Object.values(dependencies));
  return { ...component, revoked, created: () => created };
}

const row = (id: string, status = 'completed', fileId = id) => ({
  job_id: id,
  file_id: fileId,
  file_name: `${id}.docx`,
  status
});

test('only completed jobs with saved files allow preview', () => {
  const view = fixture(async () => ({ data: new Blob(['%PDF-']) }));
  for (const status of ['completed', 'success', 'partial_success'])
    assert.equal(view.canPreview(row('job', status)), true);
  for (const status of ['queued', 'running', 'materializing', 'failed'])
    assert.equal(view.canPreview(row('job', status)), false);
  assert.equal(view.canPreview(row('job', 'completed', '')), false);
});

test('opening another preview cancels the old request and stale responses never replace the current file', async () => {
  const pending = new Map<string, { resolve: (result: unknown) => void; signal?: AbortSignal }>();
  const view = fixture((id, kind, signal) => {
    assert.equal(kind, 'preview');
    return new Promise(resolve => pending.set(id, { resolve, signal }));
  });
  const first = view.openPreview(row('first'));
  const second = view.openPreview(row('second'));
  assert.equal(pending.get('first')!.signal!.aborted, true);
  pending.get('second')!.resolve({ data: new Blob(['%PDF-new'], { type: 'application/pdf' }), error: null });
  await second;
  assert.equal(view.previewUrl.value, 'blob:preview-1');
  pending.get('first')!.resolve({ data: new Blob(['%PDF-old'], { type: 'application/pdf' }), error: null });
  await first;
  assert.equal(view.created(), 1);
  assert.equal(view.previewUrl.value, 'blob:preview-1');
  view.clearPreview();
  assert.deepEqual(view.revoked, ['blob:preview-1']);
  assert.equal(view.previewUrl.value, '');
});

test('JSON errors from file endpoints are shown instead of opening a broken preview', async () => {
  for (const data of [
    { code: -1, msg: '生成文件不存在或已删除' },
    new Blob(['{"code":-1,"msg":"生成文件不存在或已删除"}'], { type: 'application/json' })
  ]) {
    const view = fixture(async () => ({ data, error: null }));
    await view.openPreview(row('missing'));
    assert.equal(view.previewError.value, '生成文件不存在或已删除');
    assert.equal(view.previewLoading.value, false);
    assert.equal(view.created(), 0);
  }
});

test('closing the preview cancels pending work and leaves no object URL', async () => {
  let finish!: (value: unknown) => void;
  let signal!: AbortSignal;
  const view = fixture((_id, _kind, abort) => {
    signal = abort!;
    return new Promise(resolve => {
      finish = resolve;
    });
  });
  const pending = view.openPreview(row('job'));
  view.previewVisible.value = false;
  view.clearPreview();
  assert.equal(signal.aborted, true);
  finish({ data: new Blob(['%PDF-']), error: null });
  await pending;
  assert.equal(view.created(), 0);
  assert.equal(view.previewLoading.value, false);
});

test('active HTML/SVG/XHTML and spoofed PDF blobs are rejected before creating an object URL', async () => {
  const maliciousPayloads = [
    new Blob(['<script>alert(1)</script>'], { type: 'text/html' }),
    new Blob(['<svg onload=alert(1)></svg>'], { type: 'image/svg+xml' }),
    new Blob(['<html xmlns="http://www.w3.org/1999/xhtml"><script>alert(1)</script></html>'], {
      type: 'application/xhtml+xml'
    }),
    new Blob(['<html>not really a pdf</html>'], { type: 'application/pdf' })
  ];
  for (const payload of maliciousPayloads) {
    const view = fixture(async () => ({ data: payload, error: null }));
    await view.openPreview(row('xss'));
    assert.ok(view.previewError.value.length > 0);
    assert.equal(view.previewUrl.value, '');
    assert.equal(view.created(), 0);
  }
});
