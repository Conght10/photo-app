import { verificationDecisionHandler } from '../../../../../../src/ops/handlers';
import { route } from '../../../../../../src/ops/route';

export const dynamic = 'force-dynamic';

export const POST = route(verificationDecisionHandler);
