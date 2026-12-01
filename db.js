/**
 * db.js —— 数据库层
 *
 * 我们用 SQLite：整个数据库就是项目目录下的一个文件 data.db。
 * 它不像 MySQL 要单独装服务，但语法几乎一样，学会的 SQL 以后直接能用。
 */
const path = require('path');
const fs = require('fs');
const crypto = require('crypto');
const Database = require('better-sqlite3');

const DB_FILE = path.join(__dirname, 'data.db');
const db = new Database(DB_FILE);
db.pragma('journal_mode = WAL');

// 密码不存明文，存"盐 + 哈希"。这是行业底线，第 1 天就要养成。
function hashPassword(plain) {
  const salt = crypto.randomBytes(8).toString('hex');
  const hash = crypto.scryptSync(plain, salt, 32).toString('hex');
  return `${salt}:${hash}`;
}
function checkPassword(plain, stored) {
  if (!stored || !stored.includes(':')) return false;
  const [salt, hash] = stored.split(':');
  const test = crypto.scryptSync(plain, salt, 32).toString('hex');
  return crypto.timingSafeEqual(Buffer.from(hash, 'hex'), Buffer.from(test, 'hex'));
}

/** 建表：只在表不存在时创建，重复执行是安全的 */
function initSchema() {
  db.exec(`
    CREATE TABLE IF NOT EXISTS t_org (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      parent_id  INTEGER NOT NULL DEFAULT 0,
      name       TEXT    NOT NULL,
      sort       INTEGER NOT NULL DEFAULT 0,
      status     INTEGER NOT NULL DEFAULT 1,
      created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS t_role (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      code       TEXT    NOT NULL UNIQUE,
      name       TEXT    NOT NULL,
      remark     TEXT,
      status     INTEGER NOT NULL DEFAULT 1,
      created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
    );

    CREATE TABLE IF NOT EXISTS t_user (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      username   TEXT    NOT NULL UNIQUE,
      name       TEXT    NOT NULL,
      pwd        TEXT    NOT NULL,
      org_id     INTEGER,
      role_id    INTEGER,
      status     INTEGER NOT NULL DEFAULT 1,
      created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
    );

    /* ---------- M2 基础数据 ---------- */

    -- 物资分类：树形结构，和部门一样是"自己指向自己"
    CREATE TABLE IF NOT EXISTS t_category (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      parent_id  INTEGER NOT NULL DEFAULT 0,
      name       TEXT    NOT NULL,
      sort       INTEGER NOT NULL DEFAULT 0,
      status     INTEGER NOT NULL DEFAULT 1,
      created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
    );

    -- 物资明细：全系统的主数据，进销存里几乎所有业务都要引用它
    CREATE TABLE IF NOT EXISTS t_material (
      id           INTEGER PRIMARY KEY AUTOINCREMENT,
      code         TEXT    NOT NULL UNIQUE,   -- 物资编码，业务上唯一
      name         TEXT    NOT NULL,
      spec         TEXT,                      -- 规格型号
      unit         TEXT,                      -- 计量单位
      category_id  INTEGER,
      brand        TEXT,                      -- 品牌 / 产地
      safety_stock REAL    NOT NULL DEFAULT 0,-- 安全库存下限
      cost_price   REAL    NOT NULL DEFAULT 0,-- 参考进价
      sale_price   REAL    NOT NULL DEFAULT 0,-- 参考售价
      status       INTEGER NOT NULL DEFAULT 1,
      remark       TEXT,
      created_at   TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
    );

    -- 客商：供应商和客户放一张表，用 type 区分（很多 ERP 都这么做）
    CREATE TABLE IF NOT EXISTS t_partner (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      code       TEXT    NOT NULL UNIQUE,
      name       TEXT    NOT NULL,
      type       INTEGER NOT NULL DEFAULT 1,  -- 1 供应商 2 客户 3 两者都是
      contact    TEXT,                        -- 联系人
      phone      TEXT,
      address    TEXT,
      tax_no     TEXT,                        -- 税号
      status     INTEGER NOT NULL DEFAULT 1,
      remark     TEXT,
      created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
    );

    -- 仓库
    CREATE TABLE IF NOT EXISTS t_warehouse (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      code       TEXT    NOT NULL UNIQUE,
      name       TEXT    NOT NULL,
      keeper     TEXT,                        -- 仓管员
      address    TEXT,
      status     INTEGER NOT NULL DEFAULT 1,
      remark     TEXT,
      created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime'))
    );
  `);
  const m3Sql = fs.readFileSync(path.join(__dirname,'sql','schema_m3.sql'),'utf8');
  db.exec(m3Sql);
}

