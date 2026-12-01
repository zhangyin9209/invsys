const express = require('express');
const router = express.Router();
const { db } = require('../db');              // ../ 退一层到 invsys 根目录
const { auth } = require('../middleware/auth');
/* ---------------- 物资分类（树形） ---------------- */
router.get('/', auth, (req, res) => {
    res.json(db.prepare('SELECT * FROM t_category ORDER BY sort, id').all());
});

router.post('/', auth, (req, res) => {
    const { parent_id = 0, name, sort = 0 } = req.body || {};
    if (!name || !name.trim()) return res.status(400).json({ error: '分类名称不能为空' });
    const r = db.prepare('INSERT INTO t_category (parent_id, name, sort) VALUES (?,?,?)')
        .run(parent_id, name.trim(), sort);
    res.json({ id: r.lastInsertRowid });
});

router.put('/:id', auth, (req, res) => {
    const { name, sort = 0, status = 1 } = req.body || {};
    if (!name || !name.trim()) return res.status(400).json({ error: '分类名称不能为空' });
    db.prepare('UPDATE t_category SET name = ?, sort = ?, status = ? WHERE id = ?')
        .run(name.trim(), sort, status, req.params.id);
    res.json({ ok: true });
});

router.delete('/:id', auth, (req, res) => {
    const id = Number(req.params.id);
    if (db.prepare('SELECT COUNT(*) n FROM t_category WHERE parent_id = ?').get(id).n > 0) {
        return res.status(400).json({ error: '该分类下还有子分类，不能删除' });
    }
    if (db.prepare('SELECT COUNT(*) n FROM t_material WHERE category_id = ?').get(id).n > 0) {
        return res.status(400).json({ error: '该分类已被物资使用，不能删除' });
    }
    db.prepare('DELETE FROM t_category WHERE id = ?').run(id);
    res.json({ ok: true });
});

module.exports = router;