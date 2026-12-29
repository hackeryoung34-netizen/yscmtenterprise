-- Require a single 256-bit HMAC key in CALLER Development.
ALTER TABLE caller_private.context_secret
  DROP CONSTRAINT context_secret_secret_hex_check;
ALTER TABLE caller_private.context_secret
  ADD CONSTRAINT context_secret_secret_hex_check CHECK (secret_hex ~ '^[0-9a-f]{64}$');
