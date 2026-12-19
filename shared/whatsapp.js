/** `number` with the country code and without +, for example 989121234567. */
export const whatsappUrl = (number, text) =>
  `https://wa.me/${number}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
