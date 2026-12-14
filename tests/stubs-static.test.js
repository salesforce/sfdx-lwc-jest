/*
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
'use strict';

const fs = require('fs');
const path = require('path');
const babel = require('@babel/core');

// Components call these as statics (`Toast.show(config, this)`, `LightningModal.open(options)`),
// so the stubs must expose them on the class itself, where `jest.spyOn` can reach them.
function loadStub(name) {
    const file = path.join(__dirname, '../src/lightning-stubs', name, name + '.js');
    const src = fs
        .readFileSync(file, 'utf8')
        .replace(/^import .* from 'lwc';$/m, 'const { LightningElement, api } = lwc;')
        .replace('export default class', 'module.exports = class');
    const { code } = babel.transformSync(src, {
        filename: file,
        babelrc: false,
        configFile: false,
        plugins: [[require.resolve('@babel/plugin-proposal-decorators'), { legacy: true }]],
    });
    const mod = { exports: {} };
    new Function('module', 'lwc', 'jest', code)(
        mod,
        { LightningElement: class {}, api: () => {} },
        jest,
    );
    return mod.exports;
}

test('lightning/toast stub exposes a static show()', () => {
    const Toast = loadStub('toast');
    expect(typeof Toast.show).toBe('function');
    expect(() => jest.spyOn(Toast, 'show')).not.toThrow();
});

test('lightning/modal stub exposes a static open()', () => {
    const Modal = loadStub('modal');
    expect(typeof Modal.open).toBe('function');
    expect(() => jest.spyOn(Modal, 'open')).not.toThrow();
});
