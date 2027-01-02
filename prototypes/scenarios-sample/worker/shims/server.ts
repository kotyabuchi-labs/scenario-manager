/** next/server のうち、Route Handler が使うものだけ */
export const NextResponse = {
  json: (data: unknown, init?: ResponseInit) => Response.json(data, init),
};
