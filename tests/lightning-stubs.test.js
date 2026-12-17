/*
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
'use strict';

/**
 * Regression tests for issue #540: the lightning/toast and lightning/modal stubs
 * must expose static show()/open() so components can call and spy on them.
 *
 * Strategy: build a tiny throwaway SFDX project on disk, run this package's own
 * Jest config against it in a child process (exactly as a user's project does),
 * and assert that the project's tests pass.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');
const { spawnSync } = require('child_process');

const REPO_ROOT = path.resolve(__dirname, '..');
const JEST_BIN = path.join(REPO_ROOT, 'node_modules', 'jest', 'bin', 'jest.js');
const CONFIG_MODULE = path.join(REPO_ROOT, 'src', 'config.js');

const COMPONENT_JS = `
import { LightningElement, api } from 'lwc';
import Toast from 'lightning/toast';
import LightningModal from 'lightning/modal';

export default class Notifier extends LightningElement {
    @api
    notify() {
        Toast.show({ label: 'Saved', variant: 'success' }, this);
    }

    @api
    openModal() {
        return LightningModal.open({ label: 'Hello' });
    }
}
`;

const COMPONENT_TEST_JS = `
import { createElement } from 'lwc';
import Toast from 'lightning/toast';
import LightningModal from 'lightning/modal';
import Notifier from 'c/notifier';

it('spies on the static Toast.show()', () => {
    const spy = jest.spyOn(Toast, 'show');
    const element = createElement('c-notifier', { is: Notifier });
    document.body.appendChild(element);
    element.notify();
    expect(spy).toHaveBeenCalled();
});

it('spies on the static LightningModal.open()', () => {
    const spy = jest.spyOn(LightningModal, 'open');
    const element = createElement('c-notifier', { is: Notifier });
    document.body.appendChild(element);
    element.openModal();
    expect(spy).toHaveBeenCalled();
});
`;

/** Create a temporary SFDX project containing the notifier component and its test. */
function createTempProject() {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'sfdx-lwc-jest-stubs-'));
    const componentDir = path.join(tmpDir, 'force-app', 'main', 'default', 'lwc', 'notifier');
    fs.mkdirSync(path.join(componentDir, '__tests__'), { recursive: true });

    fs.writeFileSync(
        path.join(tmpDir, 'sfdx-project.json'),
        JSON.stringify({ packageDirectories: [{ path: 'force-app', default: true }] }),
    );
    fs.writeFileSync(
        path.join(tmpDir, 'jest.config.js'),
        `const { jestConfig } = require(${JSON.stringify(CONFIG_MODULE)});\n` +
            'module.exports = { ...jestConfig };\n',
    );
    fs.writeFileSync(path.join(componentDir, 'notifier.js'), COMPONENT_JS);
    fs.writeFileSync(path.join(componentDir, 'notifier.html'), '<template></template>\n');
    fs.writeFileSync(path.join(componentDir, '__tests__', 'notifier.test.js'), COMPONENT_TEST_JS);

    return tmpDir;
}

describe('lightning/toast and lightning/modal stubs', () => {
    let tmpDir;

    beforeAll(() => {
        tmpDir = createTempProject();
    });

    afterAll(() => {
        fs.rmSync(tmpDir, { recursive: true, force: true });
    });

    test('static Toast.show() and LightningModal.open() can be spied on (#540)', () => {
        const result = spawnSync(
            process.execPath,
            [
                JEST_BIN,
                '--config',
                path.join(tmpDir, 'jest.config.js'),
                '--rootDir',
                tmpDir,
                '--json',
            ],
            { cwd: tmpDir, encoding: 'utf8' },
        );
        // --json prints a machine-readable summary to stdout, so the check does not
        // depend on terminal colors or the exact spacing of Jest's text report.
        const summary = JSON.parse(result.stdout);

        expect(summary.numPassedTests).toBe(2);
        expect(summary.numFailedTests).toBe(0);
        expect(result.status).toBe(0);
    }, 60000);
});
