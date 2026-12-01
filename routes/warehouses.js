const express = require('express');
const router = express.Router();
const { db } = require('../db');              // ../ 退一层到 invsys 根目录
const { auth } = require('../middleware/auth');

/* ---------------- 仓库 ---------------- */
router.get('/', auth, (req, res) => {
    res.json(db.prepare('SELECT * FROM t_warehouse ORDER BY code').all());
});

router.post('/', auth, (req, res) => {
    const b = req.body || {};
    if (!b.code || !b.name) return res.status(400).json({ error: '仓库编码和名称必填' });
    try {
        const r = db.prepare('INSERT INTO t_warehouse (code, name, keeper, address, status, remark) VALUES (?,?,?,?,?,?)')
            .run(String(b.code).trim(), String(b.name).trim(), b.keeper || '', b.address || '',
                b.status == 0 ? 0 : 1, b.remark || '');
        res.json({ id: r.lastInsertRowid });
    } catch (e) {
        res.status(400).json({ error: '仓库编码已存在' });
    }
});

router.put('/:id', auth, (req, res) => {
    const b = req.body || {};
    if (!b.code || !b.name) return res.status(400).json({ error: '仓库编码和名称必填' });
    try {
        db.prepare('UPDATE t_warehouse SET code = ?, name = ?, keeper = ?, address = ?, status = ?, remark = ? WHERE id = ?')
            .run(String(b.code).trim(), String(b.name).trim(), b.keeper || '', b.address || '',
                b.status == 0 ? 0 : 1, b.remark || '', req.params.id);
        res.json({ ok: true });
    } catch (e) {
        res.status(400).json({ error: '仓库编码已存在' });
    }
});

router.delete('/:id', auth, (req, res) => {
    db.prepare('DELETE FROM t_warehouse WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
});

module.exports = router;