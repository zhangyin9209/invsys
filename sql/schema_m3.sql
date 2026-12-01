-- ============================================================
-- M3 表结构定稿 · 采购合同 / 入库 / 库存
-- 数据库：SQLite（项目文件 data.db）
-- 编号唯一性：采用 B 方案 —— 作废后编号可重新使用
--                    用「部分唯一索引」实现，见文件末尾
--
-- 本文件是幂等的：可以重复执行，已存在的表和索引会自动跳过
-- 执行方式（二选一）：
--   1) Navicat：连接 data.db → 右键连接 → 运行 SQL 文件 → 选本文件
--   2) 命令行：node -e "const D=require('better-sqlite3');D('data.db').exec(require('fs').readFileSync('sql/schema_m3.sql','utf8'))"
-- ============================================================

PRAGMA foreign_keys = ON;

-- ------------------------------------------------------------
-- 1. 采购合同（头）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS t_buy_contract (
  id              INTEGER PRIMARY KEY AUTOINCREMENT,
  org_id          INTEGER,                                    -- 归属部门 → t_org.id
  contract_no     TEXT    NOT NULL,                           -- 合同编号（部分唯一，见末尾索引）
  contract_name   TEXT    NOT NULL,                           -- 合同名称
  partner_id      INTEGER NOT NULL,                           -- 供应商 → t_partner.id
  party_a         TEXT,                                       -- 甲方名称（M3 降级方案，暂不建甲方表）
  tax_rate        INTEGER NOT NULL DEFAULT 0,                 -- 税率，百分点：13 = 13%
  float_rate      INTEGER NOT NULL DEFAULT 0,                 -- 容差，百分点：10 = 允许超收 10%

  sign_date       TEXT,                                       -- 签约日期 YYYY-MM-DD
  sign_address    TEXT,                                       -- 签约地点
  a_handler       TEXT,                                       -- 甲方经办人
  a_tel           TEXT,                                       -- 甲方联系电话
  b_handler       TEXT,                                       -- 乙方经办人
  b_tel           TEXT,                                       -- 乙方联系电话

  status          INTEGER NOT NULL DEFAULT 1,                 -- 1 正常 / 0 作废
  contract_status INTEGER NOT NULL DEFAULT 1,                 -- 0 未生效 / 1 履约中 / 2 已完结 / 3 已终止
  approval_status INTEGER NOT NULL DEFAULT 4,                 -- 1 未提交 / 2 审批中 / 3 驳回 / 4 通过
                                                              -- ↑ M3 不做审批流，新建即视为已通过；
                                                              --   将来接审批时把默认值改回 1 即可

  remark          TEXT,
  created_at      TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  created_by      TEXT,

  CHECK (status IN (0, 1)),
  CHECK (contract_status IN (0, 1, 2, 3)),
  CHECK (approval_status IN (1, 2, 3, 4)),
  -- 审批没过，合同不可能有业务效力（这条规律让数据库自己守）
  CHECK (approval_status = 4 OR contract_status = 0)
);

-- ------------------------------------------------------------
-- 2. 采购合同（明细）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS t_buy_contract_detail (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  contract_id  INTEGER NOT NULL,                              -- → t_buy_contract.id
  material_id  INTEGER NOT NULL,                              -- → t_material.id
  num          REAL    NOT NULL DEFAULT 0,                    -- 订购数量（最多 3 位小数）
  received_num REAL    NOT NULL DEFAULT 0,                    -- 已收数量（分批收货的依据）
  price        REAL    NOT NULL DEFAULT 0,                    -- 单价，单位「分」，允许小数分
  amount       INTEGER NOT NULL DEFAULT 0,                    -- 金额，单位「分」（整数）
  remark       TEXT,

  CHECK (num >= 0),
  CHECK (received_num >= 0),
  CHECK (price >= 0),
  CHECK (amount >= 0)
);

-- ------------------------------------------------------------
-- 3. 入库单（头）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS t_input (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_no      TEXT    NOT NULL,                              -- 入库单号 RK20261102-0001（部分唯一，见末尾索引）
  contract_id  INTEGER NOT NULL,                              -- → t_buy_contract.id（M3 必填：必须按合同收货）
  org_id       INTEGER NOT NULL,                              -- 所属部门 → t_org.id（创建时从合同快照抄来；合同日后换部门，旧入库单不改）
  arrival_time TEXT    NOT NULL,                              -- 到货时间
  deliverer    TEXT,                                          -- 送货人
  receiver     TEXT,                                          -- 收货人
  status       INTEGER NOT NULL DEFAULT 1,                    -- 1 正常 / 0 作废
  remark       TEXT,
  created_at   TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  created_by   TEXT,

  CHECK (status IN (0, 1))
);

