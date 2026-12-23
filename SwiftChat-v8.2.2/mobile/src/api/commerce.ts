import { supabase } from './supabase';
import { useAppStore } from '@/stores/appStore';

// Columns follow src/integrations/supabase/types.ts of the web app (commerce_orders, products, commerce_payment_links).

export type OrderRow = {
  id: string;
  order_number: string | null;
  status: string;
  payment_status: string | null;
  fulfillment_status: string | null;
  total: number | null;
  currency: string | null;
  channel: string | null;
  placed_at: string | null;
  created_at: string;
};
export type ProductRow = {
  id: string;
  name: string;
  sku: string | null;
  price: number | null;
  sale_price: number | null;
  currency: string | null;
  stock_quantity: number | null;
  track_inventory: boolean | null;
  status: string | null;
  image_url: string | null;
};
export type PaymentLinkRow = {
  id: string;
  amount: number | null;
  paid_amount: number | null;
  currency: string | null;
  status: string;
  customer_name: string | null;
  description: string | null;
  url: string | null;
  created_at: string;
};

const ws = () => useAppStore.getState().activeWorkspace ?? "";

export async function listOrders(): Promise<OrderRow[]> {
  const { data, error } = await supabase
      .from('commerce_orders')
      .select('id, order_number, status, payment_status, fulfillment_status, total, currency, channel, placed_at, created_at')
      .eq('workspace_id', ws())
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as OrderRow[];
}

export async function listProducts(): Promise<ProductRow[]> {
  const { data, error } = await supabase
      .from('products')
      .select('id, name, sku, price, sale_price, currency, stock_quantity, track_inventory, status, image_url')
      .eq('workspace_id', ws())
    .is('deleted_at', null)
    .order('name')
    .limit(200);
  if (error) throw error;
  return (data ?? []) as ProductRow[];
}

export async function listPaymentLinks(): Promise<PaymentLinkRow[]> {
  const { data, error } = await supabase
      .from('commerce_payment_links')
      .select('id, amount, paid_amount, currency, status, customer_name, description, url, created_at')
      .eq('workspace_id', ws())
    .order('created_at', { ascending: false })
    .limit(100);
  if (error) throw error;
  return (data ?? []) as PaymentLinkRow[];
}
