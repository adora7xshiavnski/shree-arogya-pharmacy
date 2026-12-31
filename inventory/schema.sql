CREATE TABLE IF NOT EXISTS publication (
 id INTEGER GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 published TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP,
 operator TEXT NOT NULL,
 digest TEXT NOT NULL,
 hospital BOOLEAN NOT NULL
);
CREATE TABLE IF NOT EXISTS product (
 version INTEGER REFERENCES publication(id),
 sku TEXT NOT NULL,
 brand TEXT NOT NULL, generic TEXT NOT NULL, manufacturer TEXT NOT NULL,
 form TEXT NOT NULL, category TEXT NOT NULL, pack TEXT NOT NULL,
 PRIMARY KEY(version,sku)
);
CREATE TABLE IF NOT EXISTS lot (
 version INTEGER, sku TEXT, batch TEXT NOT NULL,
 expiry DATE NOT NULL,
 packs INTEGER NOT NULL CHECK(packs BETWEEN 0 AND 10000000),
 held INTEGER NOT NULL CHECK(held IN (0,1)),
 mrp BIGINT NOT NULL CHECK(mrp>0),
 ptr BIGINT CHECK(ptr>=0), ptc BIGINT CHECK(ptc BETWEEN 0 AND mrp),
 PRIMARY KEY(version,sku,batch),
 FOREIGN KEY(version,sku) REFERENCES product(version,sku)
);
CREATE OR REPLACE VIEW availability AS
SELECT p.version,p.sku,brand,generic,manufacturer,form,category,pack,
 mrp, CASE WHEN hospital THEN ptr END AS retail,
 CASE WHEN hospital THEN ptc END AS consumer,
 sum(CASE WHEN held=0 AND expiry>=(CURRENT_TIMESTAMP AT TIME ZONE 'Asia/Kolkata')::date THEN packs ELSE 0 END) AS available
FROM product p JOIN lot USING(version,sku) JOIN publication ON id=p.version
WHERE p.version=(SELECT max(id) FROM publication)
GROUP BY p.version,p.sku,mrp,retail,consumer;

CREATE TABLE IF NOT EXISTS staff_account (
 id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
 email text UNIQUE NOT NULL,
 salt text NOT NULL,
 password_hash text NOT NULL,
 created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS staff_session (
 digest text PRIMARY KEY,
 staff_id bigint NOT NULL REFERENCES staff_account(id) ON DELETE CASCADE,
 expires_at timestamptz NOT NULL
);
CREATE INDEX IF NOT EXISTS staff_session_expiry ON staff_session(expires_at);

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema=current_schema()
                 AND table_name='staff_account' AND column_name='super_admin') THEN
    ALTER TABLE staff_account ADD COLUMN super_admin boolean NOT NULL DEFAULT false;
    UPDATE staff_account SET super_admin=true WHERE (SELECT count(*) FROM staff_account)=1;
  END IF;
END $$;

ALTER TABLE staff_account ADD COLUMN IF NOT EXISTS stock_manager boolean NOT NULL DEFAULT false;

ALTER TABLE staff_account ADD COLUMN IF NOT EXISTS suspended boolean NOT NULL DEFAULT false;
ALTER TABLE staff_account ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;
