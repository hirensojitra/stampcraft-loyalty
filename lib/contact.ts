/** Who to contact for pricing, setup and unlocking card styles. */
export const CONTACT = { name: "Hiren Sojitra", phone: "9429558759", display: "+91 94295 58759" } as const;

export const contactWhatsApp = (text: string) => `https://wa.me/91${CONTACT.phone}?text=${encodeURIComponent(text)}`;
export const contactTel = `tel:+91${CONTACT.phone}`;
