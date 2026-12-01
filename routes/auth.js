// routes/auth.js —— 登录 / 登出 / 当前用户
const express = require('express');
const router = express.Router();
const crypto = require('crypto');
const { db, checkPassword } = require('../db');
const { sessions, parseCookies, auth } = require('../middleware/auth');


router.post('/login', (req, res) => {
    const { username, password } = req.body || {};
    const row = db.prepare('SELECT * FROM t_user WHERE username = ? AND status = 1').get(username);
    if (!row || !checkPassword(password || '', row.pwd)) {
        return res.status(400).json({ error: '用户名或密码错误' });
    }
    const sid = crypto.randomBytes(16).toString('hex');
    sessions.set(sid, {
        id: row.id,
        username: row.username,
        name: row.name,
        org_id: row.org_id,
        role_id: row.role_id,
    });
    res.setHeader('Set-Cookie', `sid=${sid}; Path=/; HttpOnly; SameSite=Lax`);
    res.json({ ok: true });
});

router.post('/logout', auth, (req, res) => {
    sessions.delete(parseCookies(req).sid);
    res.setHeader('Set-Cookie', 'sid=; Path=/; Max-Age=0');
    res.json({ ok: true });
});

router.get('/me', auth, (req, res) => {
    const role = db.prepare('SELECT name FROM t_role WHERE id = ?').get(req.user.role_id);
    const org = db.prepare('SELECT name FROM t_org WHERE id = ?').get(req.user.org_id);
    res.json({ ...req.user, role_name: role ? role.name : '', org_name: org ? org.name : '' });
});
module.exports = router;