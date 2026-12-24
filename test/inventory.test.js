'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const inventory = require('../lib/inventory');
const orders = require('../lib/orders');

function product(stock, reserved) {
  return { id: 7, sku: 'TEST-007', name: 'Test item', hsn: '1006', price: 10, stock, reserved };
}

// Matches the line-item snapshot constructed by routes/orders.js.
function orderItem(qty) {
  return { id: 7, sku: 'TEST-007', name: 'Test item', hsn: '1006', price: 10, qty };
}

test('FIX EXPECTATION: qty 1 is allowed when sellable stock is 1', function () {
  assert.deepEqual(inventory.check([product(1, 0)], [orderItem(1)]), { ok: true });
});

test('CURRENT BEHAVIOUR: qty 2 is rejected when sellable stock is 1', function () {
  const result = inventory.check([product(1, 0)], [orderItem(2)]);
  assert.equal(result.ok, false);
});

test('CURRENT BEHAVIOUR: qty 0 is accepted when sellable stock is 1', function () {
  assert.deepEqual(inventory.check([product(1, 0)], [orderItem(0)]), { ok: true });
});

test('FIX EXPECTATION: stock 4 with reserved 3 allows the last sellable unit', function () {
  assert.deepEqual(inventory.check([product(4, 3)], [orderItem(1)]), { ok: true });
});

test('FIX EXPECTATION: cancelling a pending order restores stock exactly once', function () {
  const item = product(4, 3);
  const db = {
    products: [item],
    orders: [{ id: 1001, status: 'pending', paymentMode: 'cash', total: 10, items: [orderItem(1)] }]
  };

  const before = { stock: item.stock, reserved: item.reserved };
  inventory.reserve(db.products, db.orders[0].items);
  const afterReserve = { stock: item.stock, reserved: item.reserved };
  const firstCancel = orders.cancel(db, 1001, 'characterization');
  const afterCancel = { stock: item.stock, reserved: item.reserved };
  const secondCancel = orders.cancel(db, 1001, 'duplicate');
  const afterSecondCancel = { stock: item.stock, reserved: item.reserved };

  assert.deepEqual(before, { stock: 4, reserved: 3 });
  assert.deepEqual(afterReserve, { stock: 3, reserved: 3 });
  assert.equal(firstCancel.ok, true);
  assert.deepEqual(afterCancel, { stock: 4, reserved: 3 });
  assert.equal(secondCancel.ok, false);
  assert.deepEqual(afterSecondCancel, { stock: 4, reserved: 3 });
});
