// Simulates realistic businesses inside Clario's real database (PGlite + the
// real migrations), using the same functions the app uses. Every figure the
// training data later quotes therefore comes from Clario's tested engine.
import { as } from '../../supabase/tests/helpers.mjs';

// Small deterministic random generator, so a seed always gives the same business.
export function rng(seed) {
  let a = seed >>> 0;
  const next = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    int: (min, max) => min + Math.floor(next() * (max - min + 1)),
    pick: (list) => list[Math.floor(next() * list.length)],
    chance: (p) => next() < p,
    shuffle: (list) => [...list].sort(() => next() - 0.5),
  };
}

// Product catalogues by business type: [name, price in whole currency units].
// These are example stock items for the simulator, not conversation text.
const catalogue = {
  retail: [['Plain T-shirt', 5000], ['Ankara fabric (6 yards)', 12000], ['Phone case', 2500], ['Leather slippers', 7000], ['Face cap', 3000], ['Ladies handbag', 15000], ['Wristwatch', 9500], ['Earphones', 4000], ['Perfume (50ml)', 8500], ['Belt', 3500]],
  wholesale: [['Indomie (carton)', 9800], ['Peak milk (carton)', 21000], ['Rice (50kg bag)', 78000], ['Groundnut oil (25L)', 52000], ['Sugar (50kg bag)', 61000], ['Semovita (10kg)', 9500], ['Spaghetti (carton)', 14500], ['Tomato paste (carton)', 18000]],
  food: [['Jollof rice (plate)', 2500], ['Fried rice (plate)', 2500], ['Chicken (piece)', 2000], ['Small chops (pack)', 3000], ['Zobo (bottle)', 700], ['Meat pie', 800], ['Plantain (portion)', 700], ['Moi moi', 600]],
  manufacturing: [['Bar soap (dozen)', 4800], ['Liquid soap (5L)', 6500], ['Air freshener', 1800], ['Hand sanitiser (500ml)', 2200], ['Bleach (4L)', 3800], ['Detergent (2kg)', 4200]],
  dropshipping: [['Smart watch', 18000], ['Phone tripod', 6500], ['LED ring light', 12000], ['Wireless earbuds', 14000], ['Power bank', 11000], ['Laptop stand', 9000]],
  services: [['Haircut', 3000], ['Braiding', 15000], ['Phone repair', 8000], ['Home delivery', 2000], ['Laundry (bag)', 4000]],
};

const debtorNames = ['John', 'Mama Tunde', 'Chidi', 'Aisha', 'Emeka', 'Ngozi', 'Bola', 'Musa', 'Funmi', 'Kelechi', 'Halima', 'Segun'];
const countries = [
  { code: 'NG', currency: 'NGN', timezone: 'Africa/Lagos', weight: 8, scale: 1 },
  { code: 'GH', currency: 'GHS', timezone: 'Africa/Accra', weight: 1, scale: 0.01 },
  { code: 'GB', currency: 'GBP', timezone: 'Europe/London', weight: 1, scale: 0.0007 },
];

const DAY = 86_400_000;

