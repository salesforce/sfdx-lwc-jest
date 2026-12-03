/*
 * Copyright (c) 2026, Salesforce, Inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
'use strict';

const fs = require('fs');
const path = require('path');

const DEFAULT_RESOLVED = 'resolved by the default resolver';
const options = () => ({
    basedir: process.cwd(),
    extensions: ['.ts', '.js', '.html'],
    defaultResolver: () => DEFAULT_RESOLVED,
});

// The import identifiers in @lwc/jest-transformer's transforms, sorted.
const PLATFORM_IDENTIFIERS = [
    '@label/',
    '@salesforce/accessCheck/',
    '@salesforce/apex',
    '@salesforce/apexContinuation',
    '@salesforce/client/',
    '@salesforce/contentAssetUrl/',
    '@salesforce/customPermission/',
    '@salesforce/featureFlag/',
    '@salesforce/i18n/',
    '@salesforce/komaci/',
    '@salesforce/label/',
    '@salesforce/messageChannel/',
    '@salesforce/resourceUrl/',
    '@salesforce/schema',
    '@salesforce/site/',
    '@salesforce/user/Id',
    '@salesforce/user/isGuest',
    '@salesforce/userPermission/',
];

describe('resolver @salesforce platform modules', () => {
    it('lists the same imports the transformer wraps', () => {
        const transforms = path.join(
            path.dirname(require.resolve('@lwc/jest-transformer')),
            'transforms',
        );
        const identifiers = fs
            .readdirSync(transforms)
            .flatMap((file) => [
                ...fs
                    .readFileSync(path.join(transforms, file), 'utf8')
                    .matchAll(/_IDENTIFIER = '([^']+)'/g),
            ])
            .map(([, identifier]) => identifier)
            .sort();

        // A transformer upgrade that adds or drops one fails here: update PLATFORM_MODULE to match.
        expect(identifiers).toEqual(PLATFORM_IDENTIFIERS);
    });

    it('fails at once with MODULE_NOT_FOUND and no stack frames, for each wrapped import only', () => {
        const resolve = require('../src/resolver');
        const outcome = (id) => {
            try {
                return resolve(id, options());
            } catch (error) {
                return { code: error.code, hasFrames: error.stack.includes('\n    at ') };
            }
        };
        const savedLimit = Error.stackTraceLimit;
        // A prefix gets a module name after it; an exact ID is used as it is.
        const platformIds = PLATFORM_IDENTIFIERS.map((identifier) =>
            identifier.endsWith('/')
                ? identifier + 'Any'
                : identifier.split('/').length === 2
                  ? identifier + '/Any'
                  : identifier,
        );

        expect({
            platform: platformIds.map(outcome),
            // Not wrapped by the transformer: they reach the default resolver.
            other: ['@salesforce/apex', '@salesforce/user/Other', '@salesforce/labelx/a'].map(
                outcome,
            ),
            stackTraceLimit: Error.stackTraceLimit,
        }).toEqual({
            platform: platformIds.map(() => ({ code: 'MODULE_NOT_FOUND', hasFrames: false })),
            other: [DEFAULT_RESOLVED, DEFAULT_RESOLVED, DEFAULT_RESOLVED],
            stackTraceLimit: savedLimit,
        });
    });
});

describe('resolver @salesforce platform modules with a custom lookup', () => {
    it('sends them to the default resolver, which can find local stubs', () => {
        const resolve = require('../src/resolver');
        const id = '@salesforce/apex/AnyController.anyMethod';

        expect([
            resolve(id, { ...options(), paths: ['/project/stubs'] }),
            resolve(id, { ...options(), moduleDirectory: ['node_modules', 'stubs'] }),
        ]).toEqual([DEFAULT_RESOLVED, DEFAULT_RESOLVED]);
    });
});
