import { type NextRequest, NextResponse } from 'next/server';

import { publicSessionSearchSchema } from './schema';

import { searchPublicSessions } from '@/app/(main)/sessions/adapter';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  const searchParams = request.nextUrl.searchParams;
  const parsed = publicSessionSearchSchema.safeParse({
    systems: searchParams.get('systems') ?? undefined,
    phases: searchParams.get('phases') ?? undefined,
    dateFrom: searchParams.get('dateFrom') ?? undefined,
    dateTo: searchParams.get('dateTo') ?? undefined,
    q: searchParams.get('q') ?? undefined,
    sort: searchParams.get('sort') ?? undefined,
    limit: searchParams.get('limit') ?? undefined,
    offset: searchParams.get('offset') ?? undefined,
  });

  if (!parsed.success) {
    return NextResponse.json(
      { error: '検索条件が正しくありません' },
      { status: 400 },
    );
  }

  const { systems, phases, dateFrom, dateTo, q, sort, limit, offset } =
    parsed.data;
  const result = await searchPublicSessions(
    {
      ...(systems && systems.length > 0 ? { systemIds: systems } : {}),
      phases,
      ...(dateFrom ? { dateFrom: new Date(`${dateFrom}T00:00:00.000Z`) } : {}),
      ...(dateTo ? { dateTo: new Date(`${dateTo}T00:00:00.000Z`) } : {}),
      ...(q ? { scenarioName: q } : {}),
    },
    sort,
    limit,
    offset,
  );

  if (!result.success) {
    return NextResponse.json({ error: result.error.message }, { status: 500 });
  }

  return NextResponse.json(result.data, {
    headers: { 'Cache-Control': 'private, no-store' },
  });
}
