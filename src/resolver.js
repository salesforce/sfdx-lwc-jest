/*
 * Copyright (c) 2018, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
'use strict';

const fs = require('fs');
const path = require('path');
const lwcResolver = require('@lwc/jest-resolver');

const { PROJECT_ROOT, getModulePaths } = require('./utils/project.js');

const { getInfoFromId } = require('./utils/module.js');

const DEFAULT_NAMESPACE = 'c';

// The imports @lwc/jest-transformer wraps in a try/catch with a fallback. No file exists for them.
const PLATFORM_MODULE =
    /^(?:@salesforce\/(?:(?:accessCheck|apex|apexContinuation|client|contentAssetUrl|customPermission|featureFlag|i18n|komaci|label|messageChannel|resourceUrl|schema|site|userPermission)\/|user\/(?:Id|isGuest)$)|@label\/)/;

// Without a stack: the transformer catches the error and nothing reads its stack.
function moduleNotFound(modulePath) {
    const stackTraceLimit = Error.stackTraceLimit;
    Error.stackTraceLimit = 0;
    const error = new Error(`Cannot find module '${modulePath}'`);
    Error.stackTraceLimit = stackTraceLimit;
    error.code = 'MODULE_NOT_FOUND';
    return error;
}

function isFile(file) {
    let result;

    try {
        const stat = fs.statSync(file);
        result = stat.isFile() || stat.isFIFO();
    } catch (e) {
        if (!(e && e.code === 'ENOENT')) {
            throw e;
        }
        result = false;
    }

    return result;
}

function resolveAsFile(name, extensions) {
    if (isFile(name)) {
        return name;
    }

    for (let i = 0; i < extensions.length; i++) {
        const file = name + extensions[i];
        if (isFile(file)) {
            return file;
        }
    }

    return undefined;
}

let componentFolders;
let componentIndex;
const resolvedComponents = new Map();

// Maps each component name to the lwc folders that hold it, in getModulePaths() order.
function buildComponentIndex() {
    const index = new Map();
    for (const folder of componentFolders) {
        for (const name of fs.readdirSync(folder)) {
            if (!index.has(name)) {
                index.set(name, []);
            }
            index.get(name).push(folder);
        }
    }
    return index;
}

function findComponent(name, extensions, folders) {
    for (const folder of folders) {
        const file = resolveAsFile(path.join(folder, name, name), extensions);
        if (file) {
            return fs.realpathSync(file);
        }
    }
}

function getComponent(name, extensions) {
    const key = `${name}|${extensions.join('|')}`;
    const cached = resolvedComponents.get(key);
    // One stat keeps watch mode right when a cached file is deleted or moved.
    if (cached && isFile(cached)) {
        return cached;
    }
    componentFolders ??= getModulePaths().map((modulePath) => path.join(PROJECT_ROOT, modulePath));
    componentIndex ??= buildComponentIndex();
    // A miss scans every folder, so a component added after the index was built (watch mode) is still found.
    const file =
        findComponent(name, extensions, componentIndex.get(name) ?? []) ??
        findComponent(name, extensions, componentFolders);
    if (file) {
        resolvedComponents.set(key, file);
    }
    return file;
}

function getLightningMock(modulePath) {
    const p = path.join(__dirname, 'lightning-stubs', modulePath);
    if (fs.existsSync(p)) {
        return path.join(p, modulePath + '.js');
    }
}

function getModule(modulePath, options) {
    const { ns, name } = getInfoFromId(modulePath);

    if (ns === 'lightning') {
        return getLightningMock(name);
    }

    if (ns === DEFAULT_NAMESPACE) {
        return getComponent(name, [...options.extensions, '.css']);
    }
}

// A custom lookup can hold local stubs for these imports, so only the default lookup fails fast.
function usesDefaultLookup({ paths, moduleDirectory }) {
    return (
        !paths?.length && (moduleDirectory ?? ['node_modules']).every((d) => d === 'node_modules')
    );
}

module.exports = function (modulePath, options) {
    if (PLATFORM_MODULE.test(modulePath) && usesDefaultLookup(options)) {
        throw moduleNotFound(modulePath);
    }
    if (modulePath === 'lwc') {
        // Since LWC 9, @lwc/engine-dom's main entry is ESM; Jest needs the CommonJS build.
        return require.resolve('@lwc/engine-dom/dist/index.cjs');
    }
    return getModule(modulePath, options) || lwcResolver.apply(null, arguments);
};
