const express = require('express');
const router = express.Router();
const { db } = require('../db');              // ../ 退一层到 invsys 根目录
const { auth } = require('../middleware/auth');

/* ---------------- 角色管理 ---------------- */
router.get('/', auth, (req, res) => {
    res.json(db.prepare('SELECT * FROM t_role ORDER BY id').all());
});

router.post('/', auth, (req, res) => {
    const { code, name, remark = '' } = req.body || {};
    if (!code || !name) return res.status(400).json({ error: '角色编码和名称必填' });
    try {
        const r = db.prepare('INSERT INTO t_role (code, name, remark) VALUES (?,?,?)').run(code.trim(), name.trim(), remark);
        res.json({ id: r.lastInsertRowid });
    } catch (e) {
        res.status(400).json({ error: '角色编码已存在' });
    }
});

router.put('/:id', auth, (req, res) => {
    const { name, remark = '', status = 1 } = req.body || {};
    if (!name) return res.status(400).json({ error: '角色名称必填' });
    db.prepare('UPDATE t_role SET name = ?, remark = ?, status = ? WHERE id = ?')
        .run(name.trim(), remark, status, req.params.id);
    res.json({ ok: true });
});

router.delete('/:id', auth, (req, res) => {
    const id = Number(req.params.id);
    if (db.prepare('SELECT COUNT(*) n FROM t_user WHERE role_id = ?').get(id).n > 0) {
        return res.status(400).json({ error: '该角色下还有用户，不能删除' });
    }
    db.prepare('DELETE FROM t_role WHERE id = ?').run(id);
    res.json({ ok: true });
});

module.exports = router;