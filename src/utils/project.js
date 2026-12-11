/*
 * Copyright (c) 2018, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
'use strict';

const fs = require('fs');
const path = require('path');
const fg = require('fast-glob');

const PROJECT_ROOT = fs.realpathSync(process.cwd());

// Set by the Jest parent so each worker does not search the project again when it starts.
// Holds { root, paths }: the project root and its lwc folders, relative to the root.
const MODULE_PATHS_ENV = 'SFDX_LWC_JEST_MODULE_PATHS';

let PATHS = [];

function getSfdxProjectJson() {
    const sfdxProjectJson = path.join(PROJECT_ROOT, 'sfdx-project.json');

    if (!fs.existsSync(sfdxProjectJson)) {
        throw new Error(
            'Could not find sfdx-project.json. Make sure `lwc-jest` is run from project root',
        );
    }

    return require(sfdxProjectJson);
}

// get relative path to 'lwc' directory from project root
// If jest is running in watch mode, caching the paths means that new modules will not be detected which might cause tests to fail.
function getModulePaths() {
    if (PATHS.length > 0) return PATHS;
    const shared = readSharedPaths();
    if (shared) {
        PATHS = shared;
        return PATHS;
    }
    // Use .slice() to avoid mutating the cached array returned by require(), then
    // reverse so that directories listed later in packageDirectories take precedence
    // over earlier ones – matching Salesforce's source-push override behaviour
    // where the last-defined package wins when component names collide (issue #252).
    const packageDirectories = getSfdxProjectJson().packageDirectories.slice().reverse();
    const projectPaths = packageDirectories.map((entry) => `${entry.path}/**/lwc`);
    PATHS = fg.sync(projectPaths, { onlyDirectories: true });
    return PATHS;
}

// Only a Jest worker reads the value, so the parent always searches and a stale value cannot stick.
// A child Jest run in another project inherits the value; its root differs, so it searches again.
function readSharedPaths() {
    if (!process.env.JEST_WORKER_ID || !process.env[MODULE_PATHS_ENV]) {
        return undefined;
    }
    try {
        const shared = JSON.parse(process.env[MODULE_PATHS_ENV]);
        return shared.root === PROJECT_ROOT ? shared.paths : undefined;
    } catch {
        return undefined;
    }
}

/**
 * Shares the lwc folders with Jest workers through the environment.
 */
function shareModulePaths() {
    process.env[MODULE_PATHS_ENV] = JSON.stringify({
        root: PROJECT_ROOT,
        paths: getModulePaths(),
    });
}

module.exports = {
    PROJECT_ROOT,
    shareModulePaths,
    getSfdxProjectJson,
    getModulePaths,
};
