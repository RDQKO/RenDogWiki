import { source } from '../../_lib/server';
import mob from '../../_lib/mob.json';
import weapon from '../../_lib/weapon.json';
import box from '../../_lib/box.json';

// On-demand static JSON. Admin publication invalidates just the affected path.
export const dynamic = 'force-static';
export const revalidate = 3600;
export async function GET(_: Request, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params;
  if (!['mob', 'weapon', 'package', 'box', 'price'].includes(kind))
    return new Response(null, { status: 404 });
  try {
    return Response.json({ data: await source(kind) });
  } catch {
    // A preview environment may not have the RDCalc schema yet.
    const data =
      kind === 'price'
        ? {}
        : kind === 'mob'
          ? mob
          : kind === 'weapon'
            ? weapon
            : { entries: kind === 'box' ? box : [], revision: 0 };
    return Response.json({ data, fallback: true });
  }
}