export async function simulateBusiness(db, seed, now = new Date()) {
  const r = rng(seed);
  // IDs come from the seed too, so ties in any ordering break the same way every run.
  const ids = rng(seed ^ 0x5eed);
  const hex = (n) => Array.from({ length: n }, () => Math.floor(ids.next() * 16).toString(16)).join('');
  const uuid = () => `${hex(8)}-${hex(4)}-4${hex(3)}-${'89ab'[Math.floor(ids.next() * 4)]}${hex(3)}-${hex(12)}`;
  const createUser = async () => {
    const id = uuid();
    await db.query('insert into auth.users (id) values ($1)', [id]);
    return id;
  };
  const type = r.pick(Object.keys(catalogue));
  const country = r.pick(countries.flatMap((c) => Array(c.weight).fill(c)));
  const minor = (units) => Math.max(1, Math.round(units * country.scale)) * 100;

  const owner = await createUser();
  const staff = await createUser();
  const businessId = uuid();
  await as(db, owner, (tx) =>
    tx.query(`select public.create_business($1, $2, $3, $4, $5, $6)`, [businessId, `Business ${seed}`, type, country.code, country.currency, country.timezone]),
  );
  await db.query(`insert into public.business_members (business_id, user_id, role) values ($1, $2, 'staff')`, [businessId, staff]);

  // Products: price, a buying cost (sometimes unknown), opening stock, alerts.
  const items = r.shuffle(catalogue[type]).slice(0, r.int(4, catalogue[type].length));
  const products = [];
  await as(db, owner, async (tx) => {
    for (const [name, price] of items) {
      const id = uuid();
      const priceMinor = minor(price);
      const cost = type === 'services' || r.chance(0.1) ? null : Math.round(priceMinor * (0.5 + r.next() * 0.35));
      const track = type !== 'services';
      const opening = track ? r.int(4, 60) : 0;
      const low = track && r.chance(0.7) ? r.int(2, 8) : null;
      await tx.query(`select public.create_product($1, $2, $3, $4, $5, $6, null, null, null, $7, $8)`, [businessId, id, name, priceMinor, cost, opening, track, low]);
      products.push({ id, name, price: priceMinor, cost, track, low });
    }
  });

  // A moment on a past day (UTC hours), never later than now.
  const startOfToday = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const at = (daysAgo, hour) => new Date(Math.min(startOfToday - daysAgo * DAY + hour * 3_600_000, now.getTime() - 60_000)).toISOString();
  const stockOf = async (tx, id) => Number((await tx.query(`select stock_quantity from public.products where id = $1`, [id])).rows[0].stock_quantity);
  const debts = [];
  // Some businesses are brand new or quiet, so "nothing yet", "nobody owes"
  // and "only one person owes" answers get real examples too.
  const fresh = r.chance(0.2);
  const tradingDays = fresh ? r.int(0, 3) : r.int(20, 35);
  const salesPerDay = fresh || r.chance(0.15) ? [0, 3] : [1, 10];
  const creditRate = r.chance(0.25) ? 0.02 : 0.12;

  // About a month of trading, oldest first.
  for (let daysAgo = tradingDays; daysAgo >= 0; daysAgo--) {
    const seller = r.chance(0.3) ? staff : owner;
    await as(db, seller, async (tx) => {
      const sales = r.int(...salesPerDay);
      for (let i = 0; i < sales; i++) {
        const hour = r.int(8, 20);
        if (daysAgo === 0 && hour > now.getUTCHours()) continue; // nothing in the future
        const lines = r.shuffle(products).slice(0, r.int(1, Math.min(3, products.length))).map((p) => {
          const qty = r.int(1, 4);
          const discount = r.chance(0.25) ? 1 - r.int(3, 15) / 100 : 1;
          return { product_id: p.id, quantity: qty, total_minor: Math.round(p.price * qty * discount) };
        });
        const total = lines.reduce((s, l) => s + l.total_minor, 0);
        const saleId = uuid();
        if (r.chance(creditRate) && total > 200) {
          const debtId = uuid();
          const paid = r.chance(0.5) ? 0 : Math.round(total * r.int(2, 6) / 10);
          await tx.query(`select public.record_credit_sale($1, $2, $3, $4::jsonb, $5, $6, ($7::timestamptz)::date + $8::int, $7)`, [
            saleId, debtId, businessId, JSON.stringify(lines), paid, r.pick(debtorNames), at(daysAgo, hour), r.int(3, 14),
          ]);
          debts.push({ id: debtId, balance: total - paid });
        } else {
          await tx.query(`select public.record_sale($1, $2, $3::jsonb, $4)`, [saleId, businessId, JSON.stringify(lines), at(daysAgo, hour)]);
          if (r.chance(0.03) && seller === owner) await tx.query(`select public.reverse_entry($1, $2, 'Recorded twice')`, [uuid(), saleId]);
        }
      }
    });

    await as(db, owner, async (tx) => {
      // Restock what's running low now and then.
      for (const p of products.filter((x) => x.track)) {
        if ((await stockOf(tx, p.id)) <= (p.low ?? 3) && r.chance(0.6)) {
          const qty = r.int(10, 40);
          const unit = p.cost ?? Math.round(p.price * 0.7);
          await tx.query(`select public.record_stock_purchase($1, $2, $3::jsonb, $4)`, [uuid(), businessId, JSON.stringify([{ product_id: p.id, quantity: qty, total_minor: unit * qty }]), at(daysAgo, 7)]);
        }
      }
      // Running costs.
      for (let i = r.int(0, fresh ? 1 : 2); i > 0; i--) {
        const category = r.pick(['transport', 'transport', 'delivery', 'packaging', 'electricity', 'internet', 'repairs', 'other']);
        await tx.query(`select public.record_money_entry($1, $2, 'expense', $3, $4, $5)`, [uuid(), businessId, minor(r.int(5, 60) * 100), at(daysAgo, r.int(8, 18)), category]);
      }
      if (daysAgo % 30 === 3) await tx.query(`select public.record_money_entry($1, $2, 'expense', $3, $4, 'rent')`, [uuid(), businessId, minor(r.int(30, 150) * 1000), at(daysAgo, 9)]);
      if (r.chance(0.15)) await tx.query(`select public.record_money_entry($1, $2, 'owner_withdrawal', $3, $4)`, [uuid(), businessId, minor(r.int(5, 50) * 1000), at(daysAgo, 19)]);
      if (r.chance(0.02)) await tx.query(`select public.record_money_entry($1, $2, 'financing_in', $3, $4, null, 'Cooperative')`, [uuid(), businessId, minor(r.int(50, 300) * 1000), at(daysAgo, 11)]);
      // Some debts get paid back, in part or in full.
      for (const d of debts.filter((x) => x.balance > 0)) {
        if (r.chance(0.08)) {
          const amount = r.chance(0.5) ? d.balance : Math.max(1, Math.round(d.balance / 2));
          await tx.query(`select public.record_debt_payment($1, $2, $3, $4)`, [uuid(), d.id, amount, at(daysAgo, 16)]);
          d.balance -= amount;
        }
      }
    });
  }

  return { seed, businessId, owner, staff, type, currency: country.currency, timezone: country.timezone, products: products.map((p) => p.name) };
}
