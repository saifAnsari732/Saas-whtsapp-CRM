import { NextResponse } from 'next/server';
import { PLAN_CONFIGS } from '@/lib/billing/plan-features';

export async function GET() {
  try {
    const plans = Object.values(PLAN_CONFIGS);
    return NextResponse.json({ plans });
  } catch (error: any) {
    console.error('Error fetching plans:', error);
    return NextResponse.json(
      { error: 'Failed to fetch billing plans' },
      { status: 500 }
    );
  }
}
