import { catalogListHandler, catalogUpsertHandler } from '../../../../src/ops/handlers';
import { route } from '../../../../src/ops/route';

export const dynamic = 'force-dynamic';

export const GET = route(catalogListHandler);
export const POST = route(catalogUpsertHandler);
