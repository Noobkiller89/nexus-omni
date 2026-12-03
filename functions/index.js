const functions = require('firebase-functions');
const admin = require('firebase-admin');
const cors = require('cors')({ origin: true });
const axios = require('axios');

admin.initializeApp();
const db = admin.firestore();

// NEXUS OMNI — Dedicated Cloud API for Marshall Angle
// ═════════════════════════════════════════════════════════════════════════════

exports.nexusApi = functions.https.onRequest(async (req, res) => {
  cors(req, res, async () => {
    // SECURITY: Protect API with a secret key
    const authHeader = req.headers['x-nexus-key'];
    const nexusKey = 'marshall-nexus-secure-2026';
    
    const { method, path: reqPath, body, query } = req;
    
    // Firebase Hosting passes the full path /api/nexus/...
    let cleanPath = reqPath.replace(/^\/api\/nexus/, '').replace(/^\/nexusApi/, '').replace(/\/$/, '');
    if (!cleanPath) cleanPath = '/';
    
    // Health check is public
    if (cleanPath === '/health') return res.json({ success: true, status: 'cloud_active', cloud: true });

    if (authHeader !== nexusKey) {
      console.warn(`[NexusAPI] Unauthorized access attempt from ${req.ip} to ${cleanPath}`);
      return res.status(401).json({ error: 'Unauthorized: Invalid Nexus Key' });
    }

    console.log(`[NexusAPI] ${method} ${cleanPath}`);

    try {
      // 1. PROFILES
      if (cleanPath === '/profiles' && method === 'GET') {
        const snap = await db.collection('nexus_profiles').orderBy('updatedAt', 'desc').get();
        // IMPORTANT: id: doc.id goes LAST — Firestore document ID always wins
        const profiles = snap.docs.map(doc => ({ ...doc.data(), id: doc.id }));
        return res.json(profiles);
      }
      
      if (cleanPath === '/profiles' && method === 'POST') {
        // Strip any 'id' field — Firestore generates its own document ID
        const { id: _removed, ...cleanBody } = body || {};
        const docRef = await db.collection('nexus_profiles').add({
          ...cleanBody,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        const snap = await docRef.get();
        return res.status(201).json({ ...snap.data(), id: snap.id });
      }

      if (cleanPath.startsWith('/profiles/') && (method === 'PUT' || method === 'PATCH')) {
        const id = cleanPath.split('/')[2];
        await db.collection('nexus_profiles').doc(id).update({
          ...body,
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        return res.json({ success: true });
      }

      if (cleanPath.startsWith('/profiles/') && method === 'DELETE') {
        const id = cleanPath.split('/')[2];
        await db.collection('nexus_profiles').doc(id).delete();
        return res.json({ success: true });
      }

      // 2. ARCHIVE
      if (cleanPath === '/archive' && method === 'GET') {
        // Avoid composite index requirement: don't combine where() + orderBy() on different fields
        let q = db.collection('nexus_archive');
        if (query.profileId) {
          q = q.where('profileId', '==', query.profileId).limit(150);
        } else {
          q = q.orderBy('updatedAt', 'desc').limit(100);
        }
        const snap = await q.get();
        let archives = snap.docs.map(doc => ({ id: doc.id, ...doc.data() }));
        // Sort in-memory — no index needed
        archives.sort((a, b) => {
          const aTime = a.updatedAt?._seconds || 0;
          const bTime = b.updatedAt?._seconds || 0;
          return bTime - aTime;
        });
        if (query.profileId) archives = archives.slice(0, 100);
        return res.json(archives);
      }

      if (cleanPath === '/archive' && method === 'POST') {
        const docRef = await db.collection('nexus_archive').add({
          ...body,
          createdAt: admin.firestore.FieldValue.serverTimestamp(),
          updatedAt: admin.firestore.FieldValue.serverTimestamp()
        });
        const snap = await docRef.get();
        return res.status(201).json({ id: snap.id, ...snap.data() });
      }

      // 3. RSS PROXY
      // Primary: rss2json.com (JSON, avoids Google blocking server requests)
      // Fallback: direct with browser UA
      if (cleanPath === '/rss' && method === 'GET') {
        const url = query.url;
        if (!url) return res.status(400).send('Missing url');

        // Try rss2json first
        try {
          const rss2jsonUrl = `https://api.rss2json.com/v1/api.json?rss_url=${encodeURIComponent(url)}`;
          const r = await axios.get(rss2jsonUrl, { timeout: 10000 });
          if (r.data && r.data.status === 'ok') {
            res.set('Content-Type', 'application/json');
            return res.json(r.data);
          }
        } catch (rss2err) {
          console.warn('[RSS] rss2json failed:', rss2err.message);
        }

        // Fallback: direct proxy with browser UA
        try {
          const r = await axios.get(url, {
            headers: {
              'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36',
              'Accept': 'application/rss+xml, application/xml, text/xml, */*',
              'Accept-Language': 'es-419,es;q=0.9'
            },
            timeout: 10000
          });
          res.set('Content-Type', r.headers['content-type'] || 'application/xml');
          return res.send(r.data);
        } catch (directErr) {
          console.error('[RSS] All proxies failed:', directErr.message);
          return res.status(502).json({ error: 'RSS feed unreachable', details: directErr.message });
        }
      }

      // 4. GOOGLE CUSTOM SEARCH PROXY — API key segura en el servidor
      if (cleanPath === '/search' && method === 'GET') {
        const GOOGLE_SEARCH_KEY = process.env.GOOGLE_SEARCH_KEY;
        const GOOGLE_SEARCH_CX  = 'b35d386e2db1e4741';

        const rawQ = query.q || '';
        const queries = rawQ.split('|').map(s => s.trim()).filter(Boolean).slice(0, 4);
        if (queries.length === 0) return res.status(400).json({ error: 'Missing q param' });

        const searchType = query.searchType || 'image';
        const num        = Math.min(parseInt(query.num || '6', 10), 10);

        try {
          const results = await Promise.all(queries.map(async (q) => {
            const url = `https://www.googleapis.com/customsearch/v1?key=${GOOGLE_SEARCH_KEY}&cx=${GOOGLE_SEARCH_CX}&q=${encodeURIComponent(q)}&searchType=${searchType}&num=${num}&imgSize=large&safe=active`;
            const r = await axios.get(url, { timeout: 12000 });
            return (r.data?.items || []).map(item => ({
              link:      item.link,
              title:     item.title,
              thumbnail: item.image?.thumbnailLink || item.link,
            }));
          }));
          const allItems = results.flat();
          console.log(`[Search] ${allItems.length} results for "${rawQ}"`);
          return res.json({ success: true, items: allItems, total: allItems.length });
        } catch (searchErr) {
          console.error('[Search] Failed:', searchErr.response?.data || searchErr.message);
          return res.status(searchErr.response?.status || 502).json({
            error: 'Search failed',
            details: searchErr.response?.data?.error?.message || searchErr.message
          });
        }
      }

      return res.status(404).json({ error: 'Endpoint not found in Cloud Nexus API' });


    } catch (err) {
      console.error('[NexusAPI] Error:', err.message);
      return res.status(500).json({ error: err.message });
    }
  });
});
