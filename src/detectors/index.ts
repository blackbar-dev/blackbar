import type { Detector } from '../core/types.js';
import { cardDetector } from './card.js';
import { emailDetector } from './email.js';
import { ibanDetector } from './iban.js';
import { ipDetector } from './ip.js';
import { macDetector } from './mac.js';
import { phoneDetector } from './phone.js';
import { taxIdDetector } from './tax-id.js';
import { urlDetector } from './url.js';

export const defaultDetectors: readonly Detector[] = [
  emailDetector,
  ibanDetector,
  ipDetector,
  cardDetector,
  urlDetector,
  macDetector,
  taxIdDetector,
  phoneDetector,
];

export {
  cardDetector,
  emailDetector,
  ibanDetector,
  ipDetector,
  macDetector,
  phoneDetector,
  taxIdDetector,
  urlDetector,
};
