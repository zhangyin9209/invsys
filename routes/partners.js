// routes/partners.js —— 客商管理
const express = require('express');
const router = express.Router();
const { db } = require('../db');
const { auth } = require('../middleware/auth');

router.get('/', auth, (req, res) => {
    res.json(db.prepare('SELECT * FROM t_partner ORDER BY code').all());
});

router.post('/', auth, (req, res) => {
    const b = req.body || {};
    if (!b.code || !b.name) return res.status(400).json({ error: '客商编码和名称必填' });
    try {
        const r = db.prepare(`INSERT INTO t_partner
      (code, name, type, contact, phone, address, tax_no, status, remark)
      VALUES (?,?,?,?,?,?,?,?,?)`).run(
            String(b.code).trim(), String(b.name).trim(), Number(b.type) || 1,
            b.contact || '', b.phone || '', b.address || '', b.tax_no || '',
            b.status == 0 ? 0 : 1, b.remark || '',
        );
        res.json({ id: r.lastInsertRowid });
    } catch (e) {
        res.status(400).json({ error: '客商编码已存在' });
    }
});

router.put('/:id', auth, (req, res) => {
    const b = req.body || {};
    if (!b.code || !b.name) return res.status(400).json({ error: '客商编码和名称必填' });
    try {
        db.prepare(`UPDATE t_partner SET
      code = ?, name = ?, type = ?, contact = ?, phone = ?, address = ?, tax_no = ?, status = ?, remark = ?
      WHERE id = ?`).run(
            String(b.code).trim(), String(b.name).trim(), Number(b.type) || 1,
            b.contact || '', b.phone || '', b.address || '', b.tax_no || '',
            b.status == 0 ? 0 : 1, b.remark || '', req.params.id,
        );
        res.json({ ok: true });
    } catch (e) {
        res.status(400).json({ error: '客商编码已存在' });
    }
});

router.delete('/:id', auth, (req, res) => {
    db.prepare('DELETE FROM t_partner WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
});

module.exports = router;
