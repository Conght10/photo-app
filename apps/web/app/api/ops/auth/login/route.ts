import { loginHandler } from '../../../../../src/ops/handlers';
import { anonymousRoute } from '../../../../../src/ops/route';

export const dynamic = 'force-dynamic';

export const POST = anonymousRoute(loginHandler);
