import { NextRequest, NextResponse } from 'next/server';

import { isTokenExpired } from '@/lib/helpers/token';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const BACKEND = process.env.MEDUSA_BACKEND_URL || 'http://localhost:9000';
const KEY = process.env.NEXT_PUBLIC_MEDUSA_PUBLISHABLE_KEY || '';

/**
 * GET /api/invoice/<order id> → the order's PDF invoice, downloaded with the
 * customer's login (the backend checks the order is theirs).
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ orderId: string }> }) {
  const { orderId } = await params;
  const token = request.cookies.get('_medusa_jwt')?.value;
  if (!token || isTokenExpired(token)) {
    return NextResponse.json({ message: 'Please log in to download your invoice.' }, { status: 401 });
  }
  if (!/^order_[A-Za-z0-9]+$/.test(orderId)) {
    return NextResponse.json({ message: 'Order not found' }, { status: 404 });
  }

  const res = await fetch(`${BACKEND}/store/orders/${orderId}/invoice`, {
    headers: { authorization: `Bearer ${token}`, 'x-publishable-api-key': KEY },
    cache: 'no-store'
  }).catch(() => null);
  if (!res?.ok) {
    return NextResponse.json({ message: 'Invoice not available' }, { status: res?.status === 404 ? 404 : 502 });
  }

  return new NextResponse(res.body, {
    headers: {
      'content-type': 'application/pdf',
      'content-disposition': res.headers.get('content-disposition') || `attachment; filename="invoice-${orderId}.pdf"`,
      'cache-control': 'private, no-store'
    }
  });
}
