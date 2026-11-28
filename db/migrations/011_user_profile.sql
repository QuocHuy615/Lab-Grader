ALTER TABLE leetkob.users
  ADD COLUMN user_code text CHECK (user_code IS NULL OR char_length(btrim(user_code)) BETWEEN 1 AND 32),
  ADD COLUMN full_name text CHECK (full_name IS NULL OR char_length(btrim(full_name)) BETWEEN 1 AND 120);

CREATE UNIQUE INDEX users_user_code_key
  ON leetkob.users (lower(user_code))
  WHERE user_code IS NOT NULL;

UPDATE leetkob.users
SET
  user_code = COALESCE(user_code, CASE email
    WHEN 'admin@leetkob.test' THEN 'AD001'
    WHEN 'ta1@leetkob.test' THEN 'GV001'
    WHEN 'ta2@leetkob.test' THEN 'GV002'
    WHEN 'student1@leetkob.test' THEN '23120001'
    WHEN 'student2@leetkob.test' THEN '23120002'
  END),
  full_name = COALESCE(full_name, CASE email
    WHEN 'admin@leetkob.test' THEN 'Nguyễn Minh Tuấn'
    WHEN 'ta1@leetkob.test' THEN 'Trần Hoàng Nam'
    WHEN 'ta2@leetkob.test' THEN 'Lê Thị Thu Hà'
    WHEN 'student1@leetkob.test' THEN 'Phạm Gia Huy'
    WHEN 'student2@leetkob.test' THEN 'Võ Ngọc Khánh Linh'
  END)
WHERE email IN (
  'admin@leetkob.test',
  'ta1@leetkob.test',
  'ta2@leetkob.test',
  'student1@leetkob.test',
  'student2@leetkob.test'
);
