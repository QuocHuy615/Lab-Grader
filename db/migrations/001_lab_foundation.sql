CREATE SCHEMA leetkob;
REVOKE ALL ON SCHEMA leetkob FROM PUBLIC;

CREATE TABLE leetkob.users (
  user_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email text NOT NULL UNIQUE CHECK (email = lower(btrim(email)) AND char_length(email) BETWEEN 3 AND 254),
  password_hash text NOT NULL CHECK (char_length(password_hash) > 0),
  role text NOT NULL CHECK (role IN ('admin', 'ta', 'student')),
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE leetkob.classes (
  class_id text PRIMARY KEY CHECK (class_id ~ '^class-[a-z0-9][a-z0-9-]{0,59}$'),
  name text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 1 AND 200),
  created_by uuid NOT NULL REFERENCES leetkob.users(user_id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX classes_created_by_idx ON leetkob.classes (created_by);

CREATE TABLE leetkob.class_memberships (
  class_id text NOT NULL REFERENCES leetkob.classes(class_id),
  user_id uuid NOT NULL REFERENCES leetkob.users(user_id),
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (class_id, user_id)
);
CREATE INDEX class_memberships_user_id_idx ON leetkob.class_memberships (user_id);

CREATE TABLE leetkob.labs (
  lab_id text PRIMARY KEY DEFAULT ('lab-' || replace(gen_random_uuid()::text, '-', ''))
    CHECK (lab_id ~ '^lab-[a-z0-9][a-z0-9-]{0,59}$'),
  class_id text NOT NULL REFERENCES leetkob.classes(class_id),
  created_by uuid NOT NULL REFERENCES leetkob.users(user_id),
  title text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 200),
  statement text NOT NULL CHECK (char_length(statement) BETWEEN 1 AND 65536 AND statement ~ '[^[:space:]]'),
  opens_at timestamptz NOT NULL CHECK (isfinite(opens_at)),
  deadline timestamptz NOT NULL CHECK (isfinite(deadline)),
  cpu_time_seconds smallint NOT NULL DEFAULT 1 CHECK (cpu_time_seconds BETWEEN 1 AND 5),
  memory_limit_mb smallint NOT NULL DEFAULT 256 CHECK (memory_limit_mb BETWEEN 64 AND 512),
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (deadline > opens_at)
);
CREATE INDEX labs_class_id_idx ON leetkob.labs (class_id);
CREATE INDEX labs_created_by_idx ON leetkob.labs (created_by);

CREATE TABLE leetkob.constraints (
  lab_id text NOT NULL REFERENCES leetkob.labs(lab_id),
  constraint_id text NOT NULL CHECK (constraint_id ~ '^C[1-9][0-9]*$'),
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 50),
  text text NOT NULL CHECK (char_length(btrim(text)) BETWEEN 1 AND 2000),
  deduction_units smallint NOT NULL CHECK (deduction_units BETWEEN 0 AND 1000),
  PRIMARY KEY (lab_id, constraint_id),
  UNIQUE (lab_id, position)
);

CREATE TABLE leetkob.test_cases (
  test_id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  lab_id text NOT NULL REFERENCES leetkob.labs(lab_id),
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 100),
  input text NOT NULL CHECK (octet_length(input) <= 1048576),
  expected_output text NOT NULL CHECK (octet_length(expected_output) <= 1048576),
  UNIQUE (lab_id, position)
);

-- The API must validate aggregates and authorize roles/class ownership within
-- its transaction. These structural constraints do not implement HTTP policy.
GRANT USAGE ON SCHEMA leetkob TO leetkob_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON
  leetkob.users, leetkob.classes, leetkob.class_memberships,
  leetkob.labs, leetkob.constraints, leetkob.test_cases
TO leetkob_app;
