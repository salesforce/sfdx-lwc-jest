/*
 * Copyright (c) 2018, salesforce.com, inc.
 * All rights reserved.
 * SPDX-License-Identifier: MIT
 * For full license text, see the LICENSE file in the repo root or https://opensource.org/licenses/MIT
 */
import { LightningElement, api } from 'lwc';

export default class Modal extends LightningElement {
    static open = jest.fn();

    @api description;
    @api disableClose;
    @api label;
    @api size;

    @api open() {}
}
