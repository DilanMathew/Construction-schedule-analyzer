// Financial statements from a trial balance: balance sheet and statement of profit and loss in the Schedule III
// (Division I) layout, with every ledger mapped to a line by its group (Tally's primary groups and common ERP
// account types) or by keywords in its name, and the mapping open to change. Pure functions, no DOM.
import { parseAmount, r2 } from './recon.js';
import { detectBy } from './cols.js';

export const LINES = [
  // Balance sheet: equity and liabilities (credit balances shown positive)
  { key: 'capital', side: 'el', head: "Shareholders' funds", label: 'Share capital / partners\' or proprietor\'s capital' },
  { key: 'reserves', side: 'el', head: "Shareholders' funds", label: 'Reserves and surplus' },
  { key: 'ltBorrow', side: 'el', head: 'Non-current liabilities', label: 'Long-term borrowings' },
  { key: 'dtl', side: 'el', head: 'Non-current liabilities', label: 'Deferred tax liabilities (net)' },
  { key: 'ltOther', side: 'el', head: 'Non-current liabilities', label: 'Other long-term liabilities' },
  { key: 'ltProv', side: 'el', head: 'Non-current liabilities', label: 'Long-term provisions' },
  { key: 'stBorrow', side: 'el', head: 'Current liabilities', label: 'Short-term borrowings' },
  { key: 'payables', side: 'el', head: 'Current liabilities', label: 'Trade payables' },
  { key: 'otherCl', side: 'el', head: 'Current liabilities', label: 'Other current liabilities' },
  { key: 'stProv', side: 'el', head: 'Current liabilities', label: 'Short-term provisions' },
  // Balance sheet: assets (debit balances shown positive)
  { key: 'ppe', side: 'a', head: 'Non-current assets', label: 'Property, plant and equipment' },
  { key: 'intangibles', side: 'a', head: 'Non-current assets', label: 'Intangible assets' },
  { key: 'cwip', side: 'a', head: 'Non-current assets', label: 'Capital work-in-progress' },
  { key: 'ncInvest', side: 'a', head: 'Non-current assets', label: 'Non-current investments' },
  { key: 'dta', side: 'a', head: 'Non-current assets', label: 'Deferred tax assets (net)' },
  { key: 'ltLoans', side: 'a', head: 'Non-current assets', label: 'Long-term loans and advances' },
  { key: 'otherNca', side: 'a', head: 'Non-current assets', label: 'Other non-current assets' },
  { key: 'curInvest', side: 'a', head: 'Current assets', label: 'Current investments' },
  { key: 'inventory', side: 'a', head: 'Current assets', label: 'Inventories' },
  { key: 'receivables', side: 'a', head: 'Current assets', label: 'Trade receivables' },
  { key: 'cash', side: 'a', head: 'Current assets', label: 'Cash and cash equivalents' },
  { key: 'stLoans', side: 'a', head: 'Current assets', label: 'Short-term loans and advances' },
  { key: 'otherCa', side: 'a', head: 'Current assets', label: 'Other current assets' },
  // Statement of profit and loss
  { key: 'revenue', side: 'inc', head: 'Income', label: 'Revenue from operations' },
  { key: 'otherIncome', side: 'inc', head: 'Income', label: 'Other income' },
  { key: 'materials', side: 'exp', head: 'Expenses', label: 'Cost of materials consumed' },
  { key: 'purchases', side: 'exp', head: 'Expenses', label: 'Purchases of stock-in-trade' },
  { key: 'stockChange', side: 'exp', head: 'Expenses', label: 'Changes in inventories (opening less closing)' },
  { key: 'employee', side: 'exp', head: 'Expenses', label: 'Employee benefits expense' },
  { key: 'finance', side: 'exp', head: 'Expenses', label: 'Finance costs' },
  { key: 'depreciation', side: 'exp', head: 'Expenses', label: 'Depreciation and amortisation expense' },
  { key: 'otherExp', side: 'exp', head: 'Expenses', label: 'Other expenses' },
  { key: 'tax', side: 'tax', head: 'Tax expense', label: 'Current tax' },
  { key: 'deferredTax', side: 'tax', head: 'Tax expense', label: 'Deferred tax' },
  { key: 'drawings', side: 'el', head: "Shareholders' funds", label: 'Drawings (reduce capital)', hidden: true },
];
export const lineOf = (k) => LINES.find((l) => l.key === k);

