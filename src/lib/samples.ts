export interface SamplePreset {
  id: string;
  label: string;
  channel: string;
  text: string;
}

export const SAMPLE_PRESETS: SamplePreset[] = [
  {
    id: "local-business-website",
    label: "Local Business Website",
    channel: "Email",
    text: "Build a modern website quickly for our local business. Keep it simple and clean, make sure it works well on phones, and let us know ASAP.",
  },
  {
    id: "mobile-app-mvp",
    label: "Mobile App MVP",
    channel: "WhatsApp",
    text: "Need an Android app for our delivery drivers. Should track orders in real time, have a simple login, and look professional. Budget is tight, need it by next month.",
  },
  {
    id: "ecommerce-redesign",
    label: "E-Commerce Redesign",
    channel: "Direct Message",
    text: "Revamp our Shopify store to boost sales. Add a better checkout, clean product pages, and WhatsApp chat. We'll send logos later.",
  },
];
