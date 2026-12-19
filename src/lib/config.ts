// One place for app-wide settings. The name is a working title: change it here.
export const APP_NAME = 'Sendera';

// These are the public ("publishable") Supabase values. They are safe to ship in
// the app: Row Level Security in the database decides what each person can see.
export const SUPABASE_URL = 'https://qkfspkvhlsjcxlxpvjho.supabase.co';
export const SUPABASE_KEY = 'sb_publishable_yuCuOP_4Fo0qWx4Td3NAUA_ii7am2QG';

// Where the website lives. Invite links point here so friends can open them on any device.
export const WEB_URL = 'https://getsendera.com';

// Where people reach us for help or bug reports.
export const SUPPORT_EMAIL = 'getsendera@gmail.com';

// Each trip's booking inbox is <trip inbox_code>@INBOX_DOMAIN (Cloudflare Email Routing -> email-in function).
export const INBOX_DOMAIN = 'trips.getsendera.com';

// Public links for supporting Sendera. Leave empty to hide the buttons.
// TIP_URL: a Ko-fi or Buy Me a Coffee page. FOUNDING_URL: a Stripe Payment Link for the Founding member pre-sale.
// Both stay hidden in the iPhone app, where Apple requires its own payments for this.
export const TIP_URL = 'https://ko-fi.com/sendera';
export const FOUNDING_URL = 'https://buy.stripe.com/28E3cvfjN6zm8qxcwb6Vq00';
export const FOUNDING = { price: '$19.99', normal: '$29.99', spots: 100 };

// Stripe Payment Links for the paid plans (web only, hidden in the iPhone app).
// Leave one empty to show "Opening soon" for that plan. The stripe-webhook edge function
// turns the plan on after payment, matched by price (see the comment at its top).
// PORTAL_URL: Stripe's customer portal login link, where people cancel or switch plans.
export const PAY_LINKS = {
  premiumMonth: 'https://buy.stripe.com/8x2bJ1efJf5S0Y5ao36Vq01',
  premiumYear: 'https://buy.stripe.com/fZuaEXc7Bg9WbCJbs76Vq02',
  plusMonth: 'https://buy.stripe.com/5kQcN5gnR1f2gX33ZF6Vq03',
  plusYear: 'https://buy.stripe.com/9B6cN5c7Be1O8qx7bR6Vq04',
  tripPass: 'https://buy.stripe.com/3cIfZh1sX7DqbCJbs76Vq05',
};
export const PORTAL_URL = 'https://billing.stripe.com/p/login/28E3cvfjN6zm8qxcwb6Vq00';
