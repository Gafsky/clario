// The kinds of question Clario's model learns to answer, stage by stage.
// For each: which tools to call, which answer case applies (based on the real
// tool results), and which figures the answer may quote. Figures are always
// copied from tool results, never computed by the model.
//
// The wording of questions and answers lives in ai/voice/voice.json and is
// written by people (the founder, later real users with consent), not here.

const denied = (r) => r && typeof r === 'object' && !Array.isArray(r) && r.error;
const nonZero = (v) => v != null && !/^\D*0(\.0+)?$/.test(v);

export const intents = [
  {
    id: 'profit',
    stage: 6,
    about: 'How much profit the business made in a period.',
    slots: ['period'],
    plan: ({ period }) => [{ name: 'get_summary', args: { period } }],
    variants: {
      up: '{profit}, {change} more than the same time in the previous period. Also: {sales}, {expenses}',
      down: '{profit}, {change} less than the same time in the previous period. Also: {sales}, {expenses}',
      same: '{profit}, same as the previous period. Also: {sales}, {expenses}',
      loss: 'A loss of {loss}. Also: {sales}, {expenses}',
      nothing_yet: 'No sales or expenses recorded in this period yet.',
      not_allowed: 'This person’s role can’t see profit.',
    },
    answer: ([s]) => {
      if (denied(s)) return { variant: 'not_allowed' };
      const c = s.current;
      if (c.profit == null) return { variant: 'not_allowed' };
      if (!nonZero(c.sales) && !nonZero(c.expenses)) return { variant: 'nothing_yet' };
      if (c.profit.startsWith('−')) return { variant: 'loss', values: { loss: c.profit.slice(1), sales: c.sales, expenses: c.expenses } };
      const values = { profit: c.profit, sales: c.sales, expenses: c.expenses };
      const { direction, by } = s.profit_change;
      if (direction === 'same') return { variant: 'same', values };
      return { variant: direction, values: { ...values, change: by } };
    },
  },
  {
    id: 'sales',
    stage: 6,
    about: 'How much the business sold (money in from sales) in a period.',
    slots: ['period'],
    plan: ({ period }) => [{ name: 'get_summary', args: { period } }],
    variants: {
      some: 'Sold {sales} in the period.',
      nothing_yet: 'No sales in this period yet.',
      not_allowed: 'This person’s role can’t see total sales.',
    },
    answer: ([s]) => {
      if (denied(s)) return { variant: 'not_allowed' };
      if (s.current.sales == null) return { variant: 'not_allowed' };
      if (!nonZero(s.current.sales)) return { variant: 'nothing_yet' };
      return { variant: 'some', values: { sales: s.current.sales } };
    },
  },
  {
    id: 'expenses',
    stage: 7,
    about: 'How much was spent on running costs in a period, and on what.',
    slots: ['period'],
    plan: ({ period }) => [
      { name: 'get_summary', args: { period } },
      { name: 'get_expenses_by_category', args: { period } },
    ],
    variants: {
      some: 'Spent {expenses} in total; the biggest was {top_category} at {top_spent}.',
      none: 'No expenses recorded in this period.',
      not_allowed: 'This person’s role can’t see expenses.',
    },
    answer: ([s, cats]) => {
      if (denied(s)) return { variant: 'not_allowed' };
      if (denied(cats) || s.current.expenses == null) return { variant: 'not_allowed' };
      if (!cats.length) return { variant: 'none' };
      return { variant: 'some', values: { expenses: s.current.expenses, top_category: cats[0].category, top_spent: cats[0].spent } };
    },
  },
  {
    id: 'best_seller',
    stage: 6,
    about: 'Which product brought in the most money in a period.',
    slots: ['period'],
    plan: ({ period }) => [{ name: 'get_top_products', args: { period, by: 'revenue', limit: 3 } }],
    variants: {
      some: '{top_product} brought in the most: {top_sales} from {top_quantity} sold.',
      none: 'Nothing was sold in this period.',
      not_allowed: 'This person’s role can’t see sales by product.',
    },
    answer: ([top]) => {
      if (denied(top)) return { variant: 'not_allowed' };
      if (!top.length) return { variant: 'none' };
      return { variant: 'some', values: { top_product: top[0].product, top_sales: top[0].sales, top_quantity: String(top[0].quantity) } };
    },
  },
  {
    id: 'most_profitable',
    stage: 6,
    about: 'Which product made the most profit in a period.',
    slots: ['period'],
    plan: ({ period }) => [{ name: 'get_top_products', args: { period, by: 'profit', limit: 3 } }],
    variants: {
      some: '{top_product} made the most profit: {top_profit}.',
      none: 'Nothing was sold in this period.',
      not_allowed: 'This person’s role can’t see profit.',
    },
    answer: ([top]) => {
      if (denied(top)) return { variant: 'not_allowed' };
      if (!top.length || top[0].profit == null) return { variant: 'none' };
      return { variant: 'some', values: { top_product: top[0].product, top_profit: top[0].profit } };
    },
  },
  {
    id: 'restock',
    stage: 5,
    about: 'What to restock first, based on how fast things sell.',
    slots: [],
    plan: () => [{ name: 'get_restock_advice', args: { limit: 3 } }],
    variants: {
      urgent: '{product} will run out first: {stock} left, about {days} days at the current pace.',
      at_alert: '{product} is at its low-stock alert with {stock} left (not selling fast).',
      nothing_needed: 'Nothing is running low or selling fast.',
      not_allowed: 'This person’s role can’t see restock advice.',
    },
    answer: ([list]) => {
      if (denied(list)) return { variant: 'not_allowed' };
      if (!list.length) return { variant: 'nothing_needed' };
      const first = list[0];
      if (first.days_left == null) return { variant: 'at_alert', values: { product: first.product, stock: String(first.stock) } };
      return { variant: 'urgent', values: { product: first.product, stock: String(first.stock), days: String(Math.max(0, Math.round(first.days_left))) } };
    },
  },
  {
    id: 'product_stock',
    stage: 5,
    about: 'How many of a named product are left, and its price.',
    slots: ['product'],
    plan: ({ product }) => [{ name: 'find_product', args: { name: product } }],
    variants: {
      found: '{product} has {stock} left; it sells for {price}.',
      not_counted: '{product} isn’t counted (stock not tracked); it sells for {price}.',
      not_found: 'No product with that name.',
    },
    answer: ([found]) => {
      if (!found.length) return { variant: 'not_found' };
      const p = found[0];
      if (p.stock == null) return { variant: 'not_counted', values: { product: p.product, price: p.price } };
      return { variant: 'found', values: { product: p.product, stock: String(p.stock), price: p.price } };
    },
  },
  {
    id: 'product_margin',
    stage: 5,
    about: 'How much profit one of a named product makes.',
    slots: ['product'],
    plan: ({ product }) => [{ name: 'find_product', args: { name: product } }],
    variants: {
      known: '{product}: sells for {price}, costs {cost}, so {profit_each} profit on each.',
      cost_unknown: 'The buying cost of {product} isn’t recorded, so profit per item isn’t known.',
      not_allowed: 'This person’s role can’t see buying costs.',
      not_found: 'No product with that name.',
    },
    answer: ([found], { role }) => {
      if (!found.length) return { variant: 'not_found' };
      const p = found[0];
      if (role === 'staff') return { variant: 'not_allowed' }; // costs are hidden from staff by the database too
      if (p.buying_cost == null) return { variant: 'cost_unknown', values: { product: p.product } };
      return { variant: 'known', values: { product: p.product, price: p.price, cost: p.buying_cost, profit_each: p.profit_each } };
    },
  },
  {
    id: 'who_owes',
    stage: 8,
    about: 'Who owes the business money and how much in total.',
    slots: [],
    plan: () => [{ name: 'get_debts', args: { which: 'open' } }],
    variants: {
      some: '{count} people owe {total} in total; {first_name} owes {first_owes}.',
      one: 'Only {first_name} owes, {first_owes}.',
      none: 'Nobody owes the business anything.',
      not_allowed: 'This person’s role can’t see debts.',
    },
    answer: ([d]) => {
      if (denied(d)) return { variant: 'not_allowed' };
      if (!d.count) return { variant: 'none' };
      const first = d.debts[0];
      if (d.count === 1) return { variant: 'one', values: { first_name: first.name, first_owes: first.owes } };
      return { variant: 'some', values: { count: String(d.count), total: d.total, first_name: first.name, first_owes: first.owes } };
    },
  },
  {
    id: 'overdue',
    stage: 8,
    about: 'Which debts are past their due date.',
    slots: [],
    plan: () => [{ name: 'get_debts', args: { which: 'overdue' } }],
    variants: {
      some: '{count} debts are overdue; {first_name} owes {first_owes}, due {first_due}.',
      none: 'No debts are overdue.',
      not_allowed: 'This person’s role can’t see debts.',
    },
    answer: ([d]) => {
      if (denied(d)) return { variant: 'not_allowed' };
      if (!d.count) return { variant: 'none' };
      const first = d.debts[0];
      return { variant: 'some', values: { count: String(d.count), first_name: first.name, first_owes: first.owes, first_due: first.due } };
    },
  },
  {
    id: 'taken_out',
    stage: 7,
    about: 'How much the owner took out of the business in a period.',
    slots: ['period'],
    plan: ({ period }) => [{ name: 'get_summary', args: { period } }],
    variants: {
      some: 'Took out {taken_out} in the period (not an expense; profit unchanged).',
      none: 'Nothing taken out in this period.',
      not_allowed: 'This person’s role can’t see money taken out.',
    },
    answer: ([s]) => {
      if (denied(s)) return { variant: 'not_allowed' };
      if (s.current.taken_out == null) return { variant: 'not_allowed' };
      if (!nonZero(s.current.taken_out)) return { variant: 'none' };
      return { variant: 'some', values: { taken_out: s.current.taken_out } };
    },
  },
  {
    id: 'best_day',
    stage: 9,
    about: 'Which day this week was best for profit.',
    slots: [],
    plan: () => [{ name: 'get_daily_figures', args: { days: 7 } }],
    variants: {
      some: 'The best day was {best_day} with {best_profit} profit.',
      nothing_yet: 'No profit recorded in the last 7 days.',
      not_allowed: 'This person’s role can’t see profit.',
    },
    answer: ([f]) => {
      if (denied(f) || f.hidden) return { variant: 'not_allowed' };
      if (!f.best_profit_day) return { variant: 'nothing_yet' };
      return { variant: 'some', values: { best_day: f.best_profit_day.day, best_profit: f.best_profit_day.profit } };
    },
  },
];

export const intentById = Object.fromEntries(intents.map((i) => [i.id, i]));
