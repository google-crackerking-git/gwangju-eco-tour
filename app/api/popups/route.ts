import { NextResponse } from 'next/server';
import { getCachedActivePopups } from '@/lib/popups';
import { isPopupWithinPeriod } from '@/lib/popup-utils';

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const now = new Date();
    const activeCandidates = await getCachedActivePopups();

    const activePopups = activeCandidates.filter((item) =>
      isPopupWithinPeriod(item, now)
    );

    return NextResponse.json(
      {
        success: true,
        data: activePopups[0] || null,
        items: activePopups,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60',
        },
      }
    );
  } catch (error) {
    console.error('[Public Popups GET Error]', error);
    return NextResponse.json({ success: true, data: null, items: [] });
  }
}
