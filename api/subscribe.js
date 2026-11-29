// The Thursday Weekend — email signup endpoint for wkndo.com
//
// PROVIDER HOOK — collection goes live when ONE of these Vercel env vars is set:
//   BUTTONDOWN_API_KEY    -> subscriber is created in Buttondown (https://buttondown.com),
//                            with the chosen city stored in subscriber metadata.
//                            Free tier covers the first 100 subscribers.
//   SUBSCRIBE_WEBHOOK_URL -> the signup JSON {email, city, source, ts} is POSTed to
//                            that URL instead (e.g. a Google Sheet / Make / Zapier webhook).
//
// Until one is set, the endpoint answers 503 { ok:false, code:'not_configured' }
// and the site shows an honest "signups open very soon" note — no fake captures.

var CITIES = [
  'Miami', 'New York', 'Los Angeles', 'Chicago', 'Houston', 'Phoenix',
  'San Diego', 'Dallas', 'Seattle', 'Boston', 'Denver', 'Atlanta',
  'Las Vegas', 'Orlando', 'Nashville', 'Austin', 'Portland', 'San Francisco',
  'New Orleans', 'Washington DC', 'Columbus', 'Charlotte', 'Kansas City',
  'Sacramento', 'Salt Lake City', 'Richmond', 'Other'
];

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'POST') return res.status(405).json({ ok: false, error: 'Method not allowed' });

  var body = req.body || {};
  var email = String(body.email || '').trim().toLowerCase();
  var city = String(body.city || '').trim();
  var source = String(body.source || 'site').slice(0, 24);

  // Honeypot: real users never fill the hidden "website" field.
  if (body.website) return res.status(200).json({ ok: true });

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email) || email.length > 120) {
    return res.status(400).json({ ok: false, error: 'Please enter a valid email address.' });
  }
  var cityOk = CITIES.some(function (c) { return c.toLowerCase() === city.toLowerCase(); });
  if (!cityOk) {
    return res.status(400).json({ ok: false, error: 'Please pick your city from the list.' });
  }
  // Normalise to the canonical spelling from the list.
  city = CITIES.filter(function (c) { return c.toLowerCase() === city.toLowerCase(); })[0];

  var signup = { email: email, city: city, source: source, ts: new Date().toISOString() };

  // --- Provider 1: Buttondown ---------------------------------------------
  var bdKey = process.env.BUTTONDOWN_API_KEY;
  if (bdKey) {
    try {
      var bdRes = await fetch('https://api.buttondown.email/v1/subscribers', {
        method: 'POST',
        headers: {
          'Authorization': 'Token ' + bdKey,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({
          email_address: email,
          metadata: { city: city, source: source },
          notes: 'The Thursday Weekend signup — home city: ' + city,
          referer_url: 'https://wkndo.com/'
        })
      });
      if (bdRes.ok) return res.status(200).json({ ok: true });
      var bdText = await bdRes.text();
      // Already on the list is a success from the visitor's point of view.
      if (/already|exists|subscribed/i.test(bdText)) {
        return res.status(200).json({ ok: true, already: true });
      }
      console.error('Buttondown error', bdRes.status, bdText.slice(0, 200));
      return res.status(502).json({ ok: false, error: 'Signup failed — please try again in a minute.' });
    } catch (err) {
      console.error('Buttondown fetch failed', err && err.message);
      return res.status(502).json({ ok: false, error: 'Signup failed — please try again in a minute.' });
    }
  }

  // --- Provider 2: generic webhook (Sheet / Make / Zapier) -----------------
  var hook = process.env.SUBSCRIBE_WEBHOOK_URL;
  if (hook) {
    try {
      var hRes = await fetch(hook, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(signup)
      });
      if (hRes.ok) return res.status(200).json({ ok: true });
      console.error('Webhook error', hRes.status);
      return res.status(502).json({ ok: false, error: 'Signup failed — please try again in a minute.' });
    } catch (err) {
      console.error('Webhook fetch failed', err && err.message);
      return res.status(502).json({ ok: false, error: 'Signup failed — please try again in a minute.' });
    }
  }

  // --- Not configured yet ---------------------------------------------------
  console.log('WKNDO_SIGNUP_NOT_CONFIGURED', JSON.stringify(signup));
  return res.status(503).json({ ok: false, code: 'not_configured' });
};
