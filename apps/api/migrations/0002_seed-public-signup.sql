-- Launch with public signup disabled; preserve any existing setting.
INSERT INTO `app_setting` (`key`, `value`, `updated_at`)
VALUES ('public_signup', 'false', unixepoch() * 1000)
ON CONFLICT (`key`) DO NOTHING;