import * as Sentry from '@sentry/nextjs';
import { webSentryOptions } from './src/lib/sentry-options';

const options = webSentryOptions();
if (options) Sentry.init(options);