const GROUPS = [
  [/^(capital account|capital|share capital|equity|owner'?s? equity|partners'? capital|proprietor'?s? capital)$/, 'capital'],
  [/reserves? (and|&) surplus|^reserves?$|retained earnings|general reserve/, 'reserves'],
  [/^(bank od a\/?c|bank occ a\/?c|bank overdraft|cash credit|od|occ)/, 'stBorrow'],
  [/secured loans|unsecured loans|loans \(liability\)|^loans$|long.?term (borrowings|loans|liabilities)|^borrowings$/, 'ltBorrow'],
  [/sundry creditors|trade payables?|^creditors$|accounts payable|^payables?$/, 'payables'],
  [/duties (and|&) taxes|^duties|statutory (dues|liabilities)/, 'otherCl'],
  [/^provisions?$|short.?term provisions/, 'stProv'],
  [/current liabilities|other liabilities|^liabilities$/, 'otherCl'],
  [/fixed assets|property,? plant|^ppe$|tangible assets/, 'ppe'],
  [/intangible/, 'intangibles'],
  [/capital work.?in.?progress|^cwip$/, 'cwip'],
  [/^investments?$|non.?current investments/, 'ncInvest'],
  [/current investments/, 'curInvest'],
  [/stock.?in.?hand|inventor|closing stock/, 'inventory'],
  [/sundry debtors|trade receivables?|^debtors$|accounts receivable|^receivables?$/, 'receivables'],
  [/cash.?in.?hand|^cash$|bank accounts?|^banks?$|cash (and|&) (cash equivalents|bank)/, 'cash'],
  [/deposits \(asset\)|security deposits?|long.?term loans/, 'ltLoans'],
  [/loans (and|&) advances|loans and advances \(asset\)|advances/, 'stLoans'],
  [/misc\.? expenses \(asset\)|preliminary expenses/, 'otherNca'],
  [/current assets|other assets|^assets$/, 'otherCa'],
  [/sales accounts?|^sales$|^revenue|income from operations|^direct incomes?|income \(direct\)|operating (income|revenue)/, 'revenue'],
  [/indirect incomes?|income \(indirect\)|other income|^income$/, 'otherIncome'],
  [/purchase accounts?|^purchases?$/, 'purchases'],
  [/direct expenses|expenses \(direct\)|manufacturing expenses|indirect expenses|expenses \(indirect\)|^expenses$|other expenses|administrative|selling/, 'otherExp'],
];
const NAMES = [
  [/opening stock|opening inventory/, 'stockChange'],
  [/closing stock|closing inventory/, 'inventory'],
  [/drawings?/, 'drawings'],
  [/interest (on|paid|expense)|interest$|loan processing|finance charges?/, 'finance'],
  [/salar|wages|bonus|gratuity|provident fund|\bpf\b|\besi\b|staff welfare|employee|director'?s? remuneration|leave encashment|stipend/, 'employee'],
  [/raw material|consumables? consumed|materials? consumed/, 'materials'],
  [/^purchases?\b|purchase account|purchase @|purchase -|purchases? \(|import purchase|local purchase|interstate purchase/, 'purchases'],
  [/^sales?\b|sale @|sales? -|sales? \(|export sales?|domestic sales?|service income|consultancy income|job ?work income|revenue/, 'revenue'],
  [/interest (received|income)|dividend|rent received|discount received|profit on sale|misc(ellaneous)? income|other income|commission received/, 'otherIncome'],
  [/cash in hand|petty cash|^cash$|cash account/, 'cash'],
  [/\bbank\b(?!.*(loan|charges|od|overdraft|cc|cash credit))|current account|savings account/, 'cash'],
  [/\b(od|cc|overdraft|cash credit|working capital)\b/, 'stBorrow'],
  [/term loan|vehicle loan|car loan|loan from|unsecured loan|secured loan|debenture/, 'ltBorrow'],
  [/\b(gst|cgst|sgst|igst|tds|tcs) (payable|output)|output (cgst|sgst|igst|gst)|tds payable|pf payable|esi payable|professional tax payable|salary payable|expenses payable|outstanding expenses|audit fees? payable/, 'otherCl'],
  [/input (cgst|sgst|igst|gst)|(cgst|sgst|igst|gst) (input|receivable|credit)|tds receivable|tcs receivable|advance tax|self assessment tax|income tax refund|prepaid|gst refund/, 'otherCa'],
  [/security deposit|rent deposit|electricity deposit|deposit with/, 'ltLoans'],
  [/advance to|loan to|staff advance|advance (paid|salary)/, 'stLoans'],
  [/share capital|capital account|partner|proprietor/, 'capital'],
  [/reserve|surplus|retained/, 'reserves'],
  [/plant|machinery|furniture|vehicle|computer|building|land|office equipment|motor car|fixtures/, 'ppe'],
  [/software|goodwill|trademark|patent/, 'intangibles'],
  [/investment|mutual fund|fixed deposit|\bfd\b/, 'ncInvest'],
];

/** The line a ledger maps to: by group first, then by name, then by sign. */
export function guessLine(name, group, balance) {
  const g = String(group ?? '').toLowerCase().trim(), n = String(name ?? '').toLowerCase().trim();
  // Lines that depend on the name and sign more than on the group.
  if (/deferred tax/.test(n)) return /liabilit/.test(n) ? 'dtl' : /asset/.test(n) ? 'dta' : 'deferredTax';
  if (/(income|current) tax|provision for tax|tax provision/.test(n) && !/payable|refund|receivable|deducted|advance|self.?assessment|tds|tcs/.test(n)) return balance < 0 || /provision|liabilit/.test(g) ? 'stProv' : 'tax';
  if (/depreciation|amorti[sz]ation/.test(n)) return balance < 0 || /accumulated|provision for/.test(n) ? (/software|intangible|goodwill/.test(n) ? 'intangibles' : 'ppe') : 'depreciation';
  for (const [re, k] of NAMES.slice(0, 3)) if (re.test(n)) return k; // opening stock, closing stock, drawings
  if (g) {
    for (const [re, k] of GROUPS) if (re.test(g)) {
      if (k === 'otherExp') for (const [re2, k2] of NAMES) if (re2.test(n) && ['employee', 'finance', 'materials'].includes(k2)) return k2;
      if (k === 'purchases' && /raw material|consumables?/.test(n)) return 'materials';
      if (k === 'revenue' && NAMES.find(([, k2]) => k2 === 'otherIncome')[0].test(n)) return 'otherIncome';
      if (k === 'ltBorrow' && /\b(od|cc|overdraft|cash credit|working capital)\b/.test(n)) return 'stBorrow';
      if (k === 'cash' && /\b(od|cc|overdraft|cash credit)\b/.test(n)) return 'stBorrow';
      return k;
    }
  }
  for (const [re, k] of NAMES) if (re.test(n)) return k;
  if (/suspense/.test(n + g)) return balance >= 0 ? 'otherCa' : 'otherCl';
  return balance >= 0 ? 'otherExp' : 'otherCl';
}

export const TB_FIELDS = [['name', 'Ledger / account', true], ['group', 'Group / account type'], ['debit', 'Debit'], ['credit', 'Credit'], ['balance', 'Closing balance (signed or Dr/Cr)'], ['drcr', 'Dr / Cr column']];
const PATTERNS = {
  name: [[/^(ledger|ledger name|account|account name|particulars|account head|gl name|gl account|name|head of account)$/, 10], [/ledger|account|particulars/, 6]],
  group: [[/^(group|parent|under|primary group|account group|account type|type|category|schedule|classification)$/, 10], [/group|parent|account type/, 7]],
  debit: [[/^(closing )?(debit|dr|debit balance|dr balance|debit amount|closing balance debit|debit \(rs\)?)$/, 10], [/\bdebit\b|\bdr\b/, 7]],
  credit: [[/^(closing )?(credit|cr|credit balance|cr balance|credit amount|closing balance credit)$/, 10], [/\bcredit\b|\bcr\b/, 7]],
  balance: [[/^(closing balance|balance|closing|amount|net balance|closing amount)$/, 9], [/closing|balance/, 5]],
  drcr: [[/^(dr ?\/ ?cr|dr cr|type|balance type|d ?\/ ?c)$/, 9]],
};
export const detectTb = (rows) => {
  const det = detectBy(rows, TB_FIELDS, PATTERNS, { name: /group|parent|under|debit|credit|balance|code/, balance: /opening/, debit: /opening|transaction/, credit: /opening|transaction/ });
  const has = 'balance' in det.map || ('debit' in det.map && 'credit' in det.map);
  return { ...det, ok: det.ok && has, missing: has ? det.missing : [...det.missing, 'debit'] };
};

/** Trial balance rows into ledgers { name, group, balance } where balance is + for debit, - for credit. */
export function tbFromRows(rows, { headerRow, map }) {
  const get = (r, f) => (f in map ? r[map[f]] : undefined);
  const out = [];
  for (let i = headerRow + 1; i < rows.length; i++) {
    const r = rows[i] || [];
    const name = String(get(r, 'name') ?? '').trim();
    if (!name || /^(grand )?total\b|^difference in (opening|trial)/i.test(name)) continue;
    let bal = null;
    if ('debit' in map || 'credit' in map) {
      const dr = parseAmount(get(r, 'debit')), cr = parseAmount(get(r, 'credit'));
      if (dr !== null || cr !== null) bal = (Math.abs(dr || 0)) - (Math.abs(cr || 0));
    }
    if (bal === null && 'balance' in map) {
      const raw = get(r, 'balance'), v = parseAmount(raw);
      if (v !== null) {
        const tag = String(get(r, 'drcr') ?? (typeof raw === 'string' ? raw : '')).trim();
        bal = /\bcr\.?$|^cr\b|credit/i.test(tag) ? -Math.abs(v) : /\bdr\.?$|^dr\b|debit/i.test(tag) ? Math.abs(v) : v;
      }
    }
    if (bal === null || Math.abs(bal) < 0.005) continue;
    out.push({ name, group: String(get(r, 'group') ?? '').trim(), balance: r2(bal), row: i + 1 });
  }
  return out;
}

/**
 * Builds the statements. ledgers: [{ name, group, balance }]. opts: { map: { ledgerName: lineKey } overrides,
 * closingStock: ₹ (if not in the trial balance), nature: 'trading' | 'manufacturing', entity: name }.
 */
export function buildStatements(ledgers, { map = {}, closingStock = 0, nature = 'trading' } = {}) {
  const warnings = [];
  const line = {}; for (const l of LINES) line[l.key] = 0;
  const assigned = [];
  let closingFromTb = 0;
  for (const l of ledgers) {
    let k = map[l.name] || guessLine(l.name, l.group, l.balance);
    if (nature === 'manufacturing' && k === 'purchases' && !map[l.name]) k = 'materials';
    if (k === 'inventory' && /closing/i.test(l.name)) { closingFromTb = r2(closingFromTb + l.balance); assigned.push({ ...l, line: k, auto: !map[l.name] }); continue; }
    line[k] = r2(line[k] + l.balance);
    assigned.push({ ...l, line: k, auto: !map[l.name] });
  }
  const tbDiff = r2(ledgers.reduce((s, l) => s + l.balance, 0) - closingFromTb);
  if (Math.abs(tbDiff) > 1) warnings.push(`The trial balance does not tally: debits exceed credits by ₹${tbDiff.toLocaleString('en-IN')}. The difference is shown in other current ${tbDiff > 0 ? 'liabilities' : 'assets'} as a suspense balance; find it before you rely on these statements.`);
  const closing = r2(+closingStock || closingFromTb || 0);
  if (!closing && line.stockChange) warnings.push('There is an opening stock but no closing stock. Type the closing stock (valued at the lower of cost and net realisable value).');
  // A trial balance shows the stock-in-hand group at its opening value: it goes to changes in inventories.
  line.stockChange = r2(line.stockChange + line.inventory - closing);
  line.inventory = closing;
  if (Math.abs(tbDiff) > 1) { if (tbDiff > 0) line.otherCl = r2(line.otherCl + tbDiff); else line.otherCa = r2(line.otherCa + tbDiff); }

  // Profit and loss (expenses +, income -, as in the trial balance).
  const inc = (k) => r2(-line[k]);
  const revenue = inc('revenue'), otherIncome = inc('otherIncome');
  const totalIncome = r2(revenue + otherIncome);
  const expKeys = ['materials', 'purchases', 'stockChange', 'employee', 'finance', 'depreciation', 'otherExp'];
  const totalExp = r2(expKeys.reduce((s, k) => s + line[k], 0));
  const pbt = r2(totalIncome - totalExp);
  const taxExp = r2(line.tax + line.deferredTax);
  const pat = r2(pbt - taxExp);

  // Balance sheet. Profit goes to reserves and surplus; drawings reduce capital.
  const el = { capital: r2(-line.capital - line.drawings), reserves: r2(-line.reserves + pat), ltBorrow: inc('ltBorrow'), dtl: inc('dtl'), ltOther: inc('ltOther'), ltProv: inc('ltProv'),
    stBorrow: inc('stBorrow'), payables: inc('payables'), otherCl: inc('otherCl'), stProv: inc('stProv') };
  const as = Object.fromEntries(['ppe', 'intangibles', 'cwip', 'ncInvest', 'dta', 'ltLoans', 'otherNca', 'curInvest', 'inventory', 'receivables', 'cash', 'stLoans', 'otherCa'].map((k) => [k, line[k]]));
  // A debit balance on a liability line (an advance to a creditor) or a credit on an asset line stays where it is, shown negative.
  for (const [k, v] of Object.entries(el)) if (v < -1 && !['reserves', 'capital'].includes(k)) warnings.push(`${lineOf(k).label} is negative (₹${(-v).toLocaleString('en-IN')}): a debit balance among liabilities. Regroup it as an asset if it is an advance.`);
  for (const [k, v] of Object.entries(as)) if (v < -1) warnings.push(`${lineOf(k).label} is negative (₹${(-v).toLocaleString('en-IN')}): a credit balance among assets. Regroup it, or check for an overdrawn bank account.`);
  const totalEl = r2(Object.values(el).reduce((s, v) => s + v, 0));
  const totalA = r2(Object.values(as).reduce((s, v) => s + v, 0));
  const unbalanced = r2(totalA - totalEl);
  if (Math.abs(unbalanced) > 1) warnings.push(`The balance sheet is out by ₹${unbalanced.toLocaleString('en-IN')}. Check the closing stock and the mapping.`);

  const cogs = r2(line.materials + line.purchases + line.stockChange);
  const sh = r2(el.capital + el.reserves);
  const debt = r2(el.ltBorrow + el.stBorrow);
  const ca = r2(as.curInvest + as.inventory + as.receivables + as.cash + as.stLoans + as.otherCa);
  const cl = r2(el.stBorrow + el.payables + el.otherCl + el.stProv);
  const ratio = (a, b) => (b ? r2(a / b) : null);
  const ratios = [
    ['Current ratio', ratio(ca, cl), 'Current assets / current liabilities'],
    ['Debt-equity ratio', ratio(debt, sh), 'Borrowings / shareholders\' funds'],
    ['Return on equity %', sh ? r2(pat / sh * 100) : null, 'Profit after tax / shareholders\' funds (closing)'],
    ['Net profit ratio %', revenue ? r2(pat / revenue * 100) : null, 'Profit after tax / revenue from operations'],
    ['Gross margin %', revenue ? r2((revenue - cogs) / revenue * 100) : null, '(Revenue - materials, purchases and stock change) / revenue'],
    ['Return on capital employed %', sh + debt ? r2((pbt + line.finance) / (sh + debt) * 100) : null, 'Earnings before interest and tax / (equity + borrowings)'],
    ['Interest coverage', line.finance ? r2((pbt + line.finance) / line.finance) : null, 'Earnings before interest and tax / finance costs'],
    ['Inventory turnover', ratio(cogs, as.inventory), 'Cost of goods sold / closing inventory'],
    ['Trade receivables turnover', ratio(revenue, as.receivables), 'Revenue / closing trade receivables'],
    ['Trade payables turnover', ratio(r2(line.purchases + line.materials + line.otherExp), el.payables), 'Purchases and expenses / closing trade payables'],
    ['Net capital turnover', ratio(revenue, r2(ca - cl)), 'Revenue / working capital'],
    ['Debtor days', as.receivables && revenue ? Math.round(as.receivables / revenue * 365) : null, 'Closing receivables / revenue x 365'],
  ];
  return { ledgers: assigned, line, closing, el, as, totalEl, totalA, unbalanced,
    pl: { revenue, otherIncome, totalIncome, exp: Object.fromEntries(expKeys.map((k) => [k, line[k]])), totalExp, pbt, tax: line.tax, deferredTax: line.deferredTax, taxExp, pat },
    ratios, warnings, tbDiff };
}

export function finstatSheets(res, { entity = '', period = '' } = {}) {
  const L = (k) => lineOf(k).label;
  const bs = [[`${entity || 'Balance sheet'}${period ? `: balance sheet as at ${period}` : ''}`], [], ['Particulars', '₹'], ['EQUITY AND LIABILITIES'],
    ["Shareholders' funds"], [L('capital'), res.el.capital], [L('reserves'), res.el.reserves],
    ['Non-current liabilities'], ...['ltBorrow', 'dtl', 'ltOther', 'ltProv'].map((k) => [L(k), res.el[k]]),
    ['Current liabilities'], ...['stBorrow', 'payables', 'otherCl', 'stProv'].map((k) => [L(k), res.el[k]]), ['TOTAL', res.totalEl], [],
    ['ASSETS'], ['Non-current assets'], ...['ppe', 'intangibles', 'cwip', 'ncInvest', 'dta', 'ltLoans', 'otherNca'].map((k) => [L(k), res.as[k]]),
    ['Current assets'], ...['curInvest', 'inventory', 'receivables', 'cash', 'stLoans', 'otherCa'].map((k) => [L(k), res.as[k]]), ['TOTAL', res.totalA]];
  const p = res.pl;
  const pl = [[`${entity || 'Statement of profit and loss'}${period ? `: for the year ended ${period}` : ''}`], [], ['Particulars', '₹'], ['I. ' + L('revenue'), p.revenue], ['II. ' + L('otherIncome'), p.otherIncome], ['III. Total income', p.totalIncome],
    ['IV. Expenses'], ...Object.entries(p.exp).map(([k, v]) => [L(k), v]), ['Total expenses', p.totalExp], ['V. Profit before tax', p.pbt], ['VI. Tax expense: current tax', p.tax], ['Deferred tax', p.deferredTax], ['VII. Profit for the year', p.pat]];
  return [
    { name: 'Balance sheet', rows: bs },
    { name: 'Profit and loss', rows: pl },
    { name: 'Ratios', rows: [['Ratio', 'Value', 'How it is worked out'], ...res.ratios.map((r) => [r[0], r[1] ?? 'n/a', r[2]]), [], ['Ratios use closing balances. Schedule III asks companies for these with the previous year and an explanation of any change over 25%.']] },
    { name: 'Mapping', rows: [['Ledger', 'Group', 'Balance (Dr +, Cr -)', 'Shown under', 'How'], ...res.ledgers.map((l) => [l.name, l.group, l.balance, lineOf(l.line).label, l.auto ? 'guessed' : 'set by you'])] },
    { name: 'Notes', rows: [['Draft statements in the Schedule III (Division I) layout from a trial balance. Notes to accounts, previous-year figures and disclosures (MSME dues, ageing, related parties) are yours to add. An aid, not an audit.'], [], ...res.warnings.map((w) => [w])] },
  ];
}
