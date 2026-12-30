import { createClient } from '@supabase/supabase-js';
import type { VercelRequest, VercelResponse } from '@vercel/node';

const roundCurrency = (value: number): number => {
  if (!Number.isFinite(value)) return 0;
  return Math.round((value + Number.EPSILON) * 100) / 100;
};

const isUuid = (v?: string) =>
  Boolean(v && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(v));

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ error: 'Method Not Allowed' });

  try {
    const { giftId, giftTitle, price, donorName, hostId = 'default', externalReference } = req.body || {};
    if (!donorName || !String(donorName).trim()) {
      return res.status(400).json({ error: 'Nome do presenteador é obrigatório.' });
    }

    const supabaseUrl = process.env.VITE_SUPABASE_URL || '';
    const supabaseKey = process.env.VITE_SUPABASE_ANON_KEY || '';
    const supabase = supabaseUrl && supabaseKey ? createClient(supabaseUrl, supabaseKey) : null;

    let authoritativeTitle = String(giftTitle || 'Presente');
    let authoritativePrice = Number(price);
    let isCustomAmountGift = false;

    if (supabase && giftId) {
      try {
        let giftData: any = null;
        const { data: extGift, error: extErr } = await supabase
          .from('gifts')
          .select('id, quantity, title, price, allow_custom_amount')
          .eq('id', giftId)
          .maybeSingle();

        if (!extErr && extGift) {
          giftData = extGift;
        } else {
          const { data: baseGift } = await supabase
            .from('gifts')
            .select('id, quantity, title, price')
            .eq('id', giftId)
            .maybeSingle();
          giftData = baseGift;
        }

        if (giftData) {
          if (giftData.title) authoritativeTitle = giftData.title;
          isCustomAmountGift = Boolean(giftData.allow_custom_amount) || Number(giftData.price) <= 0;
          if (!isCustomAmountGift && giftData.price !== undefined && giftData.price !== null && Number(giftData.price) > 0) {
            authoritativePrice = Number(giftData.price);
          }
          if (giftData.quantity !== undefined && giftData.quantity !== null) {
            try {
              const { getActiveReservationsCount } = await import('../server_store');
              const activeReservations = getActiveReservationsCount(giftId);
              if (giftData.quantity - activeReservations <= 0) {
                return res.status(400).json({ error: 'Este presente já está reservado aguardando confirmação.' });
              }
            } catch {}
          }
        }
      } catch {}
    }

    authoritativePrice = roundCurrency(authoritativePrice);
    if (!Number.isFinite(authoritativePrice) || authoritativePrice <= 0) {
      return res.status(400).json({ error: 'Valor do presente inválido.' });
    }
    if (isCustomAmountGift && (authoritativePrice < 1 || authoritativePrice > 100000)) {
      return res.status(400).json({ error: 'Informe um valor entre R$ 1,00 e R$ 100.000,00.' });
    }

    const extRef = externalReference || `${hostId}:${giftId || 'gift'}:manual_${Date.now()}`;
    const cleanAmount = roundCurrency(authoritativePrice);
    const cleanDonor = String(donorName).trim();

    let tx: any = {
      id: `tx_manual_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`,
      host_id: hostId,
      gift_id: giftId ? String(giftId) : undefined,
      giftTitle: authoritativeTitle,
      donorName: cleanDonor,
      amount: cleanAmount,
      grossAmount: cleanAmount,
      netAmount: cleanAmount,
      feeAmount: 0,
      method: 'Pix Direto',
      status: 'pending',
      date: new Date().toISOString(),
      external_reference: extRef
    };

    let savedInStore = false;
    try {
      const { createManualPixPendingTransaction } = await import('../server_store');
      tx = createManualPixPendingTransaction({
        hostId,
        giftId: String(giftId || 'gift'),
        giftTitle: authoritativeTitle,
        donorName: cleanDonor,
        amount: cleanAmount,
        externalReference: extRef
      });
      savedInStore = true;
    } catch {}

    let savedInDb = false;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
    const dbClient = supabaseUrl && serviceRoleKey
      ? createClient(supabaseUrl, serviceRoleKey)
      : supabase;

    if (dbClient && hostId && hostId !== 'default') {
      try {
        let effectiveUuid: string | null = isUuid(hostId) ? hostId : null;
        if (!effectiveUuid) {
          const { data: ev } = await dbClient.from('event_details').select('host_id').eq('slug', hostId).maybeSingle();
          if (ev?.host_id && isUuid(ev.host_id)) effectiveUuid = ev.host_id;
        }

        if (effectiveUuid) {
          const fullRow = {
            host_id: effectiveUuid,
            gift_title: authoritativeTitle,
            gift_id: giftId || null,
            donor_name: cleanDonor,
            amount: cleanAmount,
            method: 'Pix Direto',
            status: 'pending',
            external_reference: extRef,
            date: new Date().toISOString()
          };
          const baseRow = {
            host_id: effectiveUuid,
            gift_title: authoritativeTitle,
            donor_name: cleanDonor,
            amount: cleanAmount,
            method: 'Pix Direto',
            status: 'pending',
            date: new Date().toISOString()
          };

          if (serviceRoleKey) {
            const { data: ins1, error: err1 } = await dbClient.from('transactions').insert([fullRow]).select().maybeSingle();
            if (!err1) {
              savedInDb = true;
              if (ins1?.id) {
                tx.id = ins1.id;
                tx.host_id = effectiveUuid;
              }
            } else {
              const { data: ins2, error: err2 } = await dbClient.from('transactions').insert([baseRow]).select().maybeSingle();
              if (!err2) {
                savedInDb = true;
                if (ins2?.id) {
                  tx.id = ins2.id;
                  tx.host_id = effectiveUuid;
                }
              } else {
                console.warn('Could not record manual pix in Supabase (admin):', err1?.message, err2?.message);
              }
            }
          } else {
            // Public anon key only has INSERT RLS policy (no SELECT). Do not chain .select() or Postgres rejects RETURNING *.
            const { error: err1 } = await dbClient.from('transactions').insert([fullRow]);
            if (!err1) {
              savedInDb = true;
              tx.host_id = effectiveUuid;
            } else {
              const { error: err2 } = await dbClient.from('transactions').insert([baseRow]);
              if (!err2) {
                savedInDb = true;
                tx.host_id = effectiveUuid;
              } else {
                console.warn('Could not record manual pix in Supabase (anon):', err1?.message, err2?.message);
              }
            }
          }
        }
      } catch (supErr) {
        console.warn('Could not record manual pix in Supabase:', supErr);
      }
    }

    if (supabase && hostId !== 'default' && !savedInDb && !savedInStore) {
      return res.status(500).json({ error: 'Não foi possível registrar o Pix Direto. Tente novamente.' });
    }

    return res.status(200).json({ success: true, transaction: tx, external_reference: extRef, savedInDb });
  } catch {
    return res.status(500).json({ error: 'Falha ao registrar Pix Direto.' });
  }
}