-- ------------------------------------------------------------
-- 4. 入库单（明细）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS t_input_detail (
  id                 INTEGER PRIMARY KEY AUTOINCREMENT,
  input_id           INTEGER NOT NULL,                        -- → t_input.id
  contract_detail_id INTEGER NOT NULL,                        -- → t_buy_contract_detail.id（精确对应合同的哪一行）
  material_id        INTEGER NOT NULL,                        -- → t_material.id（冗余存一份，查询方便）
  warehouse_id       INTEGER NOT NULL,                        -- → t_warehouse.id
  num                REAL    NOT NULL,                        -- 本次收货数量
  price              REAL    NOT NULL,                        -- 单价，单位「分」（从合同明细抄来，快照）
  amount             INTEGER NOT NULL,                        -- 金额，单位「分」
  remark             TEXT,

  CHECK (num > 0),
  CHECK (price >= 0),
  CHECK (amount >= 0)
);

-- ------------------------------------------------------------
-- 5. 库存（物资 + 仓库 定位唯一一行）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS t_stock (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id INTEGER NOT NULL,                              -- → t_warehouse.id
  material_id  INTEGER NOT NULL,                              -- → t_material.id
  qty          REAL    NOT NULL DEFAULT 0,                    -- 当前数量
  amount       INTEGER NOT NULL DEFAULT 0,                    -- 当前金额，单位「分」（计价规则 M4 再定）
  updated_at   TEXT    NOT NULL DEFAULT (datetime('now','localtime')),

  UNIQUE (warehouse_id, material_id)                          -- 同一仓库同一物资只能有一行
);

-- ------------------------------------------------------------
-- 6. 附件（只存磁盘路径，不存文件内容）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS t_files (
  id         INTEGER PRIMARY KEY AUTOINCREMENT,
  biz_type   TEXT    NOT NULL,                                -- 业务类型：buy_contract / input
  biz_id     INTEGER NOT NULL,                                -- 对应单据 id（多态关联，无外键）
  disk_path  TEXT    NOT NULL,                                -- 磁盘相对路径：uploads/2026/11/xxx.pdf
  file_name  TEXT    NOT NULL,                                -- 原始文件名
  file_bytes INTEGER,                                         -- 文件大小（字节）
  created_at TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  created_by TEXT
);

-- ============================================================
-- 索引
-- ============================================================

-- 编号唯一：只对「有效」行生效，作废行不参与（B 方案核心）
CREATE UNIQUE INDEX IF NOT EXISTS ux_buy_contract_no_active
  ON t_buy_contract (contract_no) WHERE status = 1;

CREATE UNIQUE INDEX IF NOT EXISTS ux_input_bill_no_active
  ON t_input (bill_no) WHERE status = 1;

-- 常用查询索引
CREATE INDEX IF NOT EXISTS ix_buy_contract_partner   ON t_buy_contract (partner_id);
CREATE INDEX IF NOT EXISTS ix_buy_contract_state     ON t_buy_contract (status, contract_status);
CREATE INDEX IF NOT EXISTS ix_contract_detail_head   ON t_buy_contract_detail (contract_id);
CREATE INDEX IF NOT EXISTS ix_contract_detail_mat    ON t_buy_contract_detail (material_id);
CREATE INDEX IF NOT EXISTS ix_input_contract         ON t_input (contract_id);
CREATE INDEX IF NOT EXISTS ix_input_org              ON t_input (org_id);
CREATE INDEX IF NOT EXISTS ix_input_detail_head      ON t_input_detail (input_id);
CREATE INDEX IF NOT EXISTS ix_input_detail_cdetail   ON t_input_detail (contract_detail_id);
CREATE INDEX IF NOT EXISTS ix_input_detail_mat_wh    ON t_input_detail (material_id, warehouse_id);
CREATE INDEX IF NOT EXISTS ix_files_biz              ON t_files (biz_type, biz_id);

-- ------------------------------------------------------------
-- 7. 单号序列（并发取号：UPDATE 持行锁到提交，防重号）
-- ------------------------------------------------------------
CREATE TABLE IF NOT EXISTS t_seq(
    biz_type TEXT    PRIMARY KEY,
    cur_no INTEGER NOT NULL DEFAULT 0,
    CHECK ((cur_no)>= 0)
);

-- 初始行：OR IGNORE = 撞主键就跳过，重复执行不报错
INSERT OR IGNORE INTO t_seq (biz_type, cur_no)VALUES ('input',0);