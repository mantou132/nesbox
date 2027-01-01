ALTER TABLE users ADD COLUMN guest_until timestamp NULL;
CREATE INDEX users_guest_until_idx ON users (guest_until) WHERE guest_until IS NOT NULL;
