/*
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');

const DEFAULT_RESOLVED = 'resolved by the default resolver';
const options = (extensions = ['.ts', '.js', '.html']) => ({
    basedir: process.cwd(),
    extensions,
    defaultResolver: () => DEFAULT_RESOLVED,
});

function writeFile(file) {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, '');
}

let originalCwd;
let tmpDir;
let root;

beforeEach(() => {
    originalCwd = process.cwd();
    tmpDir = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'sfdx-lwc-jest-resolver-')));
    root = path.join(tmpDir, 'project');
    fs.mkdirSync(root);
    fs.writeFileSync(
        path.join(root, 'sfdx-project.json'),
        JSON.stringify({
            packageDirectories: [{ path: 'core' }, { path: 'override' }, { path: 'linked' }],
        }),
    );
    const lwc = (pkg) => path.join(root, pkg, 'main', 'default', 'lwc');
    writeFile(path.join(lwc('core'), 'dup', 'dup.js'));
    writeFile(path.join(lwc('override'), 'dup', 'dup.js'));
    writeFile(path.join(lwc('core'), 'htmlOnly', 'htmlOnly.html'));
    writeFile(path.join(lwc('core'), 'both', 'both.ts'));
    writeFile(path.join(lwc('core'), 'both', 'both.js'));
    writeFile(path.join(tmpDir, 'outside', 'lwc', 'shared', 'shared.js'));
    fs.mkdirSync(path.join(root, 'linked', 'main', 'default'), { recursive: true });
    fs.symlinkSync(path.join(tmpDir, 'outside', 'lwc'), lwc('linked'), 'dir');

    process.chdir(root);
    jest.resetModules();
});

afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('resolver c/ components', () => {
    it('resolves each kind of bundle to its file', () => {
        const resolve = require('../src/resolver');
        const core = path.join(root, 'core', 'main', 'default', 'lwc');

        expect({
            dup: resolve('c/dup', options()),
            htmlOnly: resolve('c/htmlOnly', options()),
            shared: resolve('c/shared', options()),
            missing: resolve('c/missing', options()),
        }).toEqual({
            // #252: the last-declared packageDirectory wins.
            dup: path.join(root, 'override', 'main', 'default', 'lwc', 'dup', 'dup.js'),
            htmlOnly: path.join(core, 'htmlOnly', 'htmlOnly.html'),
            // A symlinked lwc folder resolves to the real file.
            shared: path.join(tmpDir, 'outside', 'lwc', 'shared', 'shared.js'),
            missing: DEFAULT_RESOLVED,
        });
    });

    it('caches results per extension order, not per name only', () => {
        const resolve = require('../src/resolver');
        const both = path.join(root, 'core', 'main', 'default', 'lwc', 'both', 'both');

        expect([
            resolve('c/both', options(['.ts', '.js'])),
            resolve('c/both', options(['.js', '.ts'])),
        ]).toEqual([both + '.ts', both + '.js']);
    });

    it('finds a component added after the first lookup, as in watch mode', () => {
        const resolve = require('../src/resolver');
        const added = path.join(root, 'core', 'main', 'default', 'lwc', 'added', 'added.js');

        const before = resolve('c/added', options());
        writeFile(added);

        expect([before, resolve('c/added', options())]).toEqual([DEFAULT_RESOLVED, added]);
    });

    it('stops returning a cached component after its file is deleted, as in watch mode', () => {
        const resolve = require('../src/resolver');
        const override = path.join(root, 'override', 'main', 'default', 'lwc', 'dup', 'dup.js');

        const before = resolve('c/dup', options());
        fs.rmSync(override);

        expect([before, resolve('c/dup', options())]).toEqual([
            override,
            path.join(root, 'core', 'main', 'default', 'lwc', 'dup', 'dup.js'),
        ]);
    });
});
