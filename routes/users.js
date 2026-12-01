const express = require('express');
const router = express.Router();
const { db } = require('../db');              // ../ 退一层到 invsys 根目录
const { auth } = require('../middleware/auth');

/* ---------------- 用户管理 ---------------- */
router.get('/', auth, (req, res) => {
    const rows = db.prepare(`
    SELECT u.id, u.username, u.name, u.status, u.created_at, u.org_id, u.role_id,
           o.name AS org_name, r.name AS role_name
    FROM t_user u
    LEFT JOIN t_org  o ON o.id = u.org_id
    LEFT JOIN t_role r ON r.id = u.role_id
    ORDER BY u.id
  `).all();
    res.json(rows);
});

router.post('/', auth, (req, res) => {
    const { username, name, password, org_id = null, role_id = null } = req.body || {};
    if (!username || !name || !password) return res.status(400).json({ error: '账号、姓名、初始密码必填' });
    try {
        const r = db.prepare('INSERT INTO t_user (username, name, pwd, org_id, role_id) VALUES (?,?,?,?,?)')
            .run(username.trim(), name.trim(), hashPassword(password), org_id, role_id);
        res.json({ id: r.lastInsertRowid });
    } catch (e) {
        res.status(400).json({ error: '登录账号已存在' });
    }
});

router.put('/:id', auth, (req, res) => {
    const { name, org_id = null, role_id = null, status = 1, password } = req.body || {};
    if (!name) return res.status(400).json({ error: '姓名必填' });
    db.prepare('UPDATE t_user SET name = ?, org_id = ?, role_id = ?, status = ? WHERE id = ?')
        .run(name.trim(), org_id, role_id, status, req.params.id);
    if (password) {
        db.prepare('UPDATE t_user SET pwd = ? WHERE id = ?').run(hashPassword(password), req.params.id);
    }
    res.json({ ok: true });
});

router.delete('/:id', auth, (req, res) => {
    if (Number(req.params.id) === req.user.id) {
        return res.status(400).json({ error: '不能删除当前登录的账号' });
    }
    db.prepare('DELETE FROM t_user WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
});

module.exports = router;