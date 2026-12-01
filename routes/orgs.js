const express = require('express');
const router = express.Router();
const { db } = require('../db');              // ../ 退一层到 invsys 根目录
const { auth } = require('../middleware/auth');

/* ---------------- 组织管理 ---------------- */
router.get('/', auth, (req, res) => {
    res.json(db.prepare('SELECT * FROM t_org ORDER BY sort, id').all());
});

router.post('/', auth, (req, res) => {
    const { parent_id = 0, name, sort = 0 } = req.body || {};
    if (!name || !name.trim()) return res.status(400).json({ error: '名称不能为空' });
    const r = db.prepare('INSERT INTO t_org (parent_id, name, sort) VALUES (?,?,?)')
        .run(parent_id, name.trim(), sort);
    res.json({ id: r.lastInsertRowid });
});

router.put('/:id', auth, (req, res) => {
    const { name, sort = 0, status = 1 } = req.body || {};
    if (!name || !name.trim()) return res.status(400).json({ error: '名称不能为空' });
    db.prepare('UPDATE t_org SET name = ?, sort = ?, status = ? WHERE id = ?')
        .run(name.trim(), sort, status, req.params.id);
    res.json({ ok: true });
});

router.delete('/:id', auth, (req, res) => {
    const id = Number(req.params.id);
    // 业务规则：有下级部门、或者部门下有人员，不允许删。这类"删不掉"的规则就是业务系统的价值所在
    if (db.prepare('SELECT COUNT(*) n FROM t_org WHERE parent_id = ?').get(id).n > 0) {
        return res.status(400).json({ error: '该部门下还有子部门，不能删除' });
    }
    if (db.prepare('SELECT COUNT(*) n FROM t_user WHERE org_id = ?').get(id).n > 0) {
        return res.status(400).json({ error: '该部门下还有人员，不能删除' });
    }
    db.prepare('DELETE FROM t_org WHERE id = ?').run(id);
    res.json({ ok: true });
});

module.exports = router;