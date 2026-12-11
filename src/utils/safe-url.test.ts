import assert from 'node:assert/strict';
import test from 'node:test';
import { isSafeRedirectPath, sanitizeDownloadBlob, sanitizePreviewBlob, toSafeHttpUrl } from './safe-url';

test('toSafeHttpUrl allows http/https and rejects dangerous schemes or userinfo', () => {
  assert.equal(toSafeHttpUrl('https://logicpaw.com/activities?id=1'), 'https://logicpaw.com/activities?id=1');
  assert.equal(toSafeHttpUrl('http://example.com/path'), 'http://example.com/path');
  assert.equal(toSafeHttpUrl('javascript:alert(1)'), '');
  assert.equal(toSafeHttpUrl('JAVASCRIPT:alert(1)'), '');
  assert.equal(toSafeHttpUrl('data:text/html,<script>alert(1)</script>'), '');
  assert.equal(toSafeHttpUrl('vbscript:msgbox(1)'), '');
  assert.equal(toSafeHttpUrl('blob:https://logicpaw.com/123'), '');
  assert.equal(toSafeHttpUrl('https://user:pass@logicpaw.com/'), '');
  assert.equal(toSafeHttpUrl('/relative/path'), '');
  assert.equal(toSafeHttpUrl(''), '');
});

test('isSafeRedirectPath rejects protocol-relative, login loop, iframe-page, and external URLs', () => {
  assert.equal(isSafeRedirectPath('/home'), true);
  assert.equal(isSafeRedirectPath('/generation-jobs?page=2'), true);
  assert.equal(isSafeRedirectPath('//evil.com'), false);
  assert.equal(isSafeRedirectPath('/\\evil.com'), false);
  assert.equal(isSafeRedirectPath('https://evil.com'), false);
  assert.equal(isSafeRedirectPath('/login'), false);
  assert.equal(isSafeRedirectPath('/login/pwd-login?redirect=/home'), false);
  assert.equal(isSafeRedirectPath('/iframe-page/https%3A%2F%2Fevil.com'), false);
  assert.equal(isSafeRedirectPath('/home\r\nInjected: 1'), false);
  assert.equal(isSafeRedirectPath(undefined), false);
});

test('sanitizePreviewBlob validates allowlisted MIME types and %PDF- magic header', async () => {
  const validPdf = await sanitizePreviewBlob(
    new Blob(['%PDF-1.7\ncontent'], { type: 'application/pdf; charset=utf-8' })
  );
  assert.equal(validPdf.kind, 'pdf');
  assert.equal(validPdf.mimeType, 'application/pdf');
  assert.equal(validPdf.blob.type, 'application/pdf');

  const validText = await sanitizePreviewBlob(new Blob(['hello'], { type: 'text/plain' }));
  assert.equal(validText.kind, 'text');

  const validPng = await sanitizePreviewBlob(
    new Blob([new Uint8Array([0x89, 0x50, 0x4e, 0x47])], { type: 'image/png' })
  );
  assert.equal(validPng.kind, 'image');

  for (const bad of [
    new Blob(['<script>alert(1)</script>'], { type: 'text/html' }),
    new Blob(['<svg onload=alert(1)/>'], { type: 'image/svg+xml' }),
    new Blob(['<html/>'], { type: 'application/xhtml+xml' }),
    new Blob(['<html>fake pdf</html>'], { type: 'application/pdf' }),
    new Blob(['plain binary'], { type: 'application/octet-stream' })
  ]) {
    await assert.rejects(() => sanitizePreviewBlob(bad));
  }
});

test('sanitizeDownloadBlob neutralizes active HTML/SVG/XHTML MIME types', () => {
  assert.equal(sanitizeDownloadBlob(new Blob(['<html/>'], { type: 'text/html' })).type, 'application/octet-stream');
  assert.equal(sanitizeDownloadBlob(new Blob(['<svg/>'], { type: 'image/svg+xml' })).type, 'application/octet-stream');
  const docx = new Blob(['PK\x03\x04'], {
    type: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  });
  assert.equal(sanitizeDownloadBlob(docx).type, docx.type);
});
