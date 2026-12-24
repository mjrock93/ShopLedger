'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const orders = require('../lib/orders');
const dates = require('../lib/dates');
const ledger = require('../lib/ledger');

function dateDb() {
  return {
    orders: [
      { id: 1, date: '15/03/2022', customer: 'Meera' },
      { id: 2, date: '30/01/2022', customer: 'Asha' },
      { id: 3, date: '28/12/2021', customer: 'Ravi' }
    ]
  };
}

function customerDb() {
  return {
    nextSettlementId: 501,
    settlements: [],
    customers: [{
      id: 10,
      name: 'Meera',
      openingBalance: 0,
      totalBilled: 2432.01,
      totalSettled: 1200,
      balance: 1232.01,
      creditLimit: 5000
    }]
  };
}

test('FIXED BEHAVIOUR: orders.list sorts mixed DD/MM/YYYY dates by real date', function () {
  const result = orders.list(dateDb());
  assert.deepEqual(result.map((order) => order.id), [1, 2, 3]);
});

test('FIXED BEHAVIOUR: orders.list applies inclusive YYYY-MM-DD date-picker bounds', function () {
  const db = dateDb();
  assert.deepEqual(orders.list(db, { from: '2022-02-01' }).map((order) => order.id), [1]);
  assert.deepEqual(orders.list(db, { to: '2022-02-28' }).map((order) => order.id), [2, 3]);
  assert.deepEqual(orders.list(db, { from: '2022-02-01', to: '2022-02-28' }).map((order) => order.id), []);
});

test('FIXED BEHAVIOUR: dates.normalizeDateKey returns sortable ISO keys for both formats', function () {
  assert.equal(dates.normalizeDateKey('2022-03-15'), '2022-03-15');
  assert.equal(dates.normalizeDateKey(' 15/03/2022 '), '2022-03-15');
  assert.equal(dates.normalizeDateKey(''), '');
  assert.equal(dates.getFiscalYear('15/03/2022'), 'FY21-22');
  assert.equal(dates.getFiscalYear('2022-04-01'), 'FY22-23');
});

test('CURRENT BEHAVIOUR: numeric settlement 500 reduces Meera balance to 732.01', function () {
  const db = customerDb();
  const result = ledger.recordSettlement(db, 10, 500, 'upi', 'part payment');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(result.customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);
});

test('FIXED BEHAVIOUR: string settlement "500" is numeric and reduces Meera balance to 732.01', function () {
  const db = customerDb();
  const result = ledger.recordSettlement(db, 10, '500', 'upi', 'JSON string amount');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(result.customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);
});

test('CURRENT BEHAVIOUR: zero and negative settlements are rejected', function () {
  for (const amount of [0, -1]) {
    const result = ledger.recordSettlement(customerDb(), 10, amount, 'upi', 'invalid amount');
    assert.equal(result.ok, false);
    assert.equal(result.error, 'Settlement amount must be greater than zero');
  }
});

test('FIXED BEHAVIOUR: non-numeric settlement is rejected without mutating Meera', function () {
  const db = customerDb();
  const result = ledger.recordSettlement(db, 10, 'not-a-number', 'upi', 'invalid text');

  assert.equal(result.ok, false);
  assert.equal(result.error, 'Settlement amount must be greater than zero');
  assert.equal(db.customers[0].totalSettled, 1200);
  assert.equal(db.customers[0].balance, 1232.01);
  assert.equal(db.settlements.length, 0);
});

test('FIX EXPECTATION: orders.list sorts and filters mixed DD/MM/YYYY dates chronologically', function () {
  const db = {
    orders: [
      { id: 1, date: '15/03/2022' },
      { id: 2, date: '30/01/2022' },
      { id: 3, date: '28/12/2021' },
      { id: 4, date: '18/02/2022' },
      { id: 5, date: '02/02/2022' }
    ]
  };

  assert.deepEqual(orders.list(db).map((order) => order.id), [1, 4, 5, 2, 3]);
  assert.deepEqual(orders.list(db, { from: '2022-02-01' }).map((order) => order.id), [1, 4, 5]);
  assert.deepEqual(orders.list(db, { to: '2022-02-28' }).map((order) => order.id), [4, 5, 2, 3]);
  assert.deepEqual(orders.list(db, { from: '2022-02-01', to: '2022-02-28' }).map((order) => order.id), [4, 5]);
});

test('FIX EXPECTATION: string settlement is numeric and invalid amounts do not mutate Meera', function () {
  const db = customerDb();
  const result = ledger.recordSettlement(db, 10, '500', 'upi', 'JSON string amount');

  assert.equal(result.ok, true);
  assert.equal(result.customer.totalSettled, 1700);
  assert.equal(result.customer.balance, 732.01);
  assert.equal(result.settlement.amount, 500);

  for (const amount of [0, -1, 'not-a-number']) {
    const invalidDb = customerDb();
    const invalid = ledger.recordSettlement(invalidDb, 10, amount, 'upi', 'invalid amount');
    assert.equal(invalid.ok, false);
    assert.equal(invalidDb.customers[0].totalSettled, 1200);
    assert.equal(invalidDb.customers[0].balance, 1232.01);
    assert.equal(invalidDb.settlements.length, 0);
  }
});
