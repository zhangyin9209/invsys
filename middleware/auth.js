// 会话地基：所有路由模块共用同一份登录状态
const sessions = new Map();

function parseCookies(req) {
    const out = {};
    (req.headers.cookie || '').split(';').forEach((part) => {
        const i = part.indexOf('=');
        if (i > 0) out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
    });
    return out;
}

function auth(req, res, next) {
    const sid = parseCookies(req).sid;
    const user = sid && sessions.get(sid);
    if (!user) return res.status(401).json({ error: '未登录或登录已过期,请登录后重试' });
    req.user = user;
    next();
}

module.exports = { sessions, parseCookies, auth };
