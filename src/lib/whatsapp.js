import { whatsappUrl } from '../../shared/whatsapp.js';
import { SITE } from '../content.js';

export const whatsappLink = (text) => whatsappUrl(SITE.whatsapp, text);
