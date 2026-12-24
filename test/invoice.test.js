'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const invoice = require('../lib/invoice');
const pricing = require('../lib/pricing');

// routes/orders.js stores price, qty, and hsn, but does not set gstRate.
// null models that absent value while making the invoice's fallback explicit.
function item(name, price, qty, hsn, gstRate = null) {
  return { name, sku: name, price, qty, hsn, gstRate };
}

const cases = [
  {
    name: 'FIXED BEHAVIOUR: order #1001 uses its 5% and 12% HSN slabs',
    order: { id: 1001, coupon: '', items: [item('Rice', 400, 1, '1006'), item('Ghee', 200, 1, '0405')] },
    expectedInvoice: { subtotal: 600, discount: 0, tax: 44, cgst: 22, sgst: 22, total: 644, rates: [5, 12] },
    expectedCheckout: { subtotal: 600, discount: 0, tax: 44, total: 644, rates: [5, 12] }
  },
  {
    name: 'FIXED BEHAVIOUR: order #1002 applies SAVE10 before tax',
    order: { id: 1002, coupon: 'SAVE10', items: [item('Tea', 1000, 1, '0902')] },
    expectedInvoice: { subtotal: 1000, discount: 100, tax: 162, cgst: 81, sgst: 81, total: 1062, rates: [18] },
    expectedCheckout: { subtotal: 1000, discount: 100, tax: 162, total: 1062, rates: [18] }
  },
  {
    name: 'FIXED BEHAVIOUR: order #1004 honors SAVE10 maximum discount on ₹2,240',
    order: { id: 1004, coupon: 'SAVE10', items: [item('Rice bulk order', 2240, 1, '1006')] },
    expectedInvoice: { subtotal: 2240, discount: 150, tax: 104.5, cgst: 52.25, sgst: 52.25, total: 2194.5, rates: [5] },
    expectedCheckout: { subtotal: 2240, discount: 150, tax: 104.5, total: 2194.5, rates: [5] }
  },
  {
    name: 'CURRENT BEHAVIOUR: order #1008 has matching totals for an 18% item without a coupon',
    order: { id: 1008, coupon: '', items: [item('Tea', 1000, 1, '0902', 18)] },
    expectedInvoice: { subtotal: 1000, discount: 0, tax: 180, cgst: 90, sgst: 90, total: 1180, rates: [18] },
    expectedCheckout: { subtotal: 1000, discount: 0, tax: 180, total: 1180, rates: [18] }
  }
];

for (const scenario of cases) {
  test(scenario.name, function () {
    const invoiceFigures = invoice.computeInvoiceFigures(scenario.order);
    const checkoutFigures = pricing.computeTotals(scenario.order.items, scenario.order.coupon);

    assert.deepEqual({
      subtotal: invoiceFigures.subtotal,
      discount: invoiceFigures.discount,
      tax: invoiceFigures.tax,
      cgst: invoiceFigures.cgst,
      sgst: invoiceFigures.sgst,
      total: invoiceFigures.total,
      rates: invoiceFigures.rows.map((row) => row.gstPercent)
    }, scenario.expectedInvoice);
    assert.deepEqual({
      subtotal: checkoutFigures.subtotal,
      discount: checkoutFigures.discount,
      tax: checkoutFigures.tax,
      total: checkoutFigures.total,
      rates: checkoutFigures.lines.map((line) => line.gstPercent)
    }, scenario.expectedCheckout);
  });
}

test('FIX EXPECTATION: invoice totals and line GST match checkout for all sample orders', function () {
  for (const scenario of cases) {
    const invoiceFigures = invoice.computeInvoiceFigures(scenario.order);
    const checkoutFigures = pricing.computeTotals(scenario.order.items, scenario.order.coupon);

    assert.deepEqual({
      subtotal: invoiceFigures.subtotal,
      discount: invoiceFigures.discount,
      tax: invoiceFigures.tax,
      total: invoiceFigures.total,
      rates: invoiceFigures.rows.map((row) => row.gstPercent),
      lineTaxes: invoiceFigures.rows.map((row) => row.lineTax)
    }, {
      subtotal: checkoutFigures.subtotal,
      discount: checkoutFigures.discount,
      tax: checkoutFigures.tax,
      total: checkoutFigures.total,
      rates: checkoutFigures.lines.map((line) => line.gstPercent),
      lineTaxes: checkoutFigures.lines.map((line) => line.tax)
    }, 'invoice should use checkout tax slabs and coupon calculation');
  }
});

