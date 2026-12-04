/*
 * Copyright (c) 2018, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
'use strict';

jest.mock('../src/utils/project');
const resolver = require('../src/resolver');

test('resolves lwc to the CommonJS build of @lwc/engine-dom', () => {
    const resolved = resolver('lwc', {});
    expect(resolved).toBe(require.resolve('@lwc/engine-dom/dist/index.cjs'));
});
