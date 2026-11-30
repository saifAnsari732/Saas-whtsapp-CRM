import { describe, it, expect, beforeEach } from 'vitest';
import { getSessionPaths, cleanUserSession, getStatus } from './baileys';
import fs from 'fs';
import path from 'path';
import os from 'os';

describe('Baileys Coexistence Session & QR Paths', () => {
  const testUserId = 'test-coex-user-unit-456';

  beforeEach(() => {
    cleanUserSession(testUserId);
  });

  it('should generate secure tmpdir session paths avoiding read-only EROFS errors', () => {
    const paths = getSessionPaths(testUserId);
    const expectedBase = process.env.TMPDIR || os.tmpdir();

    expect(paths.authFolder).toContain(expectedBase);
    expect(paths.authFolder).toContain(`baileys_auth_info_${testUserId}`);
    expect(paths.backupFolder).toContain(`baileys_auth_info_backup_${testUserId}`);
    expect(paths.storeFile).toContain(`baileys_store_${testUserId}.json`);
    expect(paths.qrFile).toContain(`baileys_qr_${testUserId}.txt`);
  });

  it('should cleanly remove memory state, session locks and disk files on cleanUserSession', () => {
    const paths = getSessionPaths(testUserId);

    // Create dummy files
    fs.mkdirSync(paths.authFolder, { recursive: true });
    fs.writeFileSync(paths.storeFile, JSON.stringify({ chats: {} }));
    fs.writeFileSync(paths.qrFile, 'test-qr-code-content');

    expect(fs.existsSync(paths.authFolder)).toBe(true);
    expect(fs.existsSync(paths.storeFile)).toBe(true);
    expect(fs.existsSync(paths.qrFile)).toBe(true);

    cleanUserSession(testUserId);

    expect(fs.existsSync(paths.authFolder)).toBe(false);
    expect(fs.existsSync(paths.storeFile)).toBe(false);
    expect(fs.existsSync(paths.qrFile)).toBe(false);

    const status = getStatus(testUserId);
    expect(status.status).toBe('disconnected');
    expect(status.qr).toBeNull();
  });

  it('should retrieve cached QR code from disk file if available', () => {
    const paths = getSessionPaths(testUserId);
    const mockQr = '2@MOCK_QR_CODE_DATA_FOR_TESTING==';
    fs.writeFileSync(paths.qrFile, mockQr, 'utf-8');

    const status = getStatus(testUserId);
    expect(status.status).toBe('waiting_scan');
    expect(status.qr).toBe(mockQr);

    cleanUserSession(testUserId);
  });
});