/** 初始数据：只在第一次运行时写入（表为空才写） */
function seed() {
  const orgCount = db.prepare('SELECT COUNT(*) n FROM t_org').get().n;
  if (orgCount === 0) {
    const insOrg = db.prepare('INSERT INTO t_org (parent_id, name, sort) VALUES (?,?,?)');
    const root = insOrg.run(0, '示例商贸有限公司', 1).lastInsertRowid;
    insOrg.run(root, '采购部', 1);
    insOrg.run(root, '销售部', 2);
    insOrg.run(root, '仓储部', 3);
    insOrg.run(root, '财务部', 4);
  }

  const roleCount = db.prepare('SELECT COUNT(*) n FROM t_role').get().n;
  if (roleCount === 0) {
    const insRole = db.prepare('INSERT INTO t_role (code, name, remark) VALUES (?,?,?)');
    insRole.run('admin', '系统管理员', '拥有全部权限');
    insRole.run('purchaser', '采购员', '采购合同、入库');
    insRole.run('sales', '销售员', '销售合同、出库');
    insRole.run('keeper', '仓管员', '实物库存管理');
  }

  const userCount = db.prepare('SELECT COUNT(*) n FROM t_user').get().n;
  if (userCount === 0) {
    const org = db.prepare('SELECT id FROM t_org WHERE parent_id = 0').get();
    const role = db.prepare("SELECT id FROM t_role WHERE code = 'admin'").get();
    db.prepare('INSERT INTO t_user (username, name, pwd, org_id, role_id) VALUES (?,?,?,?,?)')
      .run('admin', '管理员', hashPassword('123456'), org.id, role.id);
  }

  /* ---------- M2 基础数据种子（少量示例，方便观察） ---------- */
  if (db.prepare('SELECT COUNT(*) n FROM t_category').get().n === 0) {
    const ins = db.prepare('INSERT INTO t_category (parent_id, name, sort) VALUES (?,?,?)');
    const c1 = ins.run(0, '办公用品', 1).lastInsertRowid;
    const c2 = ins.run(0, '电子设备', 2).lastInsertRowid;
    const c3 = ins.run(0, '原材料', 3).lastInsertRowid;
    ins.run(c1, '纸品耗材', 1);
    ins.run(c1, '文具', 2);
    ins.run(c2, '计算机', 1);
    ins.run(c2, '外设配件', 2);
    ins.run(c3, '金属材料', 1);
  }

  if (db.prepare('SELECT COUNT(*) n FROM t_material').get().n === 0) {
    const cat = (name) => (db.prepare('SELECT id FROM t_category WHERE name = ?').get(name) || {}).id;
    const ins = db.prepare(`INSERT INTO t_material
      (code, name, spec, unit, category_id, brand, safety_stock, cost_price, sale_price, remark)
      VALUES (?,?,?,?,?,?,?,?,?,?)`);
    ins.run('WZ0001', 'A4 复印纸', '70g 500张/包', '包', cat('纸品耗材'), '晨光', 100, 18.5, 25, '');
    ins.run('WZ0002', '中性笔', '0.5mm 黑色', '支', cat('文具'), '得力', 200, 1.2, 2.5, '');
    ins.run('WZ0003', '笔记本电脑', 'i5/16G/512G', '台', cat('计算机'), '联想', 5, 4200, 4999, '');
    ins.run('WZ0004', '无线鼠标', '2.4G', '个', cat('外设配件'), '罗技', 20, 45, 79, '');
    ins.run('WZ0005', '冷轧钢板', '1.0×1250×2500', '吨', cat('金属材料'), '宝钢', 10, 4300, 4800, '');
  }

  if (db.prepare('SELECT COUNT(*) n FROM t_partner').get().n === 0) {
    const ins = db.prepare(`INSERT INTO t_partner (code, name, type, contact, phone, address, tax_no)
      VALUES (?,?,?,?,?,?,?)`);
    ins.run('GYS001', '华东纸业有限公司', 1, '王经理', '13800000001', '上海市嘉定区', '91310114MA1GXXXX');
    ins.run('GYS002', '深圳智联电子有限公司', 1, '李经理', '13800000002', '深圳市南山区', '91440300MA5FXXXX');
    ins.run('KH001', '北京恒信商贸有限公司', 2, '赵总', '13900000001', '北京市朝阳区', '91110105MA0XXXXX');
    ins.run('KH002', '杭州云创科技有限公司', 3, '孙经理', '13900000002', '杭州市西湖区', '91330106MA2XXXXX');
  }

  if (db.prepare('SELECT COUNT(*) n FROM t_warehouse').get().n === 0) {
    const ins = db.prepare('INSERT INTO t_warehouse (code, name, keeper, address) VALUES (?,?,?,?)');
    ins.run('CK001', '总仓', '周仓管', '厂区 1 号库');
    ins.run('CK002', '备件仓', '吴仓管', '厂区 2 号库');
  }
}

initSchema();
seed();

module.exports = { db, hashPassword, checkPassword, DB_FILE };
