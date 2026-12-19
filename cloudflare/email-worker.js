// Sendera email imports: paste this into a Cloudflare Worker and route *@trips.getsendera.com to it.
// It hands each email to Sendera, which reads the booking and adds it to the right trip.
const SENDERA = 'https://qkfspkvhlsjcxlxpvjho.supabase.co/functions/v1/email-in';

export default {
  async email(message) {
    const raw = await new Response(message.raw).arrayBuffer();
    const res = await fetch(SENDERA, {
      method: 'POST',
      headers: { 'content-type': 'message/rfc822', 'x-to': message.to, 'x-from': message.from },
      body: raw,
    });
    if (res.status === 404) message.setReject('Sendera: there is no trip with this address. Copy it again from the Bookings tab.');
    else if (res.status === 403) message.setReject('Sendera: send this from the email you use for Sendera. Only people on the trip can add bookings.');
    else if (res.status === 429) message.setReject('Sendera: this trip got a lot of emails today. Try again tomorrow.');
  },
};
