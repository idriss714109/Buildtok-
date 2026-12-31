const { createClient } = require('@supabase/supabase-js');

module.exports = async function handler(req, res) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, DELETE, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

  if (req.method === 'OPTIONS') return res.status(200).end();

  const supabase = createClient(
    process.env.SUPABASE_URL,
    process.env.SUPABASE_SERVICE_ROLE_KEY || process.env.SUPABASE_ANON_KEY
  );

  const { appSlug, collection, action, data, recordId } =
    req.method === 'GET' ? req.query : (req.body || {});

  if (!appSlug || !collection) {
    return res.status(400).json({ error: 'Ana bukatar appSlug da collection' });
  }

  try {
    if (req.method === 'GET' || action === 'list') {
      const { data: records, error } = await supabase
        .from('app_records')
        .select('*')
        .eq('app_slug', appSlug.toLowerCase())
        .eq('collection_name', collection)
        .order('created_at', { ascending: false });

      if (error) throw error;
      return res.status(200).json({ records });
    }

    if (req.method === 'POST' && action === 'insert') {
      const { data: inserted, error } = await supabase
        .from('app_records')
        .insert([{ app_slug: appSlug.toLowerCase(), collection_name: collection, record_data: data }])
        .select()
        .single();

      if (error) throw error;
      return res.status(201).json({ record: inserted });
    }

    if (req.method === 'DELETE' || action === 'delete') {
      const { error } = await supabase
        .from('app_records')
        .delete()
        .eq('id', recordId)
        .eq('app_slug', appSlug.toLowerCase());

      if (error) throw error;
      return res.status(200).json({ success: true });
    }

    return res.status(400).json({ error: 'Action ba daidai ba' });
  } catch (err) {
    return res.status(500).json({ error: err.message });
  }
};
