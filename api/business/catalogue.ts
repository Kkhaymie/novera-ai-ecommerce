import {
  authenticatedUser, businessEnabled, businessInvitationsEnabled, getPool, json, reviewerAllowed,
  type VercelRequest, type VercelResponse,
} from '../../server/business-db.js';
import { eligibleSuppliers, listingFields, pilotCatalogueEnabled } from '../../server/pilot-catalogue.js';

const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
const pricePattern = /^(?:0|[1-9]\d{0,5})(?:\.\d{1,2})?$/;
const currencies = new Set(Intl.supportedValuesOf('currency'));

export default async function catalogue(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'no-store');
  if (!pilotCatalogueEnabled()) return json(res, 404, { error: 'The pilot catalogue is unavailable.' });

  const view = new URL(req.url ?? '/', 'https://novera.invalid').searchParams.get('view');
  const publicRead = view === 'shop' && req.method === 'GET';
  if (!publicRead && (view !== 'reviewer' || !['GET', 'POST'].includes(req.method ?? ''))) {
    return json(res, 405, { error: 'Choose an available catalogue action.' });
  }
  const user = publicRead ? null : await authenticatedUser(req);
  if (!publicRead && (!businessEnabled() || !user || !reviewerAllowed(user.id))) {
    return json(res, 403, { error: 'Reviewer access is required.' });
  }

  const body = req.body ?? {};
  const field = (key: string) => typeof body[key] === 'string' ? body[key].trim() as string : '';
  const action = field('action');
  const sku = field('sku').toUpperCase();
  const product = field('product');
  const specs = field('specifications');
  const price = field('price');
  const currency = field('currency');
  const delivery = field('delivery');
  const evidence = field('evidence');
  const stock = body.stock;
  const validDays = body.validDays;
  if (req.method === 'POST') {
    const valid = action === 'withdraw' ? uuid.test(field('id'))
      : action === 'publish' && uuid.test(field('supplierId')) && /^[A-Z0-9][A-Z0-9._/-]{0,63}$/.test(sku)
        && product.length >= 2 && product.length <= 160 && specs.length >= 2 && specs.length <= 1000
        && pricePattern.test(price) && Number(price) > 0 && currencies.has(currency)
        && Number.isSafeInteger(stock) && stock >= 0 && stock <= 1000000
        && delivery.length >= 2 && delivery.length <= 500 && evidence.length >= 2 && evidence.length <= 300
        && Number.isInteger(validDays) && validDays >= 1 && validDays <= 30;
    if (!valid) return json(res, 400, { error: 'Check the supplier, SKU, evidence, price, stock and confirmation period.' });
  }

  let client;
  try {
    client = await getPool().connect();
    await client.query('begin');
    await client.query(`select set_config('app.public_pilot_catalogue', $1, true),
      set_config('app.verification_reviewer', $2, true), set_config('app.user_id', $3, true)`,
    [publicRead ? 'on' : 'off', publicRead ? 'off' : 'on', user?.id ?? '']);

    if (publicRead) {
      const { rows } = await client.query(`select ${listingFields}
        from public.pilot_catalogue_listings where withdrawn_at is null and valid_until > now() and stock_quantity > 0
        order by product_name, id limit 100`);
      await client.query('commit');
      return json(res, 200, { listings: rows });
    }

    const supplierQuery = eligibleSuppliers(businessInvitationsEnabled());

    if (req.method === 'GET') {
      const { rows: suppliers } = await client.query(`${supplierQuery} order by name, organization_id limit 100`);
      const { rows: listings } = await client.query(`select ${listingFields}, evidence_reference, withdrawn_at
        from public.pilot_catalogue_listings order by confirmed_at desc, id limit 100`);
      await client.query('commit');
      return json(res, 200, { suppliers, listings });
    }

    const result = action === 'withdraw'
      ? await client.query(`update public.pilot_catalogue_listings set withdrawn_at = now(), recorded_by = $2
          where id = $1 and withdrawn_at is null returning id`, [field('id'), user!.id])
      : await client.query(`insert into public.pilot_catalogue_listings
          (supplier_id, supplier_name, sku, product_name, specifications, unit_price, currency, stock_quantity,
           delivery_terms, evidence_reference, confirmed_at, valid_until, recorded_by)
          select supplier.organization_id, supplier.name, $2, $3, $4, $5, $6, $7, $8, $9, now(),
                 now() + make_interval(days => $10::int), $11
          from (${supplierQuery}) supplier where supplier.organization_id = $1
          order by supplier.name limit 1
          on conflict (supplier_id, sku) do update set
            supplier_name = excluded.supplier_name, product_name = excluded.product_name,
            specifications = excluded.specifications, unit_price = excluded.unit_price,
            currency = excluded.currency, stock_quantity = excluded.stock_quantity,
            delivery_terms = excluded.delivery_terms, evidence_reference = excluded.evidence_reference,
            confirmed_at = excluded.confirmed_at, valid_until = excluded.valid_until,
            recorded_by = excluded.recorded_by, withdrawn_at = null
          returning id`,
        [field('supplierId'), sku, product, specs, price, currency, stock, delivery, evidence, validDays, user!.id]);
    await client.query('commit');
    return result.rowCount ? json(res, 200, { ok: true })
      : json(res, 409, { error: 'The supplier or listing is no longer eligible.' });
  } catch {
    await client?.query('rollback').catch(() => undefined);
    return json(res, 503, { error: 'Could not access the pilot catalogue.' });
  } finally {
    client?.release();
  }
}
