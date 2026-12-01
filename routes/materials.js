const express = require('express');
const router = express.Router();
const { db } = require('../db');              // ../ 退一层到 invsys 根目录
const { auth } = require('../middleware/auth');

/* ---------------- 物资明细 ---------------- */
router.get('/', auth, (req, res) => {
    const rows = db.prepare(`
    SELECT m.*, c.name AS category_name
    FROM t_material m
    LEFT JOIN t_category c ON c.id = m.category_id
    ORDER BY m.code
  `).all();
    res.json(rows);
});

/** 物资编码 + 名称必填，编码唯一 */
function validateMaterial(body) {
    if (!body.code || !String(body.code).trim()) return '物资编码不能为空';
    if (!body.name || !String(body.name).trim()) return '物资名称不能为空';
    return null;
}

router.post('/', auth, (req, res) => {
    const b = req.body || {};
    const err = validateMaterial(b);
    if (err) return res.status(400).json({ error: err });
    try {
        const r = db.prepare(`INSERT INTO t_material
      (code, name, spec, unit, category_id, brand, safety_stock, cost_price, sale_price, status, remark)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)`).run(
            String(b.code).trim(), String(b.name).trim(), b.spec || '', b.unit || '',
            b.category_id || null, b.brand || '',
            Number(b.safety_stock) || 0, Number(b.cost_price) || 0, Number(b.sale_price) || 0,
            b.status == 0 ? 0 : 1, b.remark || '',
        );
        res.json({ id: r.lastInsertRowid });
    } catch (e) {
        res.status(400).json({ error: '物资编码已存在' });
    }
});

router.put('/:id', auth, (req, res) => {
    const b = req.body || {};
    const err = validateMaterial(b);
    if (err) return res.status(400).json({ error: err });
    try {
        db.prepare(`UPDATE t_material SET
      code = ?, name = ?, spec = ?, unit = ?, category_id = ?, brand = ?,
      safety_stock = ?, cost_price = ?, sale_price = ?, status = ?, remark = ?
      WHERE id = ?`).run(
            String(b.code).trim(), String(b.name).trim(), b.spec || '', b.unit || '',
            b.category_id || null, b.brand || '',
            Number(b.safety_stock) || 0, Number(b.cost_price) || 0, Number(b.sale_price) || 0,
            b.status == 0 ? 0 : 1, b.remark || '', req.params.id,
        );
        res.json({ ok: true });
    } catch (e) {
        res.status(400).json({ error: '物资编码已存在' });
    }
});

router.delete('/:id', auth, (req, res) => {
    db.prepare('DELETE FROM t_material WHERE id = ?').run(req.params.id);
    res.json({ ok: true });
});

module.exports = router;