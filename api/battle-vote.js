// Battle 2.0 — shared group vote tally for Weekend Battle (Playbook Move 2).
//
// Storage adapter: talks to an Upstash-compatible Redis REST API. It works with
// either set of env vars, whichever the Vercel project has:
//   - Vercel KV:        KV_REST_API_URL        + KV_REST_API_TOKEN
//   - Upstash direct:   UPSTASH_REDIS_REST_URL + UPSTASH_REDIS_REST_TOKEN
// If neither is configured, the endpoint answers { storage: false } and the
// client falls back to the honest on-device tally (labelled as such in the UI).
// No vote total is ever invented here: counts come only from the store.
//
//   GET  /api/battle-vote?battle=<city>~<slug1>~<slug2>   -> { storage, votes: [a, b] | null }
//   POST /api/battle-vote  { battle: "<city>~<slug1>~<slug2>", side: 0|1 } -> same, after increment
module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();
  if (req.method !== 'GET' && req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  var battle = '';
  var side = -1;
  if (req.method === 'GET') {
    battle = (req.query && req.query.battle) || '';
  } else {
    var body = req.body || {};
    if (typeof body === 'string') { try { body = JSON.parse(body); } catch (e) { body = {}; } }
    battle = body.battle || '';
    side = parseInt(body.side, 10);
  }

  // Battle key format: <citycode>~<dest-slug>~<dest-slug> (same as the ?battle= share param).
  if (!/^[a-z0-9]+~[a-z0-9][a-z0-9-]*~[a-z0-9][a-z0-9-]*$/.test(battle) || battle.length > 120) {
    return res.status(400).json({ error: 'bad battle key' });
  }
  if (req.method === 'POST' && side !== 0 && side !== 1) {
    return res.status(400).json({ error: 'bad side' });
  }

  var restUrl = process.env.KV_REST_API_URL || process.env.UPSTASH_REDIS_REST_URL;
  var restToken = process.env.KV_REST_API_TOKEN || process.env.UPSTASH_REDIS_REST_TOKEN;
  if (!restUrl || !restToken) {
    // Storage not switched on yet — client keeps on-device votes. Nothing faked.
    return res.status(200).json({ storage: false, votes: null });
  }

  async function redis(cmd) {
    var r = await fetch(restUrl, {
      method: 'POST',
      headers: { 'Authorization': 'Bearer ' + restToken, 'Content-Type': 'application/json' },
      body: JSON.stringify(cmd)
    });
    if (!r.ok) throw new Error('store ' + r.status);
    var j = await r.json();
    if (j.error) throw new Error('store error');
    return j.result;
  }

  var key = 'battle:' + battle;
  try {
    if (req.method === 'POST') {
      await redis(['HINCRBY', key, String(side), 1]);
    }
    var flat = await redis(['HGETALL', key]);
    var votes = [0, 0];
    if (Array.isArray(flat)) {
      for (var i = 0; i + 1 < flat.length; i += 2) {
        if (flat[i] === '0') votes[0] = parseInt(flat[i + 1], 10) || 0;
        if (flat[i] === '1') votes[1] = parseInt(flat[i + 1], 10) || 0;
      }
    }
    res.setHeader('Cache-Control', 'no-store');
    return res.status(200).json({ storage: true, votes: votes });
  } catch (err) {
    // Store unreachable — degrade to on-device behaviour rather than fake numbers.
    return res.status(200).json({ storage: false, votes: null });
  }
};
