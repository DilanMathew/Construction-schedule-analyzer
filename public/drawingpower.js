// Drawing power for a cash credit limit from the monthly stock and book-debt statement. Pure functions, no DOM.
// The margins, the debtor age limit and whether creditors are deducted come from the sanction letter: the
// defaults (25% on stock, 40% on debtors up to 90 days, creditors deducted) are only common examples.
import { r2 } from './recon.js';

/**
 * stock: [{ label, value }]; creditors: trade creditors for goods; debtors: book debts within the age limit;
 * margins in %; limit: sanctioned limit; outstanding: balance used in the account.
 */
export function drawingPower({ stock = [], creditors = 0, deductCreditors = true, stockMargin = 25, debtors = 0, debtorMargin = 40, limit = 0, outstanding = 0 } = {}) {
  const S = r2(stock.reduce((s, x) => s + (+x.value || 0), 0));
  const paid = r2(Math.max(0, S - (deductCreditors ? +creditors || 0 : 0)));
  const stockDp = r2(paid * (1 - (+stockMargin || 0) / 100));
  const debtorDp = r2((+debtors || 0) * (1 - (+debtorMargin || 0) / 100));
  const dp = r2(stockDp + debtorDp);
  const L = +limit || 0;
  const available = L ? Math.min(dp, L) : dp;
  const headroom = r2(available - (+outstanding || 0));
  return { stock: S, paid, stockDp, debtorDp, dp, available: r2(available), headroom, irregular: headroom < 0, limitBinds: L > 0 && dp > L };
}

export function dpSheets(input, res, { asOf = '' } = {}) {
  return [{ name: 'Drawing power', rows: [
    [`Drawing power${asOf ? ` as on ${asOf.split('-').reverse().join('-')}` : ''}`], [],
    ...input.stock.map((x) => [x.label, +x.value || 0]), ['Total stock', res.stock],
    ['Less: trade creditors for goods', input.deductCreditors ? -(+input.creditors || 0) : 0], ['Paid stock', res.paid],
    [`Less: margin on stock (${input.stockMargin}%)`, -r2(res.paid - res.stockDp)], ['Drawing power on stock', res.stockDp], [],
    ['Book debts within the age limit', +input.debtors || 0], [`Less: margin on book debts (${input.debtorMargin}%)`, -r2((+input.debtors || 0) - res.debtorDp)], ['Drawing power on book debts', res.debtorDp], [],
    ['Total drawing power', res.dp], ['Sanctioned limit', +input.limit || ''], ['Available (lower of the two)', res.available], ['Balance used', +input.outstanding || 0],
    [res.irregular ? 'Over-drawn by' : 'Headroom', Math.abs(res.headroom)], [], ['Margins and eligible debts follow your sanction letter. An aid, not advice.']] }];
}
