/*
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
'use strict';

/**
 * Components call `Toast.show(config, this)` and `LightningModal.open(options)` as statics,
 * so the stubs must expose them on the class itself, as jest mocks a test can assert on.
 *
 * This runs a consumer test in a temp SFDX project with the jest config sfdx-lwc-jest ships,
 * so `lightning/toast` and `lightning/modal` load through the real resolver and transformer.
 * It runs the sfdx-lwc-jest binary from the project root, as a consumer does.
 */

const child_process = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const CONSUMER_TEST = `
import Toast from 'lightning/toast';
import LightningModal from 'lightning/modal';

test('Toast.show is a static jest mock', () => {
    expect(jest.isMockFunction(Toast.show)).toBe(true);
    Toast.show({ label: 'Saved' });
    expect(Toast.show).toHaveBeenCalledWith({ label: 'Saved' });
});

test('LightningModal.open is a static jest mock', () => {
    expect(jest.isMockFunction(LightningModal.open)).toBe(true);
    LightningModal.open({ size: 'small' });
    expect(LightningModal.open).toHaveBeenCalledWith({ size: 'small' });
});
`;

let tmpDir;

beforeEach(() => {
    tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sfdx-lwc-jest-test-'));
    fs.writeFileSync(
        path.join(tmpDir, 'sfdx-project.json'),
        JSON.stringify({ packageDirectories: [{ path: 'force-app', default: true }] }),
    );
    const testDir = path.join(tmpDir, 'force-app', 'main', 'default', 'lwc', 'probe', '__tests__');
    fs.mkdirSync(testDir, { recursive: true });
    fs.writeFileSync(path.join(testDir, 'probe.test.js'), CONSUMER_TEST);
});

afterEach(() => {
    fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('lightning/toast and lightning/modal stubs expose static jest mocks', () => {
    const bin = path.join(__dirname, '../bin/sfdx-lwc-jest');
    const { status, stderr } = child_process.spawnSync(process.execPath, [bin], {
        cwd: tmpDir,
        encoding: 'utf8',
        env: { ...process.env, CI: 'true', FORCE_COLOR: '0' },
        timeout: 60000,
    });

    expect(stderr).toMatch(/Tests:\s+2 passed, 2 total/);
    expect(status).toBe(0);
}, 70000);
