/*
 * Copyright (c) 2025, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { LightningElement, api } from 'lwc';

export default class Toast extends LightningElement {
    static show = jest.fn();

    @api label;
    @api labelLinks;
    @api message;
    @api messageLinks;
    @api mode;
    @api variant;
    @api focus() {}
    @api show() {}
}
