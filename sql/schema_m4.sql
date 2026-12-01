-- ============================================================
-- M4 图纸：出库 + 库存流水 + 合同完结字段
-- 配套文档：docs/第4天_M4表结构草案.md
-- 执行方式：node playground/apply_m4.js（会自动处理 ALTER 的幂等）
-- 注意：本文件可重复执行（DROP IF EXISTS），但 DROP 会清空 M4 业务数据
-- ============================================================

-- ---------- 1. 出库单头 ----------
DROP TABLE IF EXISTS t_output;
CREATE TABLE t_output (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  bill_no     TEXT    NOT NULL,                              -- CK20261118-0001（部分唯一，见索引）
  partner_id  INTEGER NOT NULL,                              -- → t_partner.id（客户 type=2/3）
  org_id      INTEGER NOT NULL,                              -- 部门快照：创建时从登录用户抄
  out_date    TEXT    NOT NULL,                              -- 业务日期（可回填昨天），报表按它筛
  deliverer   TEXT,                                          -- 发货人
  receiver    TEXT,                                          -- 客户收货人
  is_abnormal INTEGER NOT NULL DEFAULT 0,                    -- 1 = 负库存出库（特殊单标记）
  status      INTEGER NOT NULL DEFAULT 1,                    -- 1 正常 / 0 作废
  remark      TEXT,
  created_at  TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  created_by  TEXT,

  CHECK (is_abnormal IN (0, 1)),
  CHECK (status IN (0, 1))
);

-- ---------- 2. 出库单明细 ----------
DROP TABLE IF EXISTS t_output_detail;
CREATE TABLE t_output_detail (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  output_id    INTEGER NOT NULL,                             -- → t_output.id
  material_id  INTEGER NOT NULL,                             -- → t_material.id
  warehouse_id INTEGER NOT NULL,                             -- → t_warehouse.id（从哪个仓出）
  num          REAL    NOT NULL,                             -- 出库数量
  price        INTEGER NOT NULL,                             -- 售价单价，单位「分」
  amount       INTEGER NOT NULL,                             -- 售价金额 = num × price（服务端算）
  cost_amount  INTEGER NOT NULL,                             -- 成本金额快照，单位「分」（服务端算，不对外）
  cost_source  INTEGER NOT NULL DEFAULT 1,                   -- 1 移动加权 / 2 批次(FIFO预留) / 3 暂估
  remark       TEXT,

  CHECK (num > 0),
  CHECK (price >= 0),
  CHECK (amount >= 0),
  CHECK (cost_amount >= 0),
  CHECK (cost_source IN (1, 2, 3))
);

-- ---------- 3. 库存流水（只增不改） ----------
DROP TABLE IF EXISTS t_stock_log;
CREATE TABLE t_stock_log (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  warehouse_id  INTEGER NOT NULL,                            -- → t_warehouse.id
  material_id   INTEGER NOT NULL,                            -- → t_material.id
  direction     INTEGER NOT NULL,                            -- +1 入库 / -1 出库（作废写反向）
  qty           REAL    NOT NULL,                            -- 数量（恒为正，方向看 direction）
  amount        INTEGER NOT NULL,                            -- 金额（恒为正），单位「分」
  biz_type      TEXT    NOT NULL,                            -- input / output
  biz_id        INTEGER NOT NULL,                            -- 单据头 id
  biz_detail_id INTEGER NOT NULL,                            -- 单据明细 id（FIFO 二期追溯用）
  biz_date      TEXT    NOT NULL,                            -- 业务日期（从单据头抄来）
  created_at    TEXT    NOT NULL DEFAULT (datetime('now','localtime')),
  created_by    TEXT,

  CHECK (direction IN (1, -1)),
  CHECK (qty > 0),
  CHECK (amount >= 0),
  CHECK (biz_type IN ('input', 'output'))
);

-- ---------- 4. 索引 ----------
CREATE UNIQUE INDEX ux_output_bill_no ON t_output(bill_no) WHERE status = 1;
CREATE INDEX ix_output_partner       ON t_output(partner_id);
CREATE INDEX ix_output_date          ON t_output(out_date, status);
CREATE INDEX ix_output_detail_output ON t_output_detail(output_id);
CREATE INDEX ix_output_detail_mat    ON t_output_detail(material_id, warehouse_id);

CREATE INDEX ix_stock_log_key  ON t_stock_log(warehouse_id, material_id);
CREATE INDEX ix_stock_log_biz  ON t_stock_log(biz_type, biz_id);
CREATE INDEX ix_stock_log_date ON t_stock_log(biz_date);

-- ---------- 5. 出库单号序列 ----------
INSERT OR IGNORE INTO t_seq (biz_type, cur_no) VALUES ('output', 0);

-- 注：t_buy_contract 的 finished_at / finished_by 两个字段由 apply_m4.js
--     用 ALTER TABLE 补（SQLite 不支持 ADD COLUMN IF NOT EXISTS）
