/*
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
'use strict';

/**
 * Resolving `c/` modules from a real SFDX project, including CSS-only modules.
 *
 * `@import "c/cssLibrary";` in a component's CSS compiles to
 * `import stylesheet0 from "c/cssLibrary";`. The resolver must find
 * `lwc/cssLibrary/cssLibrary.css`, even though Jest's moduleFileExtensions
 * don't include `.css` (salesforce/lwc-test#266).
 *
 * This uses a real temp project instead of mocking ../src/utils/project,
 * because the resolver looks for real files on disk.
 */

const fs = require('fs');
const os = require('os');
const path = require('path');

const LWC_DIR = path.join('force-app', 'main', 'default', 'lwc');

/** Create a temp SFDX project with the given files under its lwc folder. */
function createTempProject(files) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'sfdx-lwc-jest-test-'));

    fs.writeFileSync(
        path.join(dir, 'sfdx-project.json'),
        JSON.stringify({ packageDirectories: [{ path: 'force-app', default: true }] }),
    );

    for (const [file, content] of Object.entries(files)) {
        const filePath = path.join(dir, LWC_DIR, file);
        fs.mkdirSync(path.dirname(filePath), { recursive: true });
        fs.writeFileSync(filePath, content);
    }

    return dir;
}

let originalCwd;
let tmpDir;
let resolver;

beforeEach(() => {
    originalCwd = process.cwd();
    tmpDir = createTempProject({
        'cssLibrary/cssLibrary.css': '.shared { color: red; }\n',
        'jsModule/jsModule.js': 'export default {};\n',
        'both/both.js': 'export default {};\n',
        'both/both.css': '.both { color: green; }\n',
    });

    // PROJECT_ROOT is read from the cwd when the resolver is first required.
    process.chdir(tmpDir);
    jest.resetModules();
    resolver = require('../src/resolver');
});

afterEach(() => {
    process.chdir(originalCwd);
    fs.rmSync(tmpDir, { recursive: true, force: true });
});

/** Resolve `id` with options shaped like the ones Jest passes to a custom resolver. */
function resolve(id) {
    return resolver(id, {
        basedir: path.join(tmpDir, LWC_DIR, 'consumer'),
        extensions: ['.ts', '.js', '.html'],
        defaultResolver: (request) => {
            throw new Error(`Cannot find module '${request}'`);
        },
    });
}

function projectFile(file) {
    return fs.realpathSync(path.join(tmpDir, LWC_DIR, file));
}

describe('resolving c/ modules', () => {
    it('resolves a CSS-only module, as imported by @import "c/cssLibrary"', () => {
        expect(resolve('c/cssLibrary')).toBe(projectFile('cssLibrary/cssLibrary.css'));
    });

    it('still resolves a JS module to its .js file', () => {
        expect(resolve('c/jsModule')).toBe(projectFile('jsModule/jsModule.js'));
    });

    it('prefers the .js file when a module has both .js and .css', () => {
        expect(resolve('c/both')).toBe(projectFile('both/both.js'));
    });
});
