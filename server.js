/**
 * server.js —— 后端服务
 *
 * 一个网页系统的本质：
 *   浏览器  --HTTP请求-->  Node 进程（本文件）--SQL-->  data.db
 *   浏览器  <--HTTP响应--  Node 进程            <--结果--
 *
 * 启动方式：npm start    然后浏览器打开 http://localhost:3000
 */
const path = require('path');
const express = require('express');
const partnerRouter = require('./routes/partners');
const orgRouter = require('./routes/orgs');
const roleRouter = require('./routes/roles');
const userRouter = require('./routes/users');
const categorieRouter = require('./routes/categories');
const materialRouter = require('./routes/materials');
const warehouseRouter = require('./routes/warehouses');
const contractRouter = require('./routes/contracts');
const inputRouter = require('./routes/inputs');
const outputRouter = require('./routes/outputs');
const miscRouter = require('./routes/misc');
const authRouter = require('./routes/auth');
const app = express();
const PORT = process.env.PORT || 3000;
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));
app.use('/api/orgs', orgRouter);
app.use('/api/roles', roleRouter);
app.use('/api/users', userRouter);
app.use('/api/categories', categorieRouter);
app.use('/api/materials', materialRouter);
app.use('/api/contracts', contractRouter);
app.use('/api/inputs', inputRouter);
app.use('/api/outputs', outputRouter);
app.use('/api/partners', partnerRouter);
app.use('/api/warehouses', warehouseRouter);
app.use('/api', miscRouter);
app.use('/api', authRouter);

/** 统一兜底：后端抛出异常时返回 JSON，而不是一串看不懂的 HTML 报错页 */
app.use((err, req, res, next) => {
    console.error('[服务端错误]', err.message);
    res.status(500).json({ error: '服务端异常：' + err.message });
});

app.listen(PORT, () => {
    console.log(`✅ 系统已启动：http://localhost:${PORT}   （账号 admin / 123456）`);
});